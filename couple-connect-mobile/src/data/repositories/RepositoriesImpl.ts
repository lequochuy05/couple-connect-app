import {
  ActivityRepository,
  AppUpdateRepository,
  AuthRepository,
  CoupleRepository,
  DashboardRepository,
  GameRepository,
  LocationRepository,
  NotificationRepository,
  PrivacyRepository,
  ScreenTimeRepository,
} from '@/domain/repositories/repositories';
import {
  AuthSession,
  BatchSyncAck,
  CaroGameState,
  CouplePair,
  CreateGeofenceInput,
  DecisionWheelState,
  Geofence,
  LocalOsPermissionsSnapshot,
  LocationPoint,
  NotificationItem,
  PartnerAlarmKind,
  PartnerBatteryStatus,
  PrivacySettings,
  RegisteredDevice,
  SleepSchedule,
  UpdatePrivacyInput,
  UserProfile,
} from '@/domain/entities/models';
import {
  CoupleConnectApiClient,
  LocationSamplePayload,
  ScreenTimeDaySyncPayload,
} from '@/infrastructure/api/CoupleConnectApiClient';
import { SqliteClient } from '@/infrastructure/database/SqliteClient';
import {
  AdaptiveLocationTracker,
  CapturedLocationSample,
  setBackgroundLocationListener,
  setGeofenceWakeListener,
} from '@/infrastructure/location/AdaptiveLocationTracker';
import { DeviceInfoAdapter } from '@/infrastructure/native/DeviceInfoAdapter';
import { SecureTokenStorage } from '@/infrastructure/native/SecureTokenStorage';
import { NotificationPermissionAdapter } from '@/infrastructure/notifications/NotificationPermissionAdapter';
import { RealtimeLocationClient } from '@/infrastructure/realtime/RealtimeLocationClient';
import { ScreenTimeNativeAdapter } from '@/infrastructure/screen-time/ScreenTimeNativeAdapter';
import { ApkUpdateNativeAdapter } from '@/infrastructure/updates/ApkUpdateNativeAdapter';
import { AppError } from '@/shared/errors/AppError';
import { getAppEnvironment } from '@/shared/config/env';
import { TelemetryStatus } from '@/shared/constants/telemetry';
import { formatAppDisplayName } from '@/shared/utils/appLabels';
import { calculateDistanceMeters } from '@/shared/utils/geo';

const META_DEVICE_ID = 'active_device_id';
const META_LOCATION_ONBOARDING_PROMPTED = 'location_prompt_asked_v1';
const META_UI_FONT_SCALE_PERCENT = 'ui_font_scale_percent_v1';
const META_CACHED_USER_PROFILE = 'cached_user_profile_v1';

