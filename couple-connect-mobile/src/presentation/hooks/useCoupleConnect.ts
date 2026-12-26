import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, AppState } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getAppContainer } from '@/di/container';
import {
  CaroGameState,
  CoupleDashboard,
  CreateGeofenceInput,
  DecisionWheelState,
  LatestLocations,
  LocationPoint,
  NotificationPreferences,
  SleepSchedule,
  UpdatePrivacyInput,
} from '@/domain/entities/models';
import { todayLocalDateIso } from '@/domain/value-objects/NighttimeStats';
import { GameSoundEffect } from '@/domain/value-objects/CoupleGames';
import { resolveLovePingSoundKey } from '@/domain/value-objects/LovePingPresets';
import { calculateDistanceMeters } from '@/shared/utils/geo';
import { clampFontScalePercent, useDisplayStore } from '@/presentation/stores/useDisplayStore';
import { useRealtimeStore } from '@/presentation/stores/useRealtimeStore';
import { useSessionStore } from '@/presentation/stores/useSessionStore';
import { useUpdateStore } from '@/presentation/stores/useUpdateStore';

export const queryKeys = {
  dashboard: ['dashboard'] as const,
  couple: ['couple'] as const,
  invitations: ['invitations'] as const,
  privacy: ['privacy'] as const,
  osPermissions: ['osPermissions'] as const,
  latestLocations: ['locations', 'latest'] as const,
  locationHistory: (target: 'SELF' | 'PARTNER', date: string) =>
    ['locations', 'history', target, date] as const,
  locationPendingCount: ['locations', 'pendingCount'] as const,
  geofences: ['geofences'] as const,
  screenTimeDaily: (date: string) => ['screenTime', 'daily', date] as const,
  screenTimePeriod: (range: 'WEEKLY' | 'MONTHLY') => ['screenTime', 'period', range] as const,
  activityDaily: (date: string) => ['activity', 'daily', date] as const,
  nighttimeReport: (days: number) => ['activity', 'nighttime', days] as const,
  sleepSchedule: ['activity', 'sleepSchedule'] as const,
  notifications: ['notifications'] as const,
  notificationPreferences: ['notifications', 'preferences'] as const,
  caroGame: ['games', 'caro'] as const,
  decisionWheel: ['games', 'wheel'] as const,
};

