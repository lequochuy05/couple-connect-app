import {
  NativeDailyUsageReport,
  collectUsageSummary,
  hasUsageAccessPermission,
  isIgnoringBatteryOptimizations,
  isScreenTimeNativeAvailable,
  openBatteryOptimizationSettings,
  openUsageAccessSettings,
} from '@modules/screen-time';

export class ScreenTimeNativeAdapter {
  isAvailable(): boolean {
    return isScreenTimeNativeAvailable();
  }

  async hasUsageAccess(): Promise<boolean> {
    if (!this.isAvailable()) {
      return false;
    }
    return hasUsageAccessPermission();
  }

  async openUsageAccessSettings(): Promise<void> {
    if (this.isAvailable()) {
      await openUsageAccessSettings();
    }
  }

  async isBatteryOptimizationExempt(): Promise<boolean> {
    if (!this.isAvailable()) {
      return false;
    }
    return isIgnoringBatteryOptimizations();
  }

  async openBatteryOptimizationSettings(): Promise<void> {
    if (this.isAvailable()) {
      await openBatteryOptimizationSettings();
    }
  }

  async collectLastDays(
    daysBack: number,
    timezoneId: string,
    expectedBedtime: string | null,
    expectedWakeTime: string | null,
  ): Promise<NativeDailyUsageReport[]> {
    if (!this.isAvailable()) {
      return [];
    }
    const endUtcMs = Date.now();
    const startUtcMs = endUtcMs - Math.max(1, daysBack) * 24 * 60 * 60 * 1000;
    return collectUsageSummary(startUtcMs, endUtcMs, timezoneId, expectedBedtime, expectedWakeTime);
  }
}
