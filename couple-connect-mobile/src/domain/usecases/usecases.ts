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
  AppUpdateCheckResult,
  CaroGameState,
  CouplePair,
  CreateGeofenceInput,
  DecisionWheelState,
  LocationPoint,
  NotificationItem,
  PartnerAlarmKind,
  PartnerBatteryStatus,
  SleepSchedule,
  UpdatePrivacyInput,
} from '@/domain/entities/models';
import { isUpdateAvailable } from '@/domain/value-objects/AppVersion';
import { parseLocalDateParts } from '@/domain/value-objects/CoupleAnniversary';
import { sanitizeInviteCode } from '@/domain/value-objects/NighttimeStats';
import { AppError } from '@/shared/errors/AppError';

export class AuthUseCases {
  constructor(private readonly authRepo: AuthRepository) {}

  restoreSession() {
    return this.authRepo.restoreSession();
  }

  register(input: { email: string; password: string; displayName: string; timezone: string }) {
    return this.authRepo.register({
      email: input.email.trim().toLowerCase(),
      password: input.password,
      displayName: input.displayName.trim(),
      timezone: input.timezone.trim() || 'Asia/Ho_Chi_Minh',
    });
  }

  login(email: string, password: string) {
    return this.authRepo.login({
      email: email.trim().toLowerCase(),
      password,
    });
  }

  logout() {
    return this.authRepo.logout();
  }

  getProfile() {
    return this.authRepo.getProfile();
  }

  updateProfile(input: { displayName: string; timezone: string; avatarKey?: string | null }) {
    return this.authRepo.updateProfile({
      displayName: input.displayName.trim(),
      timezone: input.timezone.trim() || 'Asia/Ho_Chi_Minh',
      avatarKey: input.avatarKey ?? null,
    });
  }

  changePassword(currentPassword: string, newPassword: string) {
    if (newPassword.length < 8) {
      throw new AppError('VALIDATION_ERROR', 'Mật khẩu mới cần ít nhất 8 ký tự.');
    }
    return this.authRepo.changePassword({ currentPassword, newPassword });
  }

  registerCurrentDevice() {
    return this.authRepo.registerCurrentDevice();
  }
}

export class CoupleUseCases {
  constructor(private readonly coupleRepo: CoupleRepository) {}

  createInvitation(targetEmail?: string) {
    const cleaned = targetEmail?.trim().toLowerCase();
    return this.coupleRepo.createInvitation(cleaned ? cleaned : undefined);
  }

  listPendingInvitations() {
    return this.coupleRepo.listPendingInvitations();
  }

  acceptInvitation(rawCode: string): Promise<CouplePair> {
    const normalized = sanitizeInviteCode(rawCode);
    if (normalized.length < 6 || normalized.length > 16) {
      throw new AppError('VALIDATION_ERROR', 'Mã mời phải có từ 6 đến 16 ký tự hợp lệ.');
    }
    return this.coupleRepo.acceptInvitation(normalized);
  }

  rejectInvitation(invitationId: string) {
    return this.coupleRepo.rejectInvitation(invitationId);
  }

  getMyCouple() {
    return this.coupleRepo.getMyCouple();
  }

  updateAnniversary(relationshipStartedAt: string) {
    const parsed = parseLocalDateParts(relationshipStartedAt);
    if (!parsed) {
      throw new AppError('VALIDATION_ERROR', 'Ngày kỷ niệm không hợp lệ (cần YYYY-MM-DD).');
    }
    return this.coupleRepo.updateAnniversary(relationshipStartedAt.trim());
  }

  disconnect() {
    return this.coupleRepo.disconnect();
  }
}

export class PrivacyUseCases {
  constructor(private readonly privacyRepo: PrivacyRepository) {}

  getSettings() {
    return this.privacyRepo.getSettings();
  }

  updateSettings(input: UpdatePrivacyInput) {
    return this.privacyRepo.updateSettings(input);
  }

  async syncDeviceOsPermissions(deviceId: string) {
    const snapshot = await this.privacyRepo.inspectDeviceOsPermissions();
    return this.privacyRepo.updateSettings({
      deviceId,
      osUsageAccess: snapshot.usageAccessGranted ? 'GRANTED' : 'DENIED',
      osLocationForeground: snapshot.locationForegroundStatus,
      osLocationBackground: snapshot.locationBackgroundStatus,
      osNotifications: snapshot.notificationsStatus,
      batteryOptimizationExempt: snapshot.batteryOptimizationExempt,
    });
  }

  inspectDeviceOsPermissions() {
    return this.privacyRepo.inspectDeviceOsPermissions();
  }

  openUsageAccessSettings() {
    return this.privacyRepo.openUsageAccessSettings();
  }

  openBatteryOptimizationSettings() {
    return this.privacyRepo.openBatteryOptimizationSettings();
  }

  requestNotificationPermission() {
    return this.privacyRepo.requestNotificationPermission();
  }

  requestLocationPermission() {
    return this.privacyRepo.requestLocationPermission();
  }

  requestBackgroundLocationPermission() {
    return this.privacyRepo.requestBackgroundLocationPermission();
  }