export function useAuthBootstrap() {
  const { setHydrated, setSession, clearSession } = useSessionStore();
  const queryClient = useQueryClient();

  useEffect(() => {
    const container = getAppContainer();
    container.httpClient.setSessionExpiredHandler(async () => {
      await container.tokenStorage.clearTokens();
      await container.notificationUseCases.clearBackgroundSync().catch(() => {});
      await container.notificationUseCases.clearPushToken().catch(() => {});
      clearSession();
      queryClient.clear();
    });

    let cancelled = false;
    (async () => {
      try {
        const restored = await container.authUseCases.restoreSession();
        if (!cancelled && restored) {
          setSession(restored.user, { deviceId: restored.deviceId });
        }
      } catch {
        // Offline or network unreachable during splash: keep unauthenticated or retry manually
      } finally {
        if (!cancelled) {
          setHydrated(true);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [clearSession, queryClient, setHydrated, setSession]);
}

export function useFontScaleBootstrap() {
  const { setFontScalePercent } = useDisplayStore();

  useEffect(() => {
    let cancelled = false;
    getAppContainer()
      .privacyUseCases.getUiFontScalePercent()
      .then((saved) => {
        if (!cancelled && saved !== null) {
          setFontScalePercent(saved);
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [setFontScalePercent]);
}

export function useFontScaleSetting() {
  const fontScalePercent = useDisplayStore((s) => s.fontScalePercent);
  const setFontScalePercent = useDisplayStore((s) => s.setFontScalePercent);

  const updateFontScalePercent = (next: number) => {
    const clamped = clampFontScalePercent(next);
    setFontScalePercent(clamped);
    getAppContainer().privacyUseCases.setUiFontScalePercent(clamped).catch(() => {});
  };

  return { fontScalePercent, updateFontScalePercent };
}

export function useOsPermissionSyncOnForeground() {
  const { isAuthenticated, deviceId } = useSessionStore();
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!isAuthenticated || !deviceId) return;
    const container = getAppContainer();

    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        container.privacyUseCases
          .syncDeviceOsPermissions(deviceId)
          .then(() => {
            queryClient.invalidateQueries({ queryKey: queryKeys.privacy });
            queryClient.invalidateQueries({ queryKey: queryKeys.osPermissions });
          })
          .catch(() => {});
      }
    });

    return () => sub.remove();
  }, [deviceId, isAuthenticated, queryClient]);
}

export function useFirstLaunchLocationPrompt() {
  const { isHydrated, isAuthenticated, deviceId, setDeviceId } = useSessionStore();
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!isHydrated || !isAuthenticated) return;
    let cancelled = false;
    const container = getAppContainer();

    (async () => {
      try {
        const perms = await container.privacyUseCases.inspectDeviceOsPermissions();
        if (cancelled) return;

        if (perms.notificationsStatus !== 'GRANTED') {
          container.privacyUseCases.requestNotificationPermission().catch(() => {});
        }

        const alreadyPrompted = await container.privacyUseCases.hasPromptedLocationOnboarding();
        if (cancelled || alreadyPrompted) return;

        if (perms.locationForegroundStatus === 'GRANTED') {
          await container.privacyUseCases.markLocationOnboardingPrompted();
          return;
        }

        await container.privacyUseCases.markLocationOnboardingPrompted();
        if (cancelled) return;

        Alert.alert(
          'Bật định vị GPS?',
          'Cho phép Couple Connect truy cập vị trí của bạn để hiển thị bản đồ đôi, tự cập nhật khi di chuyển và báo vùng an toàn?',
          [
            { text: 'Để sau', style: 'cancel' },
            {
              text: 'Cho phép',
              onPress: async () => {
                try {
                  const granted = await container.privacyUseCases.requestLocationPermission();
                  if (!granted) return;

                  let activeDeviceId = deviceId;
                  if (!activeDeviceId) {
                    const reg = await container.authUseCases.registerCurrentDevice();
                    activeDeviceId = reg.id;
                    setDeviceId(activeDeviceId);
                  }

                  await container.privacyUseCases.updateSettings({
                    deviceId: activeDeviceId,
                    locationSharingEnabled: true,
                    osLocationForeground: 'GRANTED',
                  });

                  await container.locationUseCases.captureAndSync(activeDeviceId).catch(() => {});

                  queryClient.invalidateQueries({ queryKey: queryKeys.privacy });
                  queryClient.invalidateQueries({ queryKey: queryKeys.osPermissions });
                  queryClient.invalidateQueries({ queryKey: queryKeys.latestLocations });
                  queryClient.invalidateQueries({ queryKey: queryKeys.dashboard });
                } catch {
                  // User can adjust manually in Settings later
                }
              },
            },
          ],
        );
      } catch {
        // Non-blocking prompt
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [deviceId, isAuthenticated, isHydrated, queryClient, setDeviceId]);
}

export function useAuthMutations() {
  const container = getAppContainer();
  const { setSession, clearSession, setDeviceId } = useSessionStore();
  const queryClient = useQueryClient();

  const registerDeviceAfterAuth = async () => {
    try {
      const dev = await container.authUseCases.registerCurrentDevice();
      setDeviceId(dev.id);
    } catch {
      // Non-fatal: device registration retries cleanly on next foreground/action
    }
  };

  const loginMutation = useMutation({
    mutationFn: ({ email, password }: { email: string; password: string }) =>
      container.authUseCases.login(email, password),
    onSuccess: async (session) => {
      setSession(session.user);
      await registerDeviceAfterAuth();
      queryClient.invalidateQueries();
    },
  });

  const registerMutation = useMutation({
    mutationFn: (input: { email: string; password: string; displayName: string; timezone: string }) =>
      container.authUseCases.register(input),
    onSuccess: async (session) => {
      setSession(session.user);
      await registerDeviceAfterAuth();
      queryClient.invalidateQueries();
    },
  });

  const logoutMutation = useMutation({
    mutationFn: () => container.authUseCases.logout(),
    onSuccess: () => {
      container.notificationUseCases.clearBackgroundSync().catch(() => {});
      clearSession();
      queryClient.clear();
    },
  });

  const updateProfileMutation = useMutation({
    mutationFn: (input: { displayName: string; timezone: string }) =>
      container.authUseCases.updateProfile(input),
    onSuccess: (user) => {
      setSession(user);
    },
  });

  const changePasswordMutation = useMutation({
    mutationFn: ({ currentPassword, newPassword }: { currentPassword: string; newPassword: string }) =>
      container.authUseCases.changePassword(currentPassword, newPassword),
  });

  return {
    loginMutation,
    registerMutation,
    logoutMutation,
    updateProfileMutation,
    changePasswordMutation,
  };
}

export function useDashboardQuery() {
  const { isAuthenticated } = useSessionStore();
  return useQuery({
    queryKey: queryKeys.dashboard,
    queryFn: () => getAppContainer().dashboardUseCases.getDashboard(),
    enabled: isAuthenticated,
    refetchInterval: 60_000,
  });
}

export function useRequestPartnerSyncMutation() {
  return useMutation({
    mutationFn: () => getAppContainer().dashboardUseCases.requestPartnerSync(),
  });
}

export function useCoupleQuery() {
  const { isAuthenticated, setPairSummary } = useSessionStore();
  return useQuery({
    queryKey: queryKeys.couple,
    queryFn: async () => {
      const pair = await getAppContainer().coupleUseCases.getMyCouple();
      setPairSummary(pair?.pairId ?? null, pair?.partner.displayName ?? null);
      return pair;
    },
    enabled: isAuthenticated,
  });
}

export function useInvitationsQuery() {
  const { isAuthenticated } = useSessionStore();
  return useQuery({
    queryKey: queryKeys.invitations,
    queryFn: () => getAppContainer().coupleUseCases.listPendingInvitations(),
    enabled: isAuthenticated,
  });
}

export function useCoupleMutations() {
  const container = getAppContainer();
  const queryClient = useQueryClient();
  const { setPairSummary } = useSessionStore();

  const invalidateCouple = () => {
    queryClient.invalidateQueries({ queryKey: queryKeys.couple });
    queryClient.invalidateQueries({ queryKey: queryKeys.invitations });
    queryClient.invalidateQueries({ queryKey: queryKeys.dashboard });
  };

  const createInvitation = useMutation({
    mutationFn: (targetEmail?: string) => container.coupleUseCases.createInvitation(targetEmail),
    onSuccess: invalidateCouple,
  });

  const acceptInvitation = useMutation({
    mutationFn: (inviteCode: string) => container.coupleUseCases.acceptInvitation(inviteCode),
    onSuccess: (pair) => {
      setPairSummary(pair.pairId, pair.partner.displayName);
      invalidateCouple();
    },
  });

  const rejectInvitation = useMutation({
    mutationFn: (invitationId: string) => container.coupleUseCases.rejectInvitation(invitationId),
    onSuccess: invalidateCouple,
  });

  const disconnectCouple = useMutation({
    mutationFn: () => container.coupleUseCases.disconnect(),
    onSuccess: () => {
      setPairSummary(null, null);
      queryClient.clear();
    },
  });

  const updateAnniversary = useMutation({
    mutationFn: (relationshipStartedAt: string) =>
      container.coupleUseCases.updateAnniversary(relationshipStartedAt),
    onSuccess: invalidateCouple,
  });

  return {
    createInvitation,
    acceptInvitation,
    rejectInvitation,
    updateAnniversary,
    disconnectCouple,
  };
}

export function useLatestLocationsQuery() {
  const { isAuthenticated } = useSessionStore();
  const isRealtimeConnected = useRealtimeStore((s) => s.isRealtimeConnected);
  return useQuery({
    queryKey: queryKeys.latestLocations,
    queryFn: () => getAppContainer().locationUseCases.getLatestLocations(),
    enabled: isAuthenticated,
    refetchInterval: isRealtimeConnected ? 45_000 : 10_000,
  });
}

export function useLiveLocationTracking(enabled = true) {
  const { isAuthenticated, deviceId, setDeviceId } = useSessionStore();
  const queryClient = useQueryClient();
  const [liveSelfLocation, setLiveSelfLocation] = useState<LocationPoint | null>(null);
  const [isTracking, setIsTracking] = useState(false);

  useEffect(() => {
    if (!enabled || !isAuthenticated) {
      setIsTracking(false);
      return;
    }

    let cancelled = false;
    let stopWatch: (() => void) | undefined;
    const container = getAppContainer();

    (async () => {
      try {
        let activeDeviceId = deviceId;
        if (!activeDeviceId) {
          const reg = await container.authUseCases.registerCurrentDevice();
          activeDeviceId = reg.id;
          if (!cancelled) {
            setDeviceId(activeDeviceId);
          }
        }
        if (cancelled) return;

        const stop = await container.locationUseCases.startForegroundWatch(
          activeDeviceId,
          (point) => {
            if (!cancelled) {
              setLiveSelfLocation(point);
            }
          },
          () => {
            queryClient.invalidateQueries({ queryKey: queryKeys.latestLocations });
            queryClient.invalidateQueries({ queryKey: queryKeys.dashboard });
          },
        );

        if (cancelled) {
          stop();
        } else {
          stopWatch = stop;
          setIsTracking(true);
        }
      } catch {
        if (!cancelled) {
          setIsTracking(false);
        }
      }
    })();

    return () => {
      cancelled = true;
      setIsTracking(false);
      stopWatch?.();
    };
  }, [deviceId, enabled, isAuthenticated, queryClient, setDeviceId]);

  return { liveSelfLocation, isTracking };
}

export function useRealtimeBridge() {
  const { isAuthenticated } = useSessionStore();
  const queryClient = useQueryClient();
  const setRealtimeConnected = useRealtimeStore((s) => s.setRealtimeConnected);
  const showBedtimeAlert = useRealtimeStore((s) => s.showBedtimeAlert);
  const seenNotificationIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (!isAuthenticated) {
      setRealtimeConnected(false);
      return;
    }

    let cancelled = false;
    let disconnect: (() => void) | undefined;
    const container = getAppContainer();

    const deliverIncomingNotification = (item: Parameters<typeof showBedtimeAlert>[0]) => {
      if (seenNotificationIdsRef.current.has(item.id)) {
        return;
      }
      seenNotificationIdsRef.current.add(item.id);
      queryClient.invalidateQueries({ queryKey: queryKeys.notifications });
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboard });
      if (item.type === 'BEDTIME_REMINDER') {
        showBedtimeAlert(item);
        container.notificationUseCases.triggerBedtimeAlarm(item.title, item.body, 'BEDTIME', item.id).catch(() => {});
      } else if (item.type === 'WAKEUP_CALL') {
        showBedtimeAlert(item);
        container.notificationUseCases.triggerBedtimeAlarm(item.title, item.body, 'WAKEUP', item.id).catch(() => {});
      } else if (item.type === 'LOVE_PING') {
        showBedtimeAlert(item);
        container.notificationUseCases
          .triggerBedtimeAlarm(
            item.title,
            item.body,
            'LOVE_PING',
            item.id,
            resolveLovePingSoundKey(item.body),
          )
          .catch(() => {});
      } else if (item.type === 'GEOFENCE_ENTER' || item.type === 'GEOFENCE_EXIT') {
        queryClient.invalidateQueries({ queryKey: queryKeys.latestLocations });
        container.notificationUseCases.showGeofenceAlert(item.title, item.body, item.id).catch(() => {});
      } else {
        container.notificationUseCases.presentLocalAlert(item.title, item.body).catch(() => {});
      }
    };

    container.notificationUseCases.startBackgroundAlertListener().catch(() => {});
    container.notificationUseCases.syncPushToken().catch(() => {});
    container.locationUseCases.syncDeviceTelemetry().catch(() => {});
    const unsubscribeFcm = container.notificationUseCases.subscribeFcmNotifications(
      deliverIncomingNotification,
    );
    const appStateSub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        container.notificationUseCases.startBackgroundAlertListener().catch(() => {});
        container.notificationUseCases.syncPushToken().catch(() => {});
        container.locationUseCases.syncDeviceTelemetry().catch(() => {});
      }
    });

    (async () => {
      try {
        const stop = await container.locationUseCases.connectPartnerRealtime(
          (partnerPoint) => {
            if (cancelled) return;
            queryClient.setQueryData<LatestLocations | undefined>(
              queryKeys.latestLocations,
              (prev) => {
                const selfLoc = prev?.selfLocation ?? null;
                const distanceMeters =
                  selfLoc !== null
                    ? calculateDistanceMeters(
                        selfLoc.latitude,
                        selfLoc.longitude,
                        partnerPoint.latitude,
                        partnerPoint.longitude,
                      )
                    : (prev?.distanceMeters ?? null);

                return {
                  selfStatus: prev?.selfStatus ?? (selfLoc ? 'AVAILABLE' : 'NO_RECORDED_USAGE'),
                  selfLocation: selfLoc,
                  partnerStatus: 'AVAILABLE',
                  partnerLocation: partnerPoint,
                  distanceMeters,
                  partnerBattery: prev?.partnerBattery ?? null,
                };
              },
            );
          },
          (connected) => {
            if (!cancelled) {
              setRealtimeConnected(connected);
            }
          },
          (notification) => {
            if (!cancelled) {
              deliverIncomingNotification(notification);
            }
          },
          (battery) => {
            if (cancelled) return;
            queryClient.setQueryData<LatestLocations | undefined>(
              queryKeys.latestLocations,
              (prev) => (prev ? { ...prev, partnerBattery: battery } : prev),
            );
            queryClient.setQueryData<CoupleDashboard | undefined>(
              queryKeys.dashboard,
              (prev) =>
                prev
                  ? {
                      ...prev,
                      partnerBattery: battery,
                      locations: {
                      ...prev.locations,
                      partnerBattery: battery,
                    },
                  }
                : prev,
            );
          },
          (game) => {
            if (cancelled) return;
            queryClient.setQueryData<CaroGameState>(queryKeys.caroGame, game);
          },
          (wheel) => {
            if (cancelled) return;
            queryClient.setQueryData<DecisionWheelState>(queryKeys.decisionWheel, wheel);
          },
          () => {
            if (cancelled) return;
            const currentDeviceId = useSessionStore.getState().deviceId;
            container.locationUseCases.syncDeviceTelemetry().catch(() => {});
            if (currentDeviceId) {
              container.locationUseCases.captureAndSync(currentDeviceId).catch(() => {});
              container.activityUseCases
                .getSleepSchedule()
                .catch(() => null)
                .then((schedule) =>
                  container.screenTimeUseCases.collectAndSync(currentDeviceId, schedule),
                )
                .then(() => {
                  if (!cancelled) {
                    queryClient.invalidateQueries({ queryKey: ['screenTime'] });
                    queryClient.invalidateQueries({ queryKey: ['activity'] });
                    queryClient.invalidateQueries({ queryKey: queryKeys.dashboard });
                  }
                })
                .catch(() => {});
            }
          },
        );
        if (cancelled) {
          stop();
        } else {
          disconnect = stop;
        }
      } catch {
        if (!cancelled) {
          setRealtimeConnected(false);
        }
      }
    })();

    // Fallback poll every 30s for urgent alerts / love pings / geofences if WS reconnected
    const pollId = setInterval(() => {
      if (cancelled) return;
      container.notificationUseCases
        .list(0, 10)
        .then((page) => {
          if (cancelled) return;
          const cutoffMs = Date.now() - 5 * 60_000;
          for (const item of page.items) {
            const createdMs = Date.parse(item.createdAt);
            if (
              !item.read &&
              (item.type === 'BEDTIME_REMINDER' ||
                item.type === 'WAKEUP_CALL' ||
                item.type === 'LOVE_PING' ||
                item.type === 'GEOFENCE_ENTER' ||
                item.type === 'GEOFENCE_EXIT') &&
              Number.isFinite(createdMs) &&
              createdMs >= cutoffMs
            ) {
              deliverIncomingNotification(item);
            }
          }
        })
        .catch(() => {});
    }, 30_000);

    const telemetryHeartbeatId = setInterval(() => {
      if (cancelled || AppState.currentState !== 'active') return;
      container.locationUseCases.syncDeviceTelemetry().catch(() => {});
    }, 90_000);

    return () => {
      cancelled = true;
      unsubscribeFcm();
      appStateSub.remove();
      clearInterval(pollId);
      clearInterval(telemetryHeartbeatId);
      setRealtimeConnected(false);
      disconnect?.();
      container.notificationUseCases.stopBedtimeAlarm().catch(() => {});
    };
  }, [isAuthenticated, queryClient, setRealtimeConnected, showBedtimeAlert]);
}

