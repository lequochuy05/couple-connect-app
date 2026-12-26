import * as Notifications from 'expo-notifications';
import { AppState, Platform, Vibration } from 'react-native';
import {
  AlarmSoundKey,
  clearNativeBackgroundContext,
  clearNativeFcmAuthContext,
  getAlertServiceTokens,
  getNativeFcmToken,
  markNotificationSeen,
  postInsistentBedtimeNotification,
  scheduleBackgroundSync,
  startBedtimeAlarm,
  startPartnerAlertService,
  stopBedtimeAlarm as stopNativeBedtimeAlarm,
  stopPartnerAlertService,
  subscribeFcmPartnerNotifications,
  syncNativeAuthTokens,
  syncNativeFcmAuthContext,
  updateNativeSyncMetadata,
} from '@modules/screen-time';
import { NotificationItem, PartnerAlarmKind } from '@/domain/entities/models';
import { OsPermissionStatus } from '@/shared/constants/telemetry';

export const BEDTIME_CHANNEL_ID = 'bedtime-reminders-di-ngu-v4';
export const WAKEUP_CHANNEL_ID = 'wakeup-calls-thuc-day-v2';
export const LOVE_PING_CHANNEL_ID = 'couple-love-pings-v1';
export const GEOFENCE_ALERT_CHANNEL_ID = 'partner-geofence-alerts-v1';
export const BEDTIME_SOUND_FILE = 'di_ngu.m4a';
export const WAKEUP_SOUND_FILE = 'thuc_day.m4a';
export const BEDTIME_VIBRATION_PATTERN = [0, 750, 220, 750, 220, 1000, 300];
export const HEARTBEAT_VIBRATION_PATTERN = [0, 70, 90, 120];
let handlerConfigured = false;
const readyChannels = new Set<string>();

function resolveAlarmSpec(
  kind: PartnerAlarmKind,
  soundKeyOverride?: string,
): {
  channelId: string;
  channelName: string;
  soundFile: string;
  soundKey: AlarmSoundKey;
  defaultDurationMs: number;
} {
  if (kind === 'WAKEUP') {
    return {
      channelId: WAKEUP_CHANNEL_ID,
      channelName: 'Gọi dậy (Chuông to & Rung)',
      soundFile: WAKEUP_SOUND_FILE,
      soundKey: 'thuc_day',
      defaultDurationMs: 45_000,
    };
  }
  if (kind === 'LOVE_PING') {
    const key = (soundKeyOverride || 'ping_nho_cuc_kit') as AlarmSoundKey;
    return {
      channelId: 'love-ping-voice-v2',
      channelName: 'Nhắn iu 1 chạm (Voice & Rung)',
      soundFile: `${key}.m4a`,
      soundKey: key,
      defaultDurationMs: key === 'ping_xuan_den' ? 28_000 : 20_000,
    };
  }
  return {
    channelId: BEDTIME_CHANNEL_ID,
    channelName: 'Nhắc nhở đi ngủ (Chuông to & Rung)',
    soundFile: BEDTIME_SOUND_FILE,
    soundKey: 'di_ngu',
    defaultDurationMs: 30_000,
  };
}

function ensureNotificationHandler(): void {
  if (handlerConfigured) return;
  handlerConfigured = true;
  if (typeof Notifications.setNotificationHandler === 'function') {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowAlert: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
      }),
    });
  }
}

export class NotificationPermissionAdapter {
  constructor() {
    ensureNotificationHandler();
  }

  async getStatus(): Promise<OsPermissionStatus> {
    try {
      const current = await Notifications.getPermissionsAsync();
      return current.status === 'granted' ? 'GRANTED' : 'DENIED';
    } catch {
      return 'UNKNOWN';
    }
  }

  async requestPermission(): Promise<boolean> {
    try {
      const result = await Notifications.requestPermissionsAsync();
      return result.status === 'granted';
    } catch {
      return false;
    }
  }