function createUuidV4Fallback(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export class AuthRepositoryImpl implements AuthRepository {
  constructor(
    private readonly api: CoupleConnectApiClient,
    private readonly tokenStorage: SecureTokenStorage,
    private readonly sqlite: SqliteClient,
    private readonly deviceInfo: DeviceInfoAdapter,
    private readonly notificationPerm?: NotificationPermissionAdapter,
  ) {}

  private async cacheUserProfile(user: UserProfile): Promise<void> {
    await this.sqlite.setMeta(META_CACHED_USER_PROFILE, JSON.stringify(user)).catch(() => {});
  }

  private async getCachedUserProfile(): Promise<UserProfile | null> {
    const raw = await this.sqlite.getMeta(META_CACHED_USER_PROFILE).catch(() => null);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as UserProfile;
    } catch {
      return null;
    }
  }

  private async syncTokensToNativeIfAvailable(
    accessToken: string,
    refreshToken: string,
  ): Promise<void> {
    if (!this.notificationPerm) return;
    const env = getAppEnvironment();
    await this.notificationPerm
      .syncNativeAuth(env.apiBaseUrl, env.wsBaseUrl, accessToken, refreshToken)
      .catch(() => {});
  }

  async restoreSession(): Promise<{ user: UserProfile; deviceId: string | null } | null> {
    if (this.notificationPerm) {
      const nativeTokens = await this.notificationPerm.getNativeTokens().catch(() => null);
      if (nativeTokens?.accessToken && nativeTokens?.refreshToken) {
        const currentRefresh = await this.tokenStorage.getRefreshToken().catch(() => null);
        if (nativeTokens.refreshToken !== currentRefresh) {
          await this.tokenStorage.saveTokens({
            accessToken: nativeTokens.accessToken,
            refreshToken: nativeTokens.refreshToken,
          });
        }
      }
    }

    const accessToken = await this.tokenStorage.getAccessToken();
    const refreshToken = await this.tokenStorage.getRefreshToken();
    if (!accessToken && !refreshToken) {
      return null;
    }
    try {
      const user = await this.api.getProfile();
      await this.cacheUserProfile(user);
      let deviceId = await this.sqlite.getMeta(META_DEVICE_ID);
      if (!deviceId) {
        const dev = await this.registerCurrentDevice();
        deviceId = dev.id;
      }
      const [latestAccess, latestRefresh] = await Promise.all([
        this.tokenStorage.getAccessToken().catch(() => null),
        this.tokenStorage.getRefreshToken().catch(() => null),
      ]);
      if (latestAccess && latestRefresh) {
        await this.syncTokensToNativeIfAvailable(latestAccess, latestRefresh);
      }
      return { user, deviceId };
    } catch (error) {
      if (error instanceof AppError && error.code === 'UNAUTHORIZED') {
        const remainingRefresh = await this.tokenStorage.getRefreshToken().catch(() => null);
        if (!remainingRefresh) {
          await this.notificationPerm?.clearBackgroundSync().catch(() => {});
          await this.sqlite.setMeta(META_CACHED_USER_PROFILE, '').catch(() => {});
          return null;
        }
        // Transient refresh failure kept tokens intact: fall back to cached session if available
      }
      const cachedUser = await this.getCachedUserProfile();
      const stillHasRefresh = await this.tokenStorage.getRefreshToken().catch(() => null);
      if (cachedUser && stillHasRefresh) {
        const deviceId = await this.sqlite.getMeta(META_DEVICE_ID).catch(() => null);
        return { user: cachedUser, deviceId };
      }
      throw error;
    }
  }

  async register(input: {
    email: string;
    password: string;
    displayName: string;
    timezone: string;
  }): Promise<AuthSession> {
    const session = await this.api.register(input);
    await this.tokenStorage.saveTokens({
      accessToken: session.accessToken,
      refreshToken: session.refreshToken,
    });
    await this.cacheUserProfile(session.user);
    await this.syncTokensToNativeIfAvailable(session.accessToken, session.refreshToken);
    return session;
  }

  async login(input: { email: string; password: string }): Promise<AuthSession> {
    const descriptor = await this.deviceInfo.getDeviceDescriptor();
    const session = await this.api.login({
      ...input,
      deviceInstallationId: descriptor.installationId,
    });
    await this.tokenStorage.saveTokens({
      accessToken: session.accessToken,
      refreshToken: session.refreshToken,
    });
    await this.cacheUserProfile(session.user);
    await this.syncTokensToNativeIfAvailable(session.accessToken, session.refreshToken);
    return session;
  }

  async logout(): Promise<void> {
    const refreshToken = await this.tokenStorage.getRefreshToken();
    try {
      const descriptor = await this.deviceInfo.getDeviceDescriptor().catch(() => null);
      if (descriptor) {
        await this.api.clearDeviceFcmToken(descriptor.installationId).catch(() => {});
      }
      await this.notificationPerm?.clearBackgroundSync().catch(() => {});
      await this.notificationPerm?.clearFcmAuthContext().catch(() => {});
      if (refreshToken) {
        await this.api.logout(refreshToken);
      }
    } finally {
      await this.tokenStorage.clearTokens();
      await this.sqlite.clearAllData();
    }
  }

  getProfile() {
    return this.api.getProfile();
  }

  async updateProfile(input: { displayName: string; timezone: string; avatarKey?: string | null }) {
    const user = await this.api.updateProfile(input);
    await this.cacheUserProfile(user);
    return user;
  }

  changePassword(input: { currentPassword: string; newPassword: string }) {
    return this.api.changePassword(input);
  }

  async registerCurrentDevice(): Promise<RegisteredDevice> {
    const descriptor = await this.deviceInfo.getDeviceDescriptor();
    const fcmToken = (await this.notificationPerm?.getFcmToken().catch(() => null)) ?? null;
    const device = await this.api.registerDevice({
      installationId: descriptor.installationId,
      deviceName: descriptor.deviceName,
      manufacturer: descriptor.manufacturer,
      model: descriptor.model,
      androidSdk: descriptor.androidSdk,
      appVersion: descriptor.appVersion,
      fcmToken,
    });
    const env = getAppEnvironment();
    const [accessToken, refreshToken] = await Promise.all([
      this.tokenStorage.getAccessToken().catch(() => null),
      this.tokenStorage.getRefreshToken().catch(() => null),
    ]);
    if (accessToken) {
      await this.notificationPerm?.syncFcmAuthContext(
        env.apiBaseUrl,
        accessToken,
        descriptor.installationId,
      );
      if (refreshToken) {
        await this.syncTokensToNativeIfAvailable(accessToken, refreshToken);
      }
    }
    await this.notificationPerm
      ?.syncBackgroundMetadata({
        apiBaseUrl: env.apiBaseUrl,
        wsBaseUrl: env.wsBaseUrl,
        deviceId: device.id,
        installationId: descriptor.installationId,
        timezone: descriptor.timezone,
      })
      .catch(() => {});
    await this.sqlite.setMeta(META_DEVICE_ID, device.id);
    return device;
  }
}