export function usePartnerRealtimeLocation(enabled = true) {
  const isRealtimeConnected = useRealtimeStore((s) => s.isRealtimeConnected);
  return { isRealtimeConnected: enabled && isRealtimeConnected };
}

export function useNativeBackgroundSyncBridge() {
  const { isHydrated, isAuthenticated, deviceId } = useSessionStore();
  const privacyQuery = usePrivacySettingsQuery();
  const sleepScheduleQuery = useSleepScheduleQuery();
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!isHydrated || !isAuthenticated) {
      return;
    }
    const container = getAppContainer();
    const resolvedDeviceId = privacyQuery.data?.deviceId ?? deviceId ?? null;
    container.notificationUseCases
      .syncNativeBackgroundMetadata({
        deviceId: resolvedDeviceId,
        expectedBedtime: sleepScheduleQuery.data?.expectedBedtime ?? null,
        expectedWakeTime: sleepScheduleQuery.data?.expectedWakeTime ?? null,
        timezone: sleepScheduleQuery.data?.timezone ?? null,
        locationSharingEnabled: privacyQuery.data?.locationSharingEnabled ?? null,
        screenTimeSharingEnabled: privacyQuery.data?.screenTimeSharingEnabled ?? null,
      })
      .catch(() => {});
  }, [
    deviceId,
    isAuthenticated,
    isHydrated,
    privacyQuery.data?.deviceId,
    privacyQuery.data?.locationSharingEnabled,
    privacyQuery.data?.screenTimeSharingEnabled,
    sleepScheduleQuery.data?.expectedBedtime,
    sleepScheduleQuery.data?.expectedWakeTime,
    sleepScheduleQuery.data?.timezone,
  ]);

  useEffect(() => {
    if (!isHydrated || !isAuthenticated) {
      return;
    }
    const container = getAppContainer();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        container.notificationUseCases
          .syncTokensFromNativeToJs()
          .then((updated) => {
            if (updated) {
              queryClient.invalidateQueries({ queryKey: queryKeys.dashboard });
              queryClient.invalidateQueries({ queryKey: queryKeys.latestLocations });
            }
          })
          .catch(() => {});
      }
    });
    return () => sub.remove();
  }, [isAuthenticated, isHydrated, queryClient]);
}