  async getFcmToken(): Promise<string | null> {
    if (Platform.OS !== 'android') {
      return null;
    }
    try {
      const nativeToken = await getNativeFcmToken();
      if (nativeToken && nativeToken.trim()) {
        return nativeToken.trim();
      }
    } catch {
      // Try Expo PushTokenManager fallback below
    }
    try {
      if (typeof Notifications.getDevicePushTokenAsync === 'function') {
        const tokenObj = await Notifications.getDevicePushTokenAsync();
        if (typeof tokenObj?.data === 'string' && tokenObj.data.trim()) {
          return tokenObj.data.trim();
        }
      }
    } catch {
      // Expected when google-services.json has not been bundled yet
    }
    return null;
  }

  async syncFcmAuthContext(
    apiBaseUrl: string,
    accessToken: string,
    installationId: string,
  ): Promise<void> {
    if (Platform.OS !== 'android') return;
    try {
      await syncNativeFcmAuthContext(apiBaseUrl, accessToken, installationId);
    } catch {
      // Non-fatal
    }
  }

  async clearFcmAuthContext(): Promise<void> {
    if (Platform.OS !== 'android') return;
    try {
      await clearNativeFcmAuthContext();
    } catch {
      // Non-fatal
    }
  }

  subscribeFcmNotifications(onNotification: (item: NotificationItem) => void): () => void {
    if (Platform.OS !== 'android') {
      return () => {};
    }
    return subscribeFcmPartnerNotifications((payload) => {
      if (!payload?.title && !payload?.body) return;
      onNotification({
        id: payload.id || `${Date.now()}`,
        type: payload.type || 'GENERAL',
        title: payload.title || 'Thông báo từ người thương',
        body: payload.body || '',
        read: false,
        createdAt: payload.createdAt || new Date().toISOString(),
      });
    });
  }

  async ensureAlarmChannel(kind: PartnerAlarmKind = 'BEDTIME'): Promise<void> {
    const spec = resolveAlarmSpec(kind);
    if (readyChannels.has(spec.channelId) || Platform.OS !== 'android') {
      return;
    }
    if (typeof Notifications.setNotificationChannelAsync === 'function') {
      await Notifications.setNotificationChannelAsync(spec.channelId, {
        name: spec.channelName,
        importance: Notifications.AndroidImportance.MAX,
        vibrationPattern: BEDTIME_VIBRATION_PATTERN,
        enableVibrate: true,
        enableLights: true,
        lightColor: '#db2777',
        sound: spec.soundFile,
        bypassDnd: false,
        lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
        audioAttributes: {
          usage: Notifications.AndroidAudioUsage.NOTIFICATION,
          contentType: Notifications.AndroidAudioContentType.SONIFICATION,
        },
      });
      readyChannels.add(spec.channelId);
    }
  }

  async ensureBedtimeChannel(): Promise<void> {
    await this.ensureAlarmChannel('BEDTIME');
  }

  async presentLocalNotification(
    title: string,
    body: string,
    kind: PartnerAlarmKind = 'BEDTIME',
  ): Promise<void> {
    ensureNotificationHandler();
    const spec = resolveAlarmSpec(kind);
    try {
      const current = await Notifications.getPermissionsAsync();
      if (current.status !== 'granted') {
        return;
      }
      await this.ensureAlarmChannel(kind);
      if (typeof Notifications.scheduleNotificationAsync === 'function') {
        await Notifications.scheduleNotificationAsync({
          content: {
            title,
            body,
            sound: Platform.OS === 'android' ? spec.soundFile : true,
            ...(Platform.OS === 'android' ? { channelId: spec.channelId } : {}),
          },
          trigger: null,
        });
      }
    } catch {
      // Non-fatal on emulators/mock environments
    }
  }