export class CoupleRepositoryImpl implements CoupleRepository {
  constructor(
    private readonly api: CoupleConnectApiClient,
    private readonly sqlite: SqliteClient,
  ) {}

  createInvitation(targetEmail?: string) {
    return this.api.createInvitation(targetEmail);
  }

  listPendingInvitations() {
    return this.api.listPendingInvitations();
  }

  acceptInvitation(inviteCode: string) {
    return this.api.acceptInvitation(inviteCode);
  }

  rejectInvitation(invitationId: string) {
    return this.api.rejectInvitation(invitationId);
  }

  async getMyCouple(): Promise<CouplePair | null> {
    try {
      return await this.api.getMyCouple();
    } catch (error) {
      if (error instanceof AppError && error.code === 'NOT_FOUND') {
        return null;
      }
      throw error;
    }
  }

  updateAnniversary(relationshipStartedAt: string): Promise<CouplePair> {
    return this.api.updateRelationshipAnniversary(relationshipStartedAt);
  }

  async disconnect(): Promise<void> {
    await this.api.disconnectCouple();
    await this.sqlite.clearAllData();
  }
}

export class PrivacyRepositoryImpl implements PrivacyRepository {
  constructor(
    private readonly api: CoupleConnectApiClient,
    private readonly tokenStorage: SecureTokenStorage,
    private readonly sqlite: SqliteClient,
    private readonly locationTracker: AdaptiveLocationTracker,
    private readonly screenTimeNative: ScreenTimeNativeAdapter,
    private readonly notificationPerm: NotificationPermissionAdapter,
  ) {}

  getSettings(): Promise<PrivacySettings> {
    return this.api.getPrivacySettings();
  }

  updateSettings(input: UpdatePrivacyInput): Promise<PrivacySettings> {
    return this.api.updatePrivacySettings(input);
  }

  async deleteAccount(currentPassword: string): Promise<void> {
    await this.api.deleteAccount(currentPassword);
    await this.notificationPerm.clearBackgroundSync().catch(() => {});
    await this.notificationPerm.clearFcmAuthContext().catch(() => {});
    await this.tokenStorage.clearTokens();
    await this.sqlite.clearAllData();
  }

  async inspectDeviceOsPermissions(): Promise<LocalOsPermissionsSnapshot> {
    const [usageAccessGranted, batteryOptimizationExempt, locPerms, notificationsStatus] = await Promise.all([
      this.screenTimeNative.hasUsageAccess().catch(() => false),
      this.screenTimeNative.isBatteryOptimizationExempt().catch(() => false),
      this.locationTracker
        .getPermissionStatus()
        .catch(() => ({ foregroundGranted: false, backgroundGranted: false })),
      this.notificationPerm.getStatus(),
    ]);

    return {
      usageAccessGranted,
      batteryOptimizationExempt,
      locationForegroundStatus: locPerms.foregroundGranted ? 'GRANTED' : 'DENIED',
      locationBackgroundStatus: locPerms.backgroundGranted ? 'GRANTED' : 'DENIED',
      notificationsStatus,
    };
  }

  openUsageAccessSettings() {
    return this.screenTimeNative.openUsageAccessSettings();
  }

  openBatteryOptimizationSettings() {
    return this.screenTimeNative.openBatteryOptimizationSettings();
  }

  requestNotificationPermission() {
    return this.notificationPerm.requestPermission();
  }

  requestLocationPermission() {
    return this.locationTracker.requestForegroundPermission();
  }

  requestBackgroundLocationPermission() {
    return this.locationTracker.requestBackgroundPermission();
  }

  async hasPromptedLocationOnboarding(): Promise<boolean> {
    const val = await this.sqlite.getMeta(META_LOCATION_ONBOARDING_PROMPTED);
    return val === '1';
  }