export function useBackgroundLocationSync() {
  const { isHydrated, isAuthenticated, deviceId } = useSessionStore();
  const privacyQuery = usePrivacySettingsQuery();
  const osPermsQuery = useLocalOsPermissionsQuery();

  useEffect(() => {
    if (!isHydrated || !isAuthenticated || !deviceId) {
      return;
    }
    const locationSharingEnabled = privacyQuery.data?.locationSharingEnabled ?? false;
    const bgGranted = osPermsQuery.data?.locationBackgroundStatus === 'GRANTED';

    getAppContainer()
      .locationUseCases.syncBackgroundTracking(deviceId, locationSharingEnabled && bgGranted)
      .catch(() => {});
  }, [
    deviceId,
    isAuthenticated,
    isHydrated,
    osPermsQuery.data?.locationBackgroundStatus,
    privacyQuery.data?.locationSharingEnabled,
  ]);
}

export function useGeofenceOsSync() {
  const { isHydrated, isAuthenticated, deviceId } = useSessionStore();
  const geofencesQuery = useGeofencesQuery();
  const privacyQuery = usePrivacySettingsQuery();
  const osPermsQuery = useLocalOsPermissionsQuery();

  useEffect(() => {
    if (!isHydrated || !isAuthenticated || !deviceId) {
      return;
    }
    const locationSharingEnabled = privacyQuery.data?.locationSharingEnabled ?? false;
    const geofenceAlertsEnabled = privacyQuery.data?.geofenceAlertsEnabled ?? false;
    const bgGranted = osPermsQuery.data?.locationBackgroundStatus === 'GRANTED';
    const fences =
      locationSharingEnabled && geofenceAlertsEnabled && bgGranted
        ? (geofencesQuery.data ?? [])
        : [];

    getAppContainer()
      .locationUseCases.syncGeofencesToOs(fences, async () => {
        await getAppContainer().locationUseCases.captureAndSync(deviceId).catch(() => {});
      })
      .catch(() => {});
  }, [
    deviceId,
    geofencesQuery.data,
    isAuthenticated,
    isHydrated,
    osPermsQuery.data?.locationBackgroundStatus,
    privacyQuery.data?.geofenceAlertsEnabled,
    privacyQuery.data?.locationSharingEnabled,
  ]);
}

