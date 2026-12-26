import { EventSubscription, requireOptionalNativeModule } from 'expo-modules-core';

export type AlarmSoundKey =
  | 'di_ngu'
  | 'thuc_day'
  | 'ping_cho_can_cai'
  | 'ping_cuc_dang'
  | 'ping_cuc_kit_thui'
  | 'ping_dang_lam_gi'
  | 'ping_e_thuong_a'
  | 'ping_moaz_ly'
  | 'ping_moaz_huy'
  | 'ping_hun_cai_nho'
  | 'ping_nho_cuc_kit'
  | 'ping_nho_hon_thuong'
  | 'ping_do_iu_oi'
  | 'ping_e_ngu_ngon'
  | 'ping_love_kit_thui'
  | 'ping_love_cuc_dang'
  | 'ping_sao_sang'
  | 'ping_tung_tin'
  | 'ping_xuan_den';

export type GameSoundEffect =
  | 'caro_aim'
  | 'caro_place'
  | 'caro_win'
  | 'caro_lose'
  | 'caro_reset'
  | 'wheel_tick'
  | 'wheel_win';

export type NativeTelemetryStatus =
  | 'AVAILABLE'
  | 'NO_RECORDED_USAGE'
  | 'PERMISSION_REVOKED'
  | 'OFFLINE_UNKNOWN';

export interface NativeAppUsageItem {
  packageName: string;
  appLabel: string;
  appCategory: string;
  foregroundMs: number;
  nighttimeMs: number;
  lastUsedAtMs: number | null;
}

export interface NativeDailyUsageReport {
  localDate: string;
  timezone: string;
  totalForegroundMs: number;
  postBedtimeUsageMs: number;
  appLaunchCount: number;
  telemetryStatus: NativeTelemetryStatus;
  collectedAtMs: number;
  lastRecordedActivityAtMs: number | null;
  lastRecordedAppLabel: string | null;
  apps: NativeAppUsageItem[];
}

export interface NativeInstalledAppVersion {
  versionName: string;
  versionCode: number;
}

export interface NativeApkDownloadProgress {
  status: 'IDLE' | 'DOWNLOADING' | 'READY' | 'FAILED';
  progressPercent: number;
  downloadedBytes: number;
  totalBytes: number;
  errorMessage: string | null;
}

export interface NativeFcmNotificationPayload {
  id: string;
  type: string;
  title: string;
  body: string;
  createdAt: string;
}

export interface NativeBatteryStatus {
  batteryPercent: number | null;
  batteryCharging: boolean | null;
}

export interface NativeAlertServiceTokens {
  accessToken: string | null;
  refreshToken: string | null;
}

export interface NativeTokenRefreshResult {
  status: 'SUCCESS' | 'AUTH_REJECTED' | 'TRANSIENT_ERROR';
  accessToken: string | null;
  refreshToken: string | null;
}

export interface NativeSyncMetadataInput {
  apiBaseUrl?: string | null;
  wsBaseUrl?: string | null;
  deviceId?: string | null;
  installationId?: string | null;
  expectedBedtime?: string | null;
  expectedWakeTime?: string | null;
  timezone?: string | null;
  locationSharingEnabled?: boolean | null;
  screenTimeSharingEnabled?: boolean | null;
}