  async markLocationOnboardingPrompted(): Promise<void> {
    await this.sqlite.setMeta(META_LOCATION_ONBOARDING_PROMPTED, '1');
  }

  async getUiFontScalePercent(): Promise<number | null> {
    const raw = await this.sqlite.getMeta(META_UI_FONT_SCALE_PERCENT);
    if (!raw) return null;
    const parsed = Number.parseInt(raw, 10);
    return Number.isFinite(parsed) ? parsed : null;
  }

  async setUiFontScalePercent(percent: number): Promise<void> {
    await this.sqlite.setMeta(META_UI_FONT_SCALE_PERCENT, String(Math.round(percent)));
  }
}

export class LocationRepositoryImpl implements LocationRepository {
  constructor(
    private readonly api: CoupleConnectApiClient,
    private readonly sqlite: SqliteClient,
    private readonly locationTracker: AdaptiveLocationTracker,
    private readonly tokenStorage?: SecureTokenStorage,
    private readonly realtimeClient?: RealtimeLocationClient,
    private readonly onBackgroundWake?: (deviceId: string) => Promise<void>,
    private readonly deviceInfo?: DeviceInfoAdapter,
    private readonly refreshAccessToken?: () => Promise<string | null>,
  ) {}

  private async readBatterySnapshot(): Promise<{
    batteryPercent: number | null;
    batteryCharging: boolean | null;
  }> {
    if (!this.deviceInfo) {
      return { batteryPercent: null, batteryCharging: null };
    }
    return this.deviceInfo
      .getBatteryStatus()
      .catch(() => ({ batteryPercent: null, batteryCharging: null }));
  }

  private toQueuedLocationRow(
    deviceId: string,
    sample: CapturedLocationSample,
    battery: { batteryPercent: number | null; batteryCharging: boolean | null },
  ) {
    return {
      client_record_id: createUuidV4Fallback(),
      device_id: deviceId,
      latitude: sample.latitude,
      longitude: sample.longitude,
      accuracy_meters: sample.accuracyMeters,
      altitude_meters: sample.altitudeMeters,
      speed_mps: sample.speedMps,
      battery_percent: battery.batteryPercent,
      battery_charging:
        battery.batteryCharging == null ? null : battery.batteryCharging ? 1 : 0,
      source: sample.source,
      recorded_at: sample.recordedAtIso,
    };
  }

  private async enqueueLocationSample(
    deviceId: string,
    sample: CapturedLocationSample,
    battery: { batteryPercent: number | null; batteryCharging: boolean | null },
  ): Promise<void> {
    await this.sqlite.enqueueLocation(
      this.toQueuedLocationRow(deviceId, sample, battery),
    );
  }

  getLatestLocations() {
    return this.api.getLatestLocations();
  }

  getHistory(target: 'SELF' | 'PARTNER', date: string) {
    return this.api.getLocationHistory(target, date);
  }

  async captureAndSyncCurrentLocation(deviceId: string): Promise<BatchSyncAck> {
    const [sample, battery] = await Promise.all([
      this.locationTracker.captureCurrentLocation(),
      this.readBatterySnapshot(),
    ]);
    await this.enqueueLocationSample(deviceId, sample, battery);
    return this.flushPendingQueue();
  }

  async startForegroundWatch(
    deviceId: string,
    onLocalPoint: (point: LocationPoint) => void,
    onSynced?: () => void,
  ): Promise<() => void> {
    let lastSyncedAtMs = 0;
    let lastSyncedLat: number | null = null;
    let lastSyncedLon: number | null = null;
    let syncing = false;

    return this.locationTracker.watchForegroundLocation((sample) => {
      onLocalPoint({
        latitude: sample.latitude,
        longitude: sample.longitude,
        accuracyMeters: sample.accuracyMeters,
        speedMps: sample.speedMps,
        source: sample.source,
        recordedAt: sample.recordedAtIso,
      });

      const now = Date.now();
      const movedMeters =
        lastSyncedLat !== null && lastSyncedLon !== null
          ? calculateDistanceMeters(lastSyncedLat, lastSyncedLon, sample.latitude, sample.longitude)
          : Infinity;

      const shouldSync = now - lastSyncedAtMs >= 3_000 || movedMeters >= 5;
      if (!shouldSync || syncing) {
        return;
      }

      syncing = true;
      lastSyncedAtMs = now;
      lastSyncedLat = sample.latitude;
      lastSyncedLon = sample.longitude;

      this.readBatterySnapshot()
        .then((battery) => this.enqueueLocationSample(deviceId, sample, battery))
        .then(() => this.flushPendingQueue())
        .then(() => {
          onSynced?.();
        })
        .catch(() => {
          // Offline or throttled: sample remains queued in SQLite
        })
        .finally(() => {
          syncing = false;
        });
    });
  }