export function useLocationHistoryQuery(target: 'SELF' | 'PARTNER', date: string) {
  const { isAuthenticated } = useSessionStore();
  return useQuery({
    queryKey: queryKeys.locationHistory(target, date),
    queryFn: () => getAppContainer().locationUseCases.getHistory(target, date),
    enabled: isAuthenticated,
  });
}

export function useGeofencesQuery() {
  const { isAuthenticated } = useSessionStore();
  return useQuery({
    queryKey: queryKeys.geofences,
    queryFn: () => getAppContainer().locationUseCases.listGeofences(),
    enabled: isAuthenticated,
  });
}

export function useLocationMutations() {
  const container = getAppContainer();
  const queryClient = useQueryClient();
  const { deviceId } = useSessionStore();

  const captureAndSync = useMutation({
    mutationFn: async () => {
      let activeDeviceId = deviceId;
      if (!activeDeviceId) {
        const reg = await container.authUseCases.registerCurrentDevice();
        activeDeviceId = reg.id;
      }
      return container.locationUseCases.captureAndSync(activeDeviceId);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.latestLocations });
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboard });
      queryClient.invalidateQueries({ queryKey: queryKeys.locationPendingCount });
    },
  });

  const createGeofence = useMutation({
    mutationFn: (input: CreateGeofenceInput) => container.locationUseCases.createGeofence(input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.geofences }),
  });

  const deleteGeofence = useMutation({
    mutationFn: (geofenceId: string) => container.locationUseCases.deleteGeofence(geofenceId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.geofences }),
  });

  return { captureAndSync, createGeofence, deleteGeofence };
}