  hasPromptedLocationOnboarding() {
    return this.privacyRepo.hasPromptedLocationOnboarding();
  }

  markLocationOnboardingPrompted() {
    return this.privacyRepo.markLocationOnboardingPrompted();
  }

  getUiFontScalePercent() {
    return this.privacyRepo.getUiFontScalePercent();
  }

  setUiFontScalePercent(percent: number) {
    return this.privacyRepo.setUiFontScalePercent(percent);
  }

  deleteAccount(currentPassword: string) {
    return this.privacyRepo.deleteAccount(currentPassword);
  }
}

export class LocationUseCases {
  constructor(private readonly locationRepo: LocationRepository) {}

  getLatestLocations() {
    return this.locationRepo.getLatestLocations();
  }

  getHistory(target: 'SELF' | 'PARTNER', date: string) {
    return this.locationRepo.getHistory(target, date);
  }

  captureAndSync(deviceId: string) {
    return this.locationRepo.captureAndSyncCurrentLocation(deviceId);
  }

  startForegroundWatch(
    deviceId: string,
    onLocalPoint: (point: LocationPoint) => void,
    onSynced?: () => void,
  ) {
    return this.locationRepo.startForegroundWatch(deviceId, onLocalPoint, onSynced);
  }

  connectPartnerRealtime(
    onPartnerLocation: (point: LocationPoint) => void,
    onStatusChange?: (connected: boolean) => void,
    onPartnerNotification?: (item: NotificationItem) => void,
    onPartnerBattery?: (battery: PartnerBatteryStatus) => void,
    onCaroUpdate?: (game: CaroGameState) => void,
    onWheelUpdate?: (wheel: DecisionWheelState) => void,
    onSyncTelemetryRequest?: (reason: string) => void,
  ) {
    return this.locationRepo.connectPartnerRealtime(
      onPartnerLocation,
      onStatusChange,
      onPartnerNotification,
      onPartnerBattery,
      onCaroUpdate,
      onWheelUpdate,
      onSyncTelemetryRequest,
    );
  }

  syncDeviceTelemetry(input?: {
    batteryPercent: number | null;
    batteryCharging: boolean | null;
  }) {
    return this.locationRepo.syncDeviceTelemetry(input);
  }

  syncBackgroundTracking(deviceId: string, enabled: boolean) {
    return this.locationRepo.syncBackgroundTracking(deviceId, enabled);
  }

  syncGeofencesToOs(
    geofences: Parameters<LocationRepository['syncGeofencesToOs']>[0],
    onGeofenceWake?: () => Promise<void>,
  ) {
    return this.locationRepo.syncGeofencesToOs(geofences, onGeofenceWake);
  }

  flushPendingQueue() {
    return this.locationRepo.flushPendingQueue();
  }

  getPendingQueueCount() {
    return this.locationRepo.getPendingQueueCount();
  }

  listGeofences() {
    return this.locationRepo.listGeofences();
  }

  createGeofence(input: CreateGeofenceInput) {
    return this.locationRepo.createGeofence({
      ...input,
      label: input.label.trim(),
      radiusMeters: Math.min(Math.max(input.radiusMeters, 50), 10_000),
    });
  }

  deleteGeofence(geofenceId: string) {
    return this.locationRepo.deleteGeofence(geofenceId);
  }
}

export class ScreenTimeUseCases {
  constructor(private readonly screenTimeRepo: ScreenTimeRepository) {}

  collectAndSync(deviceId: string, schedule?: SleepSchedule | null) {
    return this.screenTimeRepo.collectAndSyncDeviceUsage(deviceId, schedule);
  }

  getDaily(date: string) {
    return this.screenTimeRepo.getDailyScreenTime(date);
  }

  getPeriod(range: 'WEEKLY' | 'MONTHLY', endDate?: string) {
    return this.screenTimeRepo.getPeriodScreenTime(range, endDate);
  }

  getApplications(target: 'SELF' | 'PARTNER', date: string) {
    return this.screenTimeRepo.getApplications(target, date);
  }
}

export class ActivityUseCases {
  constructor(private readonly activityRepo: ActivityRepository) {}

  getSleepSchedule() {
    return this.activityRepo.getSleepSchedule();
  }

  upsertSleepSchedule(schedule: SleepSchedule) {
    return this.activityRepo.upsertSleepSchedule(schedule);
  }

  getDailyActivity(date: string) {
    return this.activityRepo.getDailyActivity(date);
  }

  getNighttimeReport(endDate: string, days = 7) {
    const clampedDays = Math.min(Math.max(Math.round(days), 1), 30);
    return this.activityRepo.getNighttimeReport(endDate, clampedDays);
  }
}

export class DashboardUseCases {
  constructor(private readonly dashboardRepo: DashboardRepository) {}

  getDashboard() {
    return this.dashboardRepo.getDashboard();
  }

  requestPartnerSync() {
    return this.dashboardRepo.requestPartnerSync();
  }
}

export class NotificationUseCases {
  constructor(private readonly notificationRepo: NotificationRepository) {}

  list(page = 0, size = 20) {
    return this.notificationRepo.listNotifications(page, size);
  }