  async connectPartnerRealtime(
    onPartnerLocation: (point: LocationPoint) => void,
    onStatusChange?: (connected: boolean) => void,
    onPartnerNotification?: (item: NotificationItem) => void,
    onPartnerBattery?: (battery: PartnerBatteryStatus) => void,
    onCaroUpdate?: (game: CaroGameState) => void,
    onWheelUpdate?: (wheel: DecisionWheelState) => void,
    onSyncTelemetryRequest?: (reason: string) => void,
  ): Promise<() => void> {
    if (!this.tokenStorage || !this.realtimeClient) {
      return () => {};
    }
    const tokenStorage = this.tokenStorage;
    const token = await tokenStorage.getAccessToken();
    if (!token) {
      onStatusChange?.(false);
      return () => {};
    }
    return this.realtimeClient.connect(() => tokenStorage.getAccessToken(), {
      onPartnerLocation,
      onPartnerNotification,
      onPartnerBattery,
      onCaroUpdate,
      onWheelUpdate,
      onSyncTelemetryRequest,
      onConnectionChange: onStatusChange,
      onAuthRefreshNeeded: this.refreshAccessToken,
    });
  }

  async syncDeviceTelemetry(input?: {
    batteryPercent: number | null;
    batteryCharging: boolean | null;
  }): Promise<PartnerBatteryStatus | null> {
    if (!this.deviceInfo) {
      return null;
    }
    const [descriptor, battery] = await Promise.all([
      this.deviceInfo.getDeviceDescriptor().catch(() => null),
      input ? Promise.resolve(input) : this.readBatterySnapshot(),
    ]);
    if (!descriptor) {
      return null;
    }
    return this.api.updateDeviceTelemetry({
      installationId: descriptor.installationId,
      batteryPercent: battery.batteryPercent,
      batteryCharging: battery.batteryCharging,
    });
  }

  async syncBackgroundTracking(deviceId: string, enabled: boolean): Promise<boolean> {
    if (!enabled) {
      setBackgroundLocationListener(null);
      await this.locationTracker.stopBackgroundTracking().catch(() => {});
      return false;
    }

    const perms = await this.locationTracker.getPermissionStatus().catch(() => ({
      foregroundGranted: false,
      backgroundGranted: false,
    }));
    if (!perms.foregroundGranted || !perms.backgroundGranted) {
      return false;
    }

    setBackgroundLocationListener(async (samples) => {
      if (samples.length === 0) return;
      const battery = await this.readBatterySnapshot();
      if (samples.length === 1 && samples[0]) {
        await this.enqueueLocationSample(deviceId, samples[0], battery);
      } else {
        await this.sqlite.enqueueLocationsBatch(
          samples.map((sample) => this.toQueuedLocationRow(deviceId, sample, battery)),
        );
      }
      await this.flushPendingQueue().catch(() => {});
      await this.onBackgroundWake?.(deviceId).catch(() => {});
    });

    const alreadyRunning = await this.locationTracker.isBackgroundTrackingRunning().catch(() => false);
    if (!alreadyRunning) {
      await this.locationTracker.startBackgroundTracking('BACKGROUND_MOVING');
    }
    return true;
  }

  async syncGeofencesToOs(
    geofences: Geofence[],
    onGeofenceWake?: () => Promise<void>,
  ): Promise<void> {
    const active = geofences.filter((g) => g.active);
    const perms = await this.locationTracker.getPermissionStatus().catch(() => ({
      foregroundGranted: false,
      backgroundGranted: false,
    }));
    if (!perms.foregroundGranted || !perms.backgroundGranted || active.length === 0) {
      setGeofenceWakeListener(null);
      await this.locationTracker.registerGeofences([]).catch(() => {});
      return;
    }
    setGeofenceWakeListener(onGeofenceWake ?? null);
    await this.locationTracker
      .registerGeofences(
        active.slice(0, 50).map((f) => ({
          identifier: f.id,
          latitude: f.latitude,
          longitude: f.longitude,
          radius: Math.max(100, f.radiusMeters),
          notifyOnEnter: f.notifyOnEnter,
          notifyOnExit: f.notifyOnExit,
        })),
      )
      .catch(() => {});
  }