  async triggerBedtimeAlarm(
    title: string,
    body: string,
    kind: PartnerAlarmKind = 'BEDTIME',
    durationMs?: number,
    notificationId?: string,
    soundKeyOverride?: string,
  ): Promise<void> {
    ensureNotificationHandler();
    const spec = resolveAlarmSpec(kind, soundKeyOverride);
    const effectiveDurationMs = durationMs ?? spec.defaultDurationMs;

    if (Platform.OS === 'android' && notificationId) {
      try {
        const isNew = await markNotificationSeen(notificationId);
        if (!isNew) {
          return;
        }
      } catch {
        // Proceed if native dedupe check is unavailable
      }
    }

    const isForeground = AppState?.currentState === 'active';

    if (isForeground) {
      if (Platform.OS === 'android') {
        try {
          const started = await startBedtimeAlarm(effectiveDurationMs, spec.soundKey);
          if (started) {
            return;
          }
        } catch {
          // Fall back to React Native Vibration + notification below
        }
      }
      try {
        Vibration?.vibrate?.(BEDTIME_VIBRATION_PATTERN, true);
      } catch {
        // Non-fatal if vibrator unavailable
      }
      await this.presentLocalNotification(title, body, kind);
      return;
    }

    try {
      const current = await Notifications.getPermissionsAsync();
      if (current.status === 'granted') {
        await this.ensureAlarmChannel(kind);
        if (Platform.OS === 'android') {
          try {
            const posted = await postInsistentBedtimeNotification(
              title,
              body,
              effectiveDurationMs,
              spec.soundKey,
            );
            if (posted) {
              return;
            }
          } catch {
            // Fall back to standard Expo local notification below
          }
        }
        await this.presentLocalNotification(title, body, kind);
      }
      Vibration?.vibrate?.(BEDTIME_VIBRATION_PATTERN, false);
    } catch {
      // Non-fatal on emulators/mock environments
    }
  }

  async stopBedtimeAlarm(): Promise<void> {
    try {
      await stopNativeBedtimeAlarm();
    } catch {
      // Non-fatal
    }
    try {
      Vibration?.cancel?.();
    } catch {
      // Non-fatal
    }
  }

  /**
   * Soft heartbeat vibration and gentle non-intrusive notification for 1-tap love pings.
   */
  async triggerGentleLovePing(
    title: string,
    body: string,
    notificationId?: string,
  ): Promise<void> {
    ensureNotificationHandler();
    if (Platform.OS === 'android' && notificationId) {
      try {
        const isNew = await markNotificationSeen(notificationId);
        if (!isNew) {
          return;
        }
      } catch {
        // Proceed if native dedupe check is unavailable
      }
    }
    try {
      Vibration?.vibrate?.(HEARTBEAT_VIBRATION_PATTERN, false);
    } catch {
      // Non-fatal if vibrator unavailable
    }

    if (AppState?.currentState === 'active') {
      return;
    }

    try {
      const current = await Notifications.getPermissionsAsync();
      if (current.status !== 'granted') {
        return;
      }
      if (Platform.OS === 'android' && !readyChannels.has(LOVE_PING_CHANNEL_ID)) {
        if (typeof Notifications.setNotificationChannelAsync === 'function') {
          await Notifications.setNotificationChannelAsync(LOVE_PING_CHANNEL_ID, {
            name: 'Nhắn yêu nhẹ nhàng',
            importance:
              Notifications.AndroidImportance?.DEFAULT ??
              Notifications.AndroidImportance?.MAX ??
              3,
            enableVibrate: false,
            enableLights: true,
            lightColor: '#db2777',
            lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
          });
          readyChannels.add(LOVE_PING_CHANNEL_ID);
        }
      }
      if (typeof Notifications.scheduleNotificationAsync === 'function') {
        await Notifications.scheduleNotificationAsync({
          content: {
            title,
            body,
            sound: false,
            ...(Platform.OS === 'android' ? { channelId: LOVE_PING_CHANNEL_ID } : {}),
          },
          trigger: null,
        });
      }
    } catch {
      // Non-fatal
    }
  }