  markAsRead(notificationId: string) {
    return this.notificationRepo.markAsRead(notificationId);
  }

  getPreferences() {
    return this.notificationRepo.getPreferences();
  }

  updatePreferences(prefs: Parameters<NotificationRepository['updatePreferences']>[0]) {
    return this.notificationRepo.updatePreferences(prefs);
  }

  sendBedtimeNudge(message?: string) {
    return this.notificationRepo.sendBedtimeNudge(message);
  }

  sendWakeUpCall(message?: string) {
    return this.notificationRepo.sendWakeUpCall(message);
  }

  sendLovePing(message: string) {
    const cleaned = message.trim();
    if (!cleaned) {
      throw new AppError('VALIDATION_ERROR', 'Vui lòng chọn hoặc nhập lời nhắn yêu thương.');
    }
    return this.notificationRepo.sendLovePing(cleaned);
  }

  presentLocalAlert(title: string, body: string) {
    return this.notificationRepo.presentLocalAlert(title, body);
  }

  triggerGentleLovePing(title: string, body: string, notificationId?: string) {
    return this.notificationRepo.triggerGentleLovePing(title, body, notificationId);
  }

  showGeofenceAlert(title: string, body: string, notificationId?: string) {
    return this.notificationRepo.showGeofenceAlert(title, body, notificationId);
  }

  triggerBedtimeAlarm(
    title: string,
    body: string,
    kind: PartnerAlarmKind = 'BEDTIME',
    notificationId?: string,
    soundKey?: string,
  ) {
    return this.notificationRepo.triggerBedtimeAlarm(title, body, kind, notificationId, soundKey);
  }

  stopBedtimeAlarm() {
    return this.notificationRepo.stopBedtimeAlarm();
  }

  startBackgroundAlertListener() {
    return this.notificationRepo.startBackgroundAlertListener();
  }

  stopBackgroundAlertListener() {
    return this.notificationRepo.stopBackgroundAlertListener();
  }

  clearBackgroundSync() {
    return this.notificationRepo.clearBackgroundSync();
  }

  syncTokensFromNativeToJs() {
    return this.notificationRepo.syncTokensFromNativeToJs();
  }

  syncNativeBackgroundMetadata(input: Parameters<NotificationRepository['syncNativeBackgroundMetadata']>[0]) {
    return this.notificationRepo.syncNativeBackgroundMetadata(input);
  }

  syncPushToken() {
    return this.notificationRepo.syncPushToken();
  }

  clearPushToken() {
    return this.notificationRepo.clearPushToken();
  }

  subscribeFcmNotifications(onNotification: (item: NotificationItem) => void) {
    return this.notificationRepo.subscribeFcmNotifications(onNotification);
  }
}

export class AppUpdateUseCases {
  constructor(private readonly appUpdateRepo: AppUpdateRepository) {}

  getInstalledVersion() {
    return this.appUpdateRepo.getInstalledVersion();
  }

  async checkForUpdate(): Promise<AppUpdateCheckResult> {
    const [current, latest] = await Promise.all([
      this.appUpdateRepo.getInstalledVersion(),
      this.appUpdateRepo.fetchLatestRelease(),
    ]);
    return {
      updateAvailable: isUpdateAvailable(current, latest),
      current,
      latest,
    };
  }

  startDownload(apkUrl: string) {
    const trimmed = apkUrl.trim();
    if (!trimmed.startsWith('https://') && !trimmed.startsWith('http://10.') && !trimmed.startsWith('http://localhost')) {
      throw new AppError('VALIDATION_ERROR', 'Đường dẫn tải APK không hợp lệ.');
    }
    return this.appUpdateRepo.startDownload(trimmed);
  }

  getDownloadProgress() {
    return this.appUpdateRepo.getDownloadProgress();
  }

  installDownloadedApk() {
    return this.appUpdateRepo.installDownloadedApk();
  }
}

export class GameUseCases {
  constructor(private readonly gameRepo: GameRepository) {}

  getCaroGame() {
    return this.gameRepo.getCaroGame();
  }

  makeCaroMove(row: number, col: number) {
    if (!Number.isInteger(row) || !Number.isInteger(col) || row < 0 || row >= 15 || col < 0 || col >= 15) {
      throw new AppError('VALIDATION_ERROR', 'Nước đi không hợp lệ.');
    }
    return this.gameRepo.makeCaroMove(row, col);
  }

  resetCaroGame() {
    return this.gameRepo.resetCaroGame();
  }

  getDecisionWheel() {
    return this.gameRepo.getDecisionWheel();
  }

  updateDecisionWheel(input: { title?: string; options: string[] }) {
    const cleaned = input.options.map((item) => item.trim()).filter(Boolean);
    if (cleaned.length < 2 || cleaned.length > 12) {
      throw new AppError('VALIDATION_ERROR', 'Vòng quay cần từ 2 đến 12 lựa chọn.');
    }
    return this.gameRepo.updateDecisionWheel({
      title: input.title?.trim() || undefined,
      options: cleaned,
    });
  }

  spinDecisionWheel() {
    return this.gameRepo.spinDecisionWheel();
  }
}