  async flushPendingQueue(): Promise<BatchSyncAck> {
    const pending = await this.sqlite.getPendingLocations(200);
    if (pending.length === 0) {
      return { acceptedCount: 0, deduplicatedCount: 0, serverSyncAt: new Date().toISOString() };
    }
    const payload: LocationSamplePayload[] = pending.map((row) => ({
      clientRecordId: row.client_record_id,
      deviceId: row.device_id,
      latitude: row.latitude,
      longitude: row.longitude,
      accuracyMeters: row.accuracy_meters,
      altitudeMeters: row.altitude_meters,
      speedMps: row.speed_mps,
      batteryPercent: row.battery_percent,
      batteryCharging:
        row.battery_charging == null ? null : row.battery_charging === 1,
      source: row.source as LocationSamplePayload['source'],
      recordedAt: row.recorded_at,
    }));
    const ack = await this.api.uploadLocationBatch(payload);
    await this.sqlite.markLocationsSynced(pending.map((row) => row.client_record_id));
    return ack;
  }

  async getPendingQueueCount(): Promise<number> {
    const rows = await this.sqlite.getPendingLocations(200);
    return rows.length;
  }

  listGeofences() {
    return this.api.listGeofences();
  }

  createGeofence(input: CreateGeofenceInput) {
    return this.api.createGeofence(input);
  }

  deleteGeofence(geofenceId: string) {
    return this.api.deleteGeofence(geofenceId);
  }
}

export class ScreenTimeRepositoryImpl implements ScreenTimeRepository {
  constructor(
    private readonly api: CoupleConnectApiClient,
    private readonly sqlite: SqliteClient,
    private readonly screenTimeNative: ScreenTimeNativeAdapter,
  ) {}

  async collectAndSyncDeviceUsage(
    deviceId: string,
    schedule?: SleepSchedule | null,
  ): Promise<BatchSyncAck> {
    const hasAccess = await this.screenTimeNative.hasUsageAccess();
    if (!hasAccess) {
      throw new AppError(
        'PERMISSION_REVOKED',
        'Thiết bị chưa cấp quyền Usage Access hoặc không chạy trên Expo Development Build Android.',
      );
    }

    const tz = schedule?.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Ho_Chi_Minh';
    const reports = await this.screenTimeNative.collectLastDays(
      7,
      tz,
      schedule?.expectedBedtime ?? null,
      schedule?.expectedWakeTime ?? null,
    );

    for (const day of reports) {
      const payload: ScreenTimeDaySyncPayload = {
        deviceId,
        localDate: day.localDate,
        timezone: day.timezone,
        totalForegroundMs: day.totalForegroundMs,
        appLaunchCount: day.appLaunchCount,
        telemetryStatus: day.telemetryStatus as TelemetryStatus,
        collectedAt: new Date(day.collectedAtMs).toISOString(),
        lastRecordedActivityAt: day.lastRecordedActivityAtMs
          ? new Date(day.lastRecordedActivityAtMs).toISOString()
          : null,
        lastRecordedAppLabel: day.lastRecordedAppLabel
          ? formatAppDisplayName(day.lastRecordedAppLabel)
          : null,
        postBedtimeUsageMs: day.postBedtimeUsageMs,
        apps: day.apps.map((app) => ({
          packageName: app.packageName,
          appLabel: formatAppDisplayName(app.appLabel, app.packageName),
          appCategory: app.appCategory,
          foregroundMs: app.foregroundMs,
          nighttimeMs: app.nighttimeMs,
          lastUsedAt: app.lastUsedAtMs ? new Date(app.lastUsedAtMs).toISOString() : null,
        })),
      };

      await this.sqlite.upsertScreenTimeCache({
        local_date: day.localDate,
        payload_json: JSON.stringify(payload),
        sync_status: 'PENDING',
        collected_at: payload.collectedAt,
      });
    }

    const pendingRows = await this.sqlite.getPendingScreenTimeDays();
    if (pendingRows.length === 0) {
      return { acceptedCount: 0, deduplicatedCount: 0, serverSyncAt: new Date().toISOString() };
    }

    const daysPayload = pendingRows.slice(-14).map((row) => JSON.parse(row.payload_json) as ScreenTimeDaySyncPayload);
    const ack = await this.api.syncScreenTime(daysPayload);
    await this.sqlite.markScreenTimeSynced(pendingRows.slice(-14).map((row) => row.local_date));
    return ack;
  }