interface ScreenTimeNativeModuleInterface {
  hasUsageAccessPermission(): Promise<boolean>;
  openUsageAccessSettings(): Promise<void>;
  collectUsageSummary(
    startUtcMs: number,
    endUtcMs: number,
    timezoneId: string,
    expectedBedtime: string | null,
    expectedWakeTime: string | null,
  ): Promise<NativeDailyUsageReport[]>;
  getInstalledAppLabels(packageNames: string[]): Promise<Record<string, string>>;
  isIgnoringBatteryOptimizations(): Promise<boolean>;
  openBatteryOptimizationSettings(): Promise<void>;
  startBedtimeAlarm(durationMs: number, soundKey?: AlarmSoundKey): Promise<boolean>;
  postInsistentBedtimeNotification(
    title: string,
    body: string,
    autoCancelMs: number,
    soundKey?: AlarmSoundKey,
  ): Promise<boolean>;
  stopBedtimeAlarm(): Promise<void>;
  playGameSound(effect: GameSoundEffect): Promise<boolean>;
  startPartnerAlertService(
    apiBaseUrl: string,
    wsBaseUrl: string,
    accessToken: string,
    refreshToken: string,
  ): Promise<boolean>;
  stopPartnerAlertService(): Promise<void>;
  markNotificationSeen(notificationId: string): Promise<boolean>;
  getFcmToken(): Promise<string | null>;
  syncFcmAuthContext(apiBaseUrl: string, accessToken: string, installationId: string): Promise<void>;
  clearFcmAuthContext(): Promise<void>;
  getInstalledAppVersion(): Promise<NativeInstalledAppVersion>;
  canInstallUnknownApps(): Promise<boolean>;
  openUnknownAppSourcesSettings(): Promise<void>;
  startApkDownload(apkUrl: string): Promise<boolean>;
  getApkDownloadProgress(): Promise<NativeApkDownloadProgress>;
  installDownloadedApk(): Promise<'STARTED' | 'PERMISSION_REQUIRED' | 'FAILED'>;
  getBatteryStatus(): Promise<NativeBatteryStatus>;
  getAlertServiceTokens(): Promise<NativeAlertServiceTokens>;
  syncNativeAuthTokens(
    apiBaseUrl: string,
    wsBaseUrl: string,
    accessToken: string,
    refreshToken: string,
  ): Promise<void>;
  updateNativeSyncMetadata(metadata: NativeSyncMetadataInput): Promise<void>;
  refreshNativeAuthTokens(
    failedAccessToken: string | null,
    fallbackRefreshToken: string | null,
    apiBaseUrl: string,
  ): Promise<NativeTokenRefreshResult>;
  scheduleBackgroundSync(): Promise<boolean>;
  triggerBackgroundSyncNow(reason?: string | null): Promise<boolean>;
  clearNativeBackgroundContext(): Promise<void>;
  addListener?: (
    eventName: 'onFcmPartnerNotification',
    listener: (payload: NativeFcmNotificationPayload) => void,
  ) => EventSubscription;
}

const nativeModule =
  requireOptionalNativeModule<ScreenTimeNativeModuleInterface>('ScreenTimeModule');

function ensureModule(): ScreenTimeNativeModuleInterface {
  if (!nativeModule) {
    throw new Error(
      'ScreenTimeModule native module is unavailable. Use an Android Expo Development Build (Expo Go is unsupported).',
    );
  }
  return nativeModule;
}

export function isScreenTimeNativeAvailable(): boolean {
  return nativeModule !== null;
}

export async function hasUsageAccessPermission(): Promise<boolean> {
  return ensureModule().hasUsageAccessPermission();
}

export async function openUsageAccessSettings(): Promise<void> {
  return ensureModule().openUsageAccessSettings();
}

export async function collectUsageSummary(
  startUtcMs: number,
  endUtcMs: number,
  timezoneId: string,
  expectedBedtime: string | null,
  expectedWakeTime: string | null,
): Promise<NativeDailyUsageReport[]> {
  return ensureModule().collectUsageSummary(
    startUtcMs,
    endUtcMs,
    timezoneId,
    expectedBedtime,
    expectedWakeTime,
  );
}

export async function getInstalledAppLabels(
  packageNames: string[],
): Promise<Record<string, string>> {
  return ensureModule().getInstalledAppLabels(packageNames);
}

export async function isIgnoringBatteryOptimizations(): Promise<boolean> {
  return ensureModule().isIgnoringBatteryOptimizations();
}

export async function openBatteryOptimizationSettings(): Promise<void> {
  return ensureModule().openBatteryOptimizationSettings();
}

export async function startBedtimeAlarm(
  durationMs = 30_000,
  soundKey: AlarmSoundKey = 'di_ngu',
): Promise<boolean> {
  if (!nativeModule) return false;
  return nativeModule.startBedtimeAlarm(durationMs, soundKey);
}