export function useDailyScreenTimeQuery(date = todayLocalDateIso()) {
  const { isAuthenticated } = useSessionStore();
  return useQuery({
    queryKey: queryKeys.screenTimeDaily(date),
    queryFn: () => getAppContainer().screenTimeUseCases.getDaily(date),
    enabled: isAuthenticated,
    refetchInterval: 60_000,
  });
}

export function usePeriodScreenTimeQuery(range: 'WEEKLY' | 'MONTHLY') {
  const { isAuthenticated } = useSessionStore();
  return useQuery({
    queryKey: queryKeys.screenTimePeriod(range),
    queryFn: () => getAppContainer().screenTimeUseCases.getPeriod(range, todayLocalDateIso()),
    enabled: isAuthenticated,
  });
}

export function useScreenTimeSyncMutation() {
  const container = getAppContainer();
  const queryClient = useQueryClient();
  const { deviceId } = useSessionStore();

  return useMutation({
    mutationFn: async () => {
      let activeDeviceId = deviceId;
      if (!activeDeviceId) {
        const reg = await container.authUseCases.registerCurrentDevice();
        activeDeviceId = reg.id;
      }
      const schedule = await container.activityUseCases.getSleepSchedule().catch(() => null);
      return container.screenTimeUseCases.collectAndSync(activeDeviceId, schedule);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['screenTime'] });
      queryClient.invalidateQueries({ queryKey: ['activity'] });
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboard });
    },
  });
}

export function useDailyActivityQuery(date = todayLocalDateIso()) {
  const { isAuthenticated } = useSessionStore();
  return useQuery({
    queryKey: queryKeys.activityDaily(date),
    queryFn: () => getAppContainer().activityUseCases.getDailyActivity(date),
    enabled: isAuthenticated,
    refetchInterval: 60_000,
  });
}

export function useNighttimeReportQuery(days = 7) {
  const { isAuthenticated } = useSessionStore();
  return useQuery({
    queryKey: queryKeys.nighttimeReport(days),
    queryFn: () => getAppContainer().activityUseCases.getNighttimeReport(todayLocalDateIso(), days),
    enabled: isAuthenticated,
    refetchInterval: 60_000,
  });
}

export function useAutoScreenTimeSync() {
  const { isHydrated, isAuthenticated, deviceId, setDeviceId } = useSessionStore();
  const privacyQuery = usePrivacySettingsQuery();
  const osPermsQuery = useLocalOsPermissionsQuery();
  const queryClient = useQueryClient();
  const lastAttemptMsRef = useRef(0);
  const inFlightRef = useRef(false);

  const sharingEnabled = privacyQuery.data?.screenTimeSharingEnabled ?? false;
  const usageAccessGranted = osPermsQuery.data?.usageAccessGranted ?? false;

  useEffect(() => {
    if (!isHydrated || !isAuthenticated || !sharingEnabled || !usageAccessGranted) {
      return;
    }

    let cancelled = false;
    const container = getAppContainer();

    const runSilentSync = async () => {
      const now = Date.now();
      if (inFlightRef.current || now - lastAttemptMsRef.current < 180_000) {
        return;
      }
      inFlightRef.current = true;
      lastAttemptMsRef.current = now;
      try {
        let activeDeviceId = deviceId;
        if (!activeDeviceId) {
          const reg = await container.authUseCases.registerCurrentDevice();
          activeDeviceId = reg.id;
          if (!cancelled) {
            setDeviceId(activeDeviceId);
          }
        }
        if (cancelled) return;
        const schedule = await container.activityUseCases.getSleepSchedule().catch(() => null);
        await container.screenTimeUseCases.collectAndSync(activeDeviceId, schedule);
        if (!cancelled) {
          queryClient.invalidateQueries({ queryKey: ['screenTime'] });
          queryClient.invalidateQueries({ queryKey: ['activity'] });
          queryClient.invalidateQueries({ queryKey: queryKeys.dashboard });
        }
      } catch {
        // Silent background sync; user can still trigger manually on error
      } finally {
        inFlightRef.current = false;
      }
    };

    runSilentSync();

    const appStateSub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        runSilentSync();
      }
    });

    const intervalId = setInterval(() => {
      runSilentSync();
    }, 300_000);

    return () => {
      cancelled = true;
      appStateSub.remove();
      clearInterval(intervalId);
    };
  }, [
    deviceId,
    isAuthenticated,
    isHydrated,
    queryClient,
    setDeviceId,
    sharingEnabled,
    usageAccessGranted,
  ]);
}