  getDailyScreenTime(date: string) {
    return this.api.getDailyScreenTime(date);
  }

  getPeriodScreenTime(range: 'WEEKLY' | 'MONTHLY', endDate?: string) {
    return this.api.getPeriodScreenTime(range, endDate);
  }

  getApplications(target: 'SELF' | 'PARTNER', date: string) {
    return this.api.getApplications(target, date);
  }
}

export class ActivityRepositoryImpl implements ActivityRepository {
  constructor(private readonly api: CoupleConnectApiClient) {}

  getSleepSchedule() {
    return this.api.getSleepSchedule();
  }

  upsertSleepSchedule(schedule: SleepSchedule) {
    return this.api.upsertSleepSchedule(schedule);
  }

  getDailyActivity(date: string) {
    return this.api.getDailyActivity(date);
  }

  getNighttimeReport(endDate: string, days: number) {
    return this.api.getNighttimeReport(endDate, days);
  }
}

export class DashboardRepositoryImpl implements DashboardRepository {
  constructor(private readonly api: CoupleConnectApiClient) {}

  getDashboard() {
    return this.api.getDashboard();
  }

  requestPartnerSync() {
    return this.api.requestPartnerSync();
  }
}

export class NotificationRepositoryImpl implements NotificationRepository {
  constructor(
    private readonly api: CoupleConnectApiClient,
    private readonly notificationPerm?: NotificationPermissionAdapter,
    private readonly tokenStorage?: SecureTokenStorage,
    private readonly deviceInfo?: DeviceInfoAdapter,
  ) {}

  listNotifications(page = 0, size = 20) {
    return this.api.listNotifications(page, size);
  }

  markAsRead(notificationId: string) {
    return this.api.markNotificationRead(notificationId);
  }

  getPreferences() {
    return this.api.getNotificationPreferences();
  }

  updatePreferences(prefs: Parameters<CoupleConnectApiClient['updateNotificationPreferences']>[0]) {
    return this.api.updateNotificationPreferences(prefs);
  }

  sendBedtimeNudge(message?: string) {
    return this.api.sendBedtimeNudge(message);
  }

  sendWakeUpCall(message?: string) {
    return this.api.sendWakeUpCall(message);
  }

  sendLovePing(message: string) {
    return this.api.sendLovePing(message);
  }

  async presentLocalAlert(title: string, body: string) {
    await this.notificationPerm?.presentLocalNotification(title, body);
  }

  async triggerGentleLovePing(title: string, body: string, notificationId?: string) {
    await this.notificationPerm?.triggerGentleLovePing(title, body, notificationId);
  }

  async showGeofenceAlert(title: string, body: string, notificationId?: string) {
    await this.notificationPerm?.showGeofenceNotification(title, body, notificationId);
  }

  async triggerBedtimeAlarm(
    title: string,
    body: string,
    kind: PartnerAlarmKind = 'BEDTIME',
    notificationId?: string,
    soundKey?: string,
  ) {
    await this.notificationPerm?.triggerBedtimeAlarm(
      title,
      body,
      kind,
      undefined,
      notificationId,
      soundKey,
    );
  }

  async stopBedtimeAlarm() {
    await this.notificationPerm?.stopBedtimeAlarm();
  }

  async startBackgroundAlertListener() {
    if (!this.notificationPerm || !this.tokenStorage) {
      return false;
    }
    await this.syncTokensFromNativeToJs().catch(() => false);
    const accessToken = await this.tokenStorage.getAccessToken();
    const refreshToken = await this.tokenStorage.getRefreshToken();
    if (!accessToken || !refreshToken) {
      return false;
    }
    const env = getAppEnvironment();
    await this.notificationPerm
      .syncNativeAuth(env.apiBaseUrl, env.wsBaseUrl, accessToken, refreshToken)
      .catch(() => {});
    return this.notificationPerm.startBackgroundAlertListener(
      env.apiBaseUrl,
      env.wsBaseUrl,
      accessToken,
      refreshToken,
    );
  }

  async stopBackgroundAlertListener() {
    await this.notificationPerm?.stopBackgroundAlertListener();
  }

  async clearBackgroundSync() {
    await this.notificationPerm?.clearBackgroundSync();
  }