export async function postInsistentBedtimeNotification(
  title: string,
  body: string,
  autoCancelMs = 30_000,
  soundKey: AlarmSoundKey = 'di_ngu',
): Promise<boolean> {
  if (!nativeModule) return false;
  return nativeModule.postInsistentBedtimeNotification(title, body, autoCancelMs, soundKey);
}

export async function stopBedtimeAlarm(): Promise<void> {
  if (!nativeModule) return;
  await nativeModule.stopBedtimeAlarm();
}

export async function startPartnerAlertService(
  apiBaseUrl: string,
  wsBaseUrl: string,
  accessToken: string,
  refreshToken: string,
): Promise<boolean> {
  if (!nativeModule) return false;
  return nativeModule.startPartnerAlertService(
    apiBaseUrl,
    wsBaseUrl,
    accessToken,
    refreshToken,
  );
}

export async function stopPartnerAlertService(): Promise<void> {
  if (!nativeModule) return;
  await nativeModule.stopPartnerAlertService();
}

export async function markNotificationSeen(notificationId: string): Promise<boolean> {
  if (!nativeModule) return true;
  return nativeModule.markNotificationSeen(notificationId);
}

export async function getNativeFcmToken(): Promise<string | null> {
  if (!nativeModule || typeof nativeModule.getFcmToken !== 'function') return null;
  try {
    return await nativeModule.getFcmToken();
  } catch {
    return null;
  }
}

export async function syncNativeFcmAuthContext(
  apiBaseUrl: string,
  accessToken: string,
  installationId: string,
): Promise<void> {
  if (!nativeModule || typeof nativeModule.syncFcmAuthContext !== 'function') return;
  await nativeModule.syncFcmAuthContext(apiBaseUrl, accessToken, installationId);
}

export async function clearNativeFcmAuthContext(): Promise<void> {
  if (!nativeModule || typeof nativeModule.clearFcmAuthContext !== 'function') return;
  await nativeModule.clearFcmAuthContext();
}

export function subscribeFcmPartnerNotifications(
  listener: (payload: NativeFcmNotificationPayload) => void,
): () => void {
  if (!nativeModule || typeof nativeModule.addListener !== 'function') {
    return () => {};
  }
  const sub = nativeModule.addListener('onFcmPartnerNotification', listener);
  return () => {
    sub?.remove?.();
  };
}

export async function getInstalledAppVersion(): Promise<NativeInstalledAppVersion> {
  if (!nativeModule || typeof nativeModule.getInstalledAppVersion !== 'function') {
    return { versionName: '0.3.2', versionCode: 5 };
  }
  return nativeModule.getInstalledAppVersion();
}

export async function canInstallUnknownApps(): Promise<boolean> {
  if (!nativeModule || typeof nativeModule.canInstallUnknownApps !== 'function') return false;
  return nativeModule.canInstallUnknownApps();
}

export async function openUnknownAppSourcesSettings(): Promise<void> {
  if (!nativeModule || typeof nativeModule.openUnknownAppSourcesSettings !== 'function') return;
  await nativeModule.openUnknownAppSourcesSettings();
}

export async function startApkDownload(apkUrl: string): Promise<boolean> {
  if (!nativeModule || typeof nativeModule.startApkDownload !== 'function') return false;
  return nativeModule.startApkDownload(apkUrl);
}

export async function getApkDownloadProgress(): Promise<NativeApkDownloadProgress> {
  if (!nativeModule || typeof nativeModule.getApkDownloadProgress !== 'function') {
    return {
      status: 'FAILED',
      progressPercent: 0,
      downloadedBytes: 0,
      totalBytes: 0,
      errorMessage: 'Native updater unavailable',
    };
  }
  return nativeModule.getApkDownloadProgress();
}