export function useSleepScheduleQuery() {
  const { isAuthenticated } = useSessionStore();
  return useQuery({
    queryKey: queryKeys.sleepSchedule,
    queryFn: () => getAppContainer().activityUseCases.getSleepSchedule(),
    enabled: isAuthenticated,
  });
}

export function useSleepScheduleMutation() {
  const container = getAppContainer();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (schedule: SleepSchedule) => container.activityUseCases.upsertSleepSchedule(schedule),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.sleepSchedule });
      queryClient.invalidateQueries({ queryKey: ['activity'] });
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboard });
    },
  });
}

export function usePrivacySettingsQuery() {
  const { isAuthenticated } = useSessionStore();
  return useQuery({
    queryKey: queryKeys.privacy,
    queryFn: () => getAppContainer().privacyUseCases.getSettings(),
    enabled: isAuthenticated,
  });
}

export function useLocalOsPermissionsQuery() {
  const { isAuthenticated } = useSessionStore();
  return useQuery({
    queryKey: queryKeys.osPermissions,
    queryFn: () => getAppContainer().privacyUseCases.inspectDeviceOsPermissions(),
    enabled: isAuthenticated,
  });
}

export function usePrivacyMutations() {
  const container = getAppContainer();
  const queryClient = useQueryClient();
  const { clearSession } = useSessionStore();

  const updateSettings = useMutation({
    mutationFn: (input: UpdatePrivacyInput) => container.privacyUseCases.updateSettings(input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.privacy });
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboard });
    },
  });

  const deleteAccount = useMutation({
    mutationFn: (currentPassword: string) => container.privacyUseCases.deleteAccount(currentPassword),
    onSuccess: () => {
      container.notificationUseCases.clearBackgroundSync().catch(() => {});
      clearSession();
      queryClient.clear();
    },
  });

  return { updateSettings, deleteAccount };
}

export function useNotificationsQuery() {
  const { isAuthenticated } = useSessionStore();
  return useQuery({
    queryKey: queryKeys.notifications,
    queryFn: () => getAppContainer().notificationUseCases.list(0, 30),
    enabled: isAuthenticated,
    refetchInterval: 30_000,
  });
}

export function useNotificationPreferencesQuery() {
  const { isAuthenticated } = useSessionStore();
  return useQuery({
    queryKey: queryKeys.notificationPreferences,
    queryFn: () => getAppContainer().notificationUseCases.getPreferences(),
    enabled: isAuthenticated,
  });
}

export function useNotificationMutations() {
  const container = getAppContainer();
  const queryClient = useQueryClient();

  const markAsRead = useMutation({
    mutationFn: (id: string) => container.notificationUseCases.markAsRead(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.notifications });
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboard });
    },
  });

  const updatePreferences = useMutation({
    mutationFn: (prefs: NotificationPreferences) =>
      container.notificationUseCases.updatePreferences(prefs),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.notificationPreferences }),
  });

  const sendBedtimeNudge = useMutation({
    mutationFn: (message?: string) => container.notificationUseCases.sendBedtimeNudge(message),
  });

  const sendWakeUpCall = useMutation({
    mutationFn: (message?: string) => container.notificationUseCases.sendWakeUpCall(message),
  });

  const sendLovePing = useMutation({
    mutationFn: (message: string) => container.notificationUseCases.sendLovePing(message),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.notifications });
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboard });
    },
  });

  const stopBedtimeAlarm = useCallback(() => {
    container.notificationUseCases.stopBedtimeAlarm().catch(() => {});
  }, [container]);

  return {
    markAsRead,
    updatePreferences,
    sendBedtimeNudge,
    sendWakeUpCall,
    sendLovePing,
    stopBedtimeAlarm,
  };
}

let hasAutoCheckedUpdateThisSession = false;