  /**
   * Heads-up notification when partner arrives at or leaves a registered geofence zone.
   */
  async showGeofenceNotification(
    title: string,
    body: string,
    notificationId?: string,
  ): Promise<void> {
    ensureNotificationHandler();
    if (Platform.OS === 'android' && notificationId) {
      try {
        const isNew = await markNotificationSeen(notificationId);
        if (!isNew) {
          return;
        }
      } catch {
        // Proceed if native dedupe check is unavailable
      }
    }

    try {
      const current = await Notifications.getPermissionsAsync();
      if (current.status !== 'granted') {
        return;
      }
      if (Platform.OS === 'android' && !readyChannels.has(GEOFENCE_ALERT_CHANNEL_ID)) {
        if (typeof Notifications.setNotificationChannelAsync === 'function') {
          await Notifications.setNotificationChannelAsync(GEOFENCE_ALERT_CHANNEL_ID, {
            name: 'Cảnh báo Vùng an toàn',
            importance:
              Notifications.AndroidImportance?.HIGH ??
              Notifications.AndroidImportance?.MAX ??
              4,
            enableVibrate: true,
            enableLights: true,
            lightColor: '#db2777',
            lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
          });
          readyChannels.add(GEOFENCE_ALERT_CHANNEL_ID);
        }
      }
      if (typeof Notifications.scheduleNotificationAsync === 'function') {
        await Notifications.scheduleNotificationAsync({
          content: {
            title,
            body,
            sound: true,
            ...(Platform.OS === 'android' ? { channelId: GEOFENCE_ALERT_CHANNEL_ID } : {}),
          },
          trigger: null,
        });
      }
    } catch {
      // Non-fatal
    }
  }

  async startBackgroundAlertListener(
    apiBaseUrl: string,
    wsBaseUrl: string,
    accessToken: string,
    refreshToken: string,
  ): Promise<boolean> {
    if (Platform.OS !== 'android') {
      return false;
    }
    try {
      return await startPartnerAlertService(
        apiBaseUrl,
        wsBaseUrl,
        accessToken,
        refreshToken,
      );
    } catch {
      return false;
    }
  }

  async stopBackgroundAlertListener(): Promise<void> {
    if (Platform.OS !== 'android') {
      return;
    }
    try {
      await stopPartnerAlertService();
    } catch {
      // Non-fatal
    }
  }

  async syncNativeAuth(
    apiBaseUrl: string,
    wsBaseUrl: string,
    accessToken: string,
    refreshToken: string,
  ): Promise<void> {
    if (Platform.OS !== 'android') {
      return;
    }
    try {
      await syncNativeAuthTokens(apiBaseUrl, wsBaseUrl, accessToken, refreshToken);
      await scheduleBackgroundSync();
    } catch {
      // Non-fatal
    }
  }

  async getNativeTokens(): Promise<{ accessToken: string | null; refreshToken: string | null }> {
    if (Platform.OS !== 'android') {
      return { accessToken: null, refreshToken: null };
    }
    try {
      return await getAlertServiceTokens();
    } catch {
      return { accessToken: null, refreshToken: null };
    }
  }

  async syncBackgroundMetadata(input: {
    apiBaseUrl?: string | null;
    wsBaseUrl?: string | null;
    deviceId?: string | null;
    installationId?: string | null;
    expectedBedtime?: string | null;
    expectedWakeTime?: string | null;
    timezone?: string | null;
    locationSharingEnabled?: boolean | null;
    screenTimeSharingEnabled?: boolean | null;
  }): Promise<void> {
    if (Platform.OS !== 'android') {
      return;
    }
    try {
      await updateNativeSyncMetadata(input);
      await scheduleBackgroundSync();
    } catch {
      // Non-fatal
    }
  }

  async clearBackgroundSync(): Promise<void> {
    if (Platform.OS !== 'android') {
      return;
    }
    try {
      await clearNativeBackgroundContext();
    } catch {
      // Non-fatal
    }
  }
}