export async function installDownloadedApk(): Promise<'STARTED' | 'PERMISSION_REQUIRED' | 'FAILED'> {
  if (!nativeModule || typeof nativeModule.installDownloadedApk !== 'function') return 'FAILED';
  return nativeModule.installDownloadedApk();
}

export async function getBatteryStatus(): Promise<NativeBatteryStatus> {
  if (!nativeModule || typeof nativeModule.getBatteryStatus !== 'function') {
    return { batteryPercent: null, batteryCharging: null };
  }
  try {
    return await nativeModule.getBatteryStatus();
  } catch {
    return { batteryPercent: null, batteryCharging: null };
  }
}

export async function getAlertServiceTokens(): Promise<NativeAlertServiceTokens> {
  if (!nativeModule || typeof nativeModule.getAlertServiceTokens !== 'function') {
    return { accessToken: null, refreshToken: null };
  }
  try {
    return await nativeModule.getAlertServiceTokens();
  } catch {
    return { accessToken: null, refreshToken: null };
  }
}

export async function playGameSound(effect: GameSoundEffect): Promise<boolean> {
  if (!nativeModule || typeof nativeModule.playGameSound !== 'function') {
    return false;
  }
  try {
    return await nativeModule.playGameSound(effect);
  } catch {
    return false;
  }
}

export async function syncNativeAuthTokens(
  apiBaseUrl: string,
  wsBaseUrl: string,
  accessToken: string,
  refreshToken: string,
): Promise<void> {
  if (!nativeModule || typeof nativeModule.syncNativeAuthTokens !== 'function') {
    return;
  }
  try {
    await nativeModule.syncNativeAuthTokens(apiBaseUrl, wsBaseUrl, accessToken, refreshToken);
  } catch {
    // Non-fatal on older binaries
  }
}

export async function updateNativeSyncMetadata(input: NativeSyncMetadataInput): Promise<void> {
  if (!nativeModule || typeof nativeModule.updateNativeSyncMetadata !== 'function') {
    return;
  }
  try {
    await nativeModule.updateNativeSyncMetadata({
      apiBaseUrl: input.apiBaseUrl ?? null,
      wsBaseUrl: input.wsBaseUrl ?? null,
      deviceId: input.deviceId ?? null,
      installationId: input.installationId ?? null,
      expectedBedtime: input.expectedBedtime ?? null,
      expectedWakeTime: input.expectedWakeTime ?? null,
      timezone: input.timezone ?? null,
      locationSharingEnabled: input.locationSharingEnabled ?? null,
      screenTimeSharingEnabled: input.screenTimeSharingEnabled ?? null,
    });
  } catch {
    // Non-fatal on older binaries
  }
}

export async function refreshNativeAuthTokens(
  failedAccessToken: string | null,
  fallbackRefreshToken: string | null,
  apiBaseUrl: string,
): Promise<NativeTokenRefreshResult | null> {
  if (!nativeModule || typeof nativeModule.refreshNativeAuthTokens !== 'function') {
    return null;
  }
  try {
    return await nativeModule.refreshNativeAuthTokens(
      failedAccessToken,
      fallbackRefreshToken,
      apiBaseUrl,
    );
  } catch {
    return null;
  }
}

export async function scheduleBackgroundSync(): Promise<boolean> {
  if (!nativeModule || typeof nativeModule.scheduleBackgroundSync !== 'function') {
    return false;
  }
  try {
    return await nativeModule.scheduleBackgroundSync();
  } catch {
    return false;
  }
}

export async function triggerBackgroundSyncNow(reason?: string): Promise<boolean> {
  if (!nativeModule || typeof nativeModule.triggerBackgroundSyncNow !== 'function') {
    return false;
  }
  try {
    return await nativeModule.triggerBackgroundSyncNow(reason ?? null);
  } catch {
    return false;
  }
}

export async function clearNativeBackgroundContext(): Promise<void> {
  if (!nativeModule || typeof nativeModule.clearNativeBackgroundContext !== 'function') {
    return;
  }
  try {
    await nativeModule.clearNativeBackgroundContext();
  } catch {
    // Non-fatal on older binaries
  }
}