export function useAppUpdateCheck() {
  const lastCheck = useUpdateStore((s) => s.lastCheck);
  const setLastCheck = useUpdateStore((s) => s.setLastCheck);
  const openModal = useUpdateStore((s) => s.openModal);
  const [isChecking, setIsChecking] = useState(false);

  const installedVersionQuery = useQuery({
    queryKey: ['app', 'installedVersion'] as const,
    queryFn: () => getAppContainer().appUpdateUseCases.getInstalledVersion(),
    staleTime: Infinity,
  });

  const checkForUpdateNow = useCallback(
    async (openModalOnAvailable = true) => {
      setIsChecking(true);
      try {
        const result = await getAppContainer().appUpdateUseCases.checkForUpdate();
        setLastCheck(result, openModalOnAvailable);
        if (result.updateAvailable && openModalOnAvailable) {
          openModal();
        }
        return result;
      } catch {
        return null;
      } finally {
        setIsChecking(false);
      }
    },
    [openModal, setLastCheck],
  );

  useEffect(() => {
    if (hasAutoCheckedUpdateThisSession) {
      return;
    }
    hasAutoCheckedUpdateThisSession = true;
    let active = true;
    const container = getAppContainer();
    container.appUpdateUseCases
      .checkForUpdate()
      .then((result) => {
        if (active) {
          setLastCheck(result, true);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [setLastCheck]);

  return {
    installedVersion: lastCheck?.current ?? installedVersionQuery.data ?? { versionName: '0.2.0', versionCode: 2 },
    lastCheck,
    isChecking,
    checkForUpdateNow,
    openUpdateModal: openModal,
  };
}

export function useAppUpdateActions() {
  const pollTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const {
    lastCheck,
    setDownloadProgress,
    setStatusMessage,
    resetDownloadState,
    dismissModal,
  } = useUpdateStore();

  const clearPoll = useCallback(() => {
    if (pollTimerRef.current !== null) {
      clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  }, []);

  useEffect(() => clearPoll, [clearPoll]);

  const triggerInstallReadyApk = useCallback(async () => {
    try {
      const outcome = await getAppContainer().appUpdateUseCases.installDownloadedApk();
      if (outcome === 'PERMISSION_REQUIRED') {
        setStatusMessage(
          'Vui lòng bật "Cho phép từ nguồn này" trong Cài đặt Android vừa mở, rồi bấm Cài đặt bản APK đã tải.',
        );
      } else if (outcome === 'STARTED') {
        setStatusMessage('Đã mở trình cài đặt APK Android.');
        if (!lastCheck?.latest.mandatory) {
          dismissModal();
        }
      } else {
        setStatusMessage('Không mở được trình cài đặt APK, hãy thử mở link tải bằng trình duyệt.');
      }
    } catch {
      setStatusMessage('Không mở được trình cài đặt APK, hãy thử mở link tải bằng trình duyệt.');
    }
  }, [dismissModal, lastCheck?.latest.mandatory, setStatusMessage]);

  const startApkUpdate = useCallback(async () => {
    const apkUrl = lastCheck?.latest.apkUrl;
    if (!apkUrl) {
      setStatusMessage('Chưa có đường dẫn file APK.');
      return;
    }

    resetDownloadState();
    clearPoll();

    try {
      const started = await getAppContainer().appUpdateUseCases.startDownload(apkUrl);
      if (!started) {
        setStatusMessage('Không thể bắt đầu tải APK.');
        return;
      }

      setDownloadProgress({
        status: 'DOWNLOADING',
        progressPercent: 0,
        downloadedBytes: 0,
        totalBytes: 0,
        errorMessage: null,
      });

      pollTimerRef.current = setInterval(() => {
        getAppContainer()
          .appUpdateUseCases.getDownloadProgress()
          .then((progress) => {
            setDownloadProgress(progress);
            if (progress.status === 'READY') {
              clearPoll();
              triggerInstallReadyApk().catch(() => {});
            } else if (progress.status === 'FAILED') {
              clearPoll();
              setStatusMessage(
                progress.errorMessage || 'Tải APK thất bại. Hãy thử mở link tải bằng trình duyệt.',
              );
            }
          })
          .catch(() => {});
      }, 450);
    } catch {
      setStatusMessage('Không thể bắt đầu tải APK.');
    }
  }, [clearPoll, lastCheck?.latest.apkUrl, resetDownloadState, setDownloadProgress, setStatusMessage, triggerInstallReadyApk]);

  return { startApkUpdate, triggerInstallReadyApk };
}

export function useCaroGameQuery() {
  const { isAuthenticated } = useSessionStore();
  const isRealtimeConnected = useRealtimeStore((s) => s.isRealtimeConnected);
  return useQuery({
    queryKey: queryKeys.caroGame,
    queryFn: () => getAppContainer().gameUseCases.getCaroGame(),
    enabled: isAuthenticated,
    refetchInterval: isRealtimeConnected ? 20_000 : 4_000,
  });
}

export function useCaroMutations() {
  const container = getAppContainer();
  const queryClient = useQueryClient();

  const makeMove = useMutation({
    mutationFn: ({ row, col }: { row: number; col: number }) =>
      container.gameUseCases.makeCaroMove(row, col),
    onSuccess: (game) => {
      queryClient.setQueryData<CaroGameState>(queryKeys.caroGame, game);
    },
  });

  const resetGame = useMutation({
    mutationFn: () => container.gameUseCases.resetCaroGame(),
    onSuccess: (game) => {
      queryClient.setQueryData<CaroGameState>(queryKeys.caroGame, game);
    },
  });

  return { makeMove, resetGame };
}

export function useDecisionWheelQuery() {
  const { isAuthenticated } = useSessionStore();
  const isRealtimeConnected = useRealtimeStore((s) => s.isRealtimeConnected);
  return useQuery({
    queryKey: queryKeys.decisionWheel,
    queryFn: () => getAppContainer().gameUseCases.getDecisionWheel(),
    enabled: isAuthenticated,
    refetchInterval: isRealtimeConnected ? 25_000 : 5_000,
  });
}

export function useDecisionWheelMutations() {
  const container = getAppContainer();
  const queryClient = useQueryClient();

  const updateWheel = useMutation({
    mutationFn: (input: { title?: string; options: string[] }) =>
      container.gameUseCases.updateDecisionWheel(input),
    onSuccess: (wheel) => {
      queryClient.setQueryData<DecisionWheelState>(queryKeys.decisionWheel, wheel);
    },
  });

  const spinWheel = useMutation({
    mutationFn: () => container.gameUseCases.spinDecisionWheel(),
    onSuccess: (wheel) => {
      queryClient.setQueryData<DecisionWheelState>(queryKeys.decisionWheel, wheel);
    },
  });

  return { updateWheel, spinWheel };
}

export function useGameSound() {
  return useCallback((effect: GameSoundEffect) => {
    getAppContainer().gameSound.play(effect);
  }, []);
}
