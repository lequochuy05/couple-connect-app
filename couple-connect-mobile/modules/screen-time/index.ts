import { requireOptionalNativeModule } from 'expo-modules-core';

export type AlarmSoundKey = 'di_ngu' | 'thuc_day';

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
  startPartnerAlertService(
    apiBaseUrl: string,
    wsBaseUrl: string,
    accessToken: string,
    refreshToken: string,
  ): Promise<boolean>;
  stopPartnerAlertService(): Promise<void>;
  markNotificationSeen(notificationId: string): Promise<boolean>;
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