  async syncTokensFromNativeToJs(): Promise<boolean> {
    if (!this.notificationPerm || !this.tokenStorage) {
      return false;
    }
    const nativeTokens = await this.notificationPerm.getNativeTokens().catch(() => null);
    if (!nativeTokens?.accessToken || !nativeTokens?.refreshToken) {
      return false;
    }
    const currentRefresh = await this.tokenStorage.getRefreshToken().catch(() => null);
    if (nativeTokens.refreshToken !== currentRefresh) {
      await this.tokenStorage.saveTokens({
        accessToken: nativeTokens.accessToken,
        refreshToken: nativeTokens.refreshToken,
      });
      return true;
    }
    return false;
  }

  async syncNativeBackgroundMetadata(input: {
    deviceId?: string | null;
    expectedBedtime?: string | null;
    expectedWakeTime?: string | null;
    timezone?: string | null;
    locationSharingEnabled?: boolean | null;
    screenTimeSharingEnabled?: boolean | null;
  }): Promise<void> {
    if (!this.notificationPerm) {
      return;
    }
    const descriptor = this.deviceInfo
      ? await this.deviceInfo.getDeviceDescriptor().catch(() => null)
      : null;
    const env = getAppEnvironment();
    await this.notificationPerm.syncBackgroundMetadata({
      apiBaseUrl: env.apiBaseUrl,
      wsBaseUrl: env.wsBaseUrl,
      deviceId: input.deviceId ?? null,
      installationId: descriptor?.installationId ?? null,
      expectedBedtime: input.expectedBedtime ?? null,
      expectedWakeTime: input.expectedWakeTime ?? null,
      timezone: input.timezone ?? descriptor?.timezone ?? null,
      locationSharingEnabled: input.locationSharingEnabled ?? null,
      screenTimeSharingEnabled: input.screenTimeSharingEnabled ?? null,
    });
  }

  async syncPushToken() {
    if (!this.notificationPerm || !this.deviceInfo) {
      return;
    }
    const [descriptor, accessToken, fcmToken] = await Promise.all([
      this.deviceInfo.getDeviceDescriptor().catch(() => null),
      this.tokenStorage?.getAccessToken().catch(() => null) ?? Promise.resolve(null),
      this.notificationPerm.getFcmToken().catch(() => null),
    ]);
    if (!descriptor || !accessToken) {
      return;
    }
    const env = getAppEnvironment();
    await this.notificationPerm.syncFcmAuthContext(
      env.apiBaseUrl,
      accessToken,
      descriptor.installationId,
    );
    if (fcmToken) {
      try {
        await this.api.updateDeviceFcmToken({
          installationId: descriptor.installationId,
          fcmToken,
        });
      } catch {
        await this.api
          .registerDevice({
            installationId: descriptor.installationId,
            deviceName: descriptor.deviceName,
            manufacturer: descriptor.manufacturer,
            model: descriptor.model,
            androidSdk: descriptor.androidSdk,
            appVersion: descriptor.appVersion,
            fcmToken,
          })
          .catch(() => {});
      }
    }
  }

  async clearPushToken() {
    await this.notificationPerm?.clearFcmAuthContext().catch(() => {});
  }

  subscribeFcmNotifications(onNotification: (item: NotificationItem) => void) {
    if (!this.notificationPerm) {
      return () => {};
    }
    return this.notificationPerm.subscribeFcmNotifications(onNotification);
  }
}

export class AppUpdateRepositoryImpl implements AppUpdateRepository {
  constructor(
    private readonly api: CoupleConnectApiClient,
    private readonly apkUpdater: ApkUpdateNativeAdapter,
  ) {}

  getInstalledVersion() {
    return this.apkUpdater.getInstalledVersion();
  }

  fetchLatestRelease() {
    return this.api.getLatestAppVersion();
  }

  startDownload(apkUrl: string) {
    return this.apkUpdater.startDownload(apkUrl);
  }

  getDownloadProgress() {
    return this.apkUpdater.getDownloadProgress();
  }

  installDownloadedApk() {
    return this.apkUpdater.installDownloadedApk();
  }
}

export class GameRepositoryImpl implements GameRepository {
  constructor(private readonly api: CoupleConnectApiClient) {}

  getCaroGame() {
    return this.api.getCaroGame();
  }

  makeCaroMove(row: number, col: number) {
    return this.api.makeCaroMove(row, col);
  }

  resetCaroGame() {
    return this.api.resetCaroGame();
  }

  getDecisionWheel() {
    return this.api.getDecisionWheel();
  }

  updateDecisionWheel(input: { title?: string; options: string[] }) {
    return this.api.updateDecisionWheel(input);
  }

  spinDecisionWheel() {
    return this.api.spinDecisionWheel();
  }
}
