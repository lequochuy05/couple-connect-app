import {
  ApkDownloadProgress,
  AppUsageItem,
  AppVersionRelease,
  AuthSession,
  BatchSyncAck,
  CaroGameState,
  CoupleActivityComparison,
  CoupleDashboard,
  CoupleInvitation,
  CouplePair,
  CreateGeofenceInput,
  DailyScreenTime,
  DecisionWheelState,
  Geofence,
  InstalledAppVersion,
  LatestLocations,
  LocalOsPermissionsSnapshot,
  LocationHistory,
  LocationPoint,
  NighttimeReport,
  NotificationItem,
  NotificationPage,
  NotificationPreferences,
  PartnerAlarmKind,
  PartnerBatteryStatus,
  PeriodScreenTime,
  PrivacySettings,
  RegisteredDevice,
  SleepSchedule,
  UpdatePrivacyInput,
  UserProfile,
} from '@/domain/entities/models';

export interface AuthRepository {
  restoreSession(): Promise<{ user: UserProfile; deviceId: string | null } | null>;
  register(input: {
    email: string;
    password: string;
    displayName: string;
    timezone: string;
  }): Promise<AuthSession>;
  login(input: { email: string; password: string }): Promise<AuthSession>;
  logout(): Promise<void>;
  getProfile(): Promise<UserProfile>;
  updateProfile(input: { displayName: string; timezone: string; avatarKey?: string | null }): Promise<UserProfile>;
  changePassword(input: { currentPassword: string; newPassword: string }): Promise<void>;
  registerCurrentDevice(): Promise<RegisteredDevice>;
}

export interface CoupleRepository {
  createInvitation(targetEmail?: string): Promise<CoupleInvitation>;
  listPendingInvitations(): Promise<CoupleInvitation[]>;
  acceptInvitation(inviteCode: string): Promise<CouplePair>;
  rejectInvitation(invitationId: string): Promise<void>;
  getMyCouple(): Promise<CouplePair | null>;
  updateAnniversary(relationshipStartedAt: string): Promise<CouplePair>;
  disconnect(): Promise<void>;
}

export interface PrivacyRepository {
  getSettings(): Promise<PrivacySettings>;
  updateSettings(input: UpdatePrivacyInput): Promise<PrivacySettings>;
  deleteAccount(currentPassword: string): Promise<void>;
  inspectDeviceOsPermissions(): Promise<LocalOsPermissionsSnapshot>;
  openUsageAccessSettings(): Promise<void>;
  openBatteryOptimizationSettings(): Promise<void>;
  requestNotificationPermission(): Promise<boolean>;
  requestLocationPermission(): Promise<boolean>;
  requestBackgroundLocationPermission(): Promise<boolean>;
  hasPromptedLocationOnboarding(): Promise<boolean>;
  markLocationOnboardingPrompted(): Promise<void>;
  getUiFontScalePercent(): Promise<number | null>;
  setUiFontScalePercent(percent: number): Promise<void>;
}

export interface LocationRepository {
  getLatestLocations(): Promise<LatestLocations>;
  getHistory(target: 'SELF' | 'PARTNER', date: string): Promise<LocationHistory>;
  captureAndSyncCurrentLocation(deviceId: string): Promise<BatchSyncAck>;
  startForegroundWatch(
    deviceId: string,
    onLocalPoint: (point: LocationPoint) => void,
    onSynced?: () => void,
  ): Promise<() => void>;
  connectPartnerRealtime(
    onPartnerLocation: (point: LocationPoint) => void,
    onStatusChange?: (connected: boolean) => void,
    onPartnerNotification?: (item: NotificationItem) => void,
    onPartnerBattery?: (battery: PartnerBatteryStatus) => void,
    onCaroUpdate?: (game: CaroGameState) => void,
    onWheelUpdate?: (wheel: DecisionWheelState) => void,
    onSyncTelemetryRequest?: (reason: string) => void,
  ): Promise<() => void>;
  syncDeviceTelemetry(input?: {
    batteryPercent: number | null;
    batteryCharging: boolean | null;
  }): Promise<PartnerBatteryStatus | null>;
  syncBackgroundTracking(deviceId: string, enabled: boolean): Promise<boolean>;
  syncGeofencesToOs(geofences: Geofence[], onGeofenceWake?: () => Promise<void>): Promise<void>;
  flushPendingQueue(): Promise<BatchSyncAck>;
  getPendingQueueCount(): Promise<number>;
  listGeofences(): Promise<Geofence[]>;
  createGeofence(input: CreateGeofenceInput): Promise<Geofence>;
  deleteGeofence(geofenceId: string): Promise<void>;
}

export interface ScreenTimeRepository {
  collectAndSyncDeviceUsage(deviceId: string, schedule?: SleepSchedule | null): Promise<BatchSyncAck>;
  getDailyScreenTime(date: string): Promise<DailyScreenTime>;
  getPeriodScreenTime(range: 'WEEKLY' | 'MONTHLY', endDate?: string): Promise<PeriodScreenTime>;
  getApplications(target: 'SELF' | 'PARTNER', date: string): Promise<AppUsageItem[]>;
}

export interface ActivityRepository {
  getSleepSchedule(): Promise<SleepSchedule>;
  upsertSleepSchedule(schedule: SleepSchedule): Promise<SleepSchedule>;
  getDailyActivity(date: string): Promise<CoupleActivityComparison>;
  getNighttimeReport(endDate: string, days: number): Promise<NighttimeReport>;
}

export interface DashboardRepository {
  getDashboard(): Promise<CoupleDashboard>;
  requestPartnerSync(): Promise<{ requested: boolean }>;
}

export interface NotificationRepository {
  listNotifications(page?: number, size?: number): Promise<NotificationPage>;
  markAsRead(notificationId: string): Promise<void>;
  getPreferences(): Promise<NotificationPreferences>;
  updatePreferences(prefs: NotificationPreferences): Promise<NotificationPreferences>;
  sendBedtimeNudge(message?: string): Promise<NotificationItem>;
  sendWakeUpCall(message?: string): Promise<NotificationItem>;
  sendLovePing(message: string): Promise<NotificationItem>;
  presentLocalAlert(title: string, body: string): Promise<void>;
  triggerGentleLovePing(title: string, body: string, notificationId?: string): Promise<void>;
  showGeofenceAlert(title: string, body: string, notificationId?: string): Promise<void>;
  triggerBedtimeAlarm(
    title: string,
    body: string,
    kind?: PartnerAlarmKind,
    notificationId?: string,
    soundKey?: string,
  ): Promise<void>;
  stopBedtimeAlarm(): Promise<void>;
  startBackgroundAlertListener(): Promise<boolean>;
  stopBackgroundAlertListener(): Promise<void>;
  clearBackgroundSync(): Promise<void>;
  syncTokensFromNativeToJs(): Promise<boolean>;
  syncNativeBackgroundMetadata(input: {
    deviceId?: string | null;
    expectedBedtime?: string | null;
    expectedWakeTime?: string | null;
    timezone?: string | null;
    locationSharingEnabled?: boolean | null;
    screenTimeSharingEnabled?: boolean | null;
  }): Promise<void>;
  syncPushToken(): Promise<void>;
  clearPushToken(): Promise<void>;
  subscribeFcmNotifications(onNotification: (item: NotificationItem) => void): () => void;
}

export interface AppUpdateRepository {
  getInstalledVersion(): Promise<InstalledAppVersion>;
  fetchLatestRelease(): Promise<AppVersionRelease>;
  startDownload(apkUrl: string): Promise<boolean>;
  getDownloadProgress(): Promise<ApkDownloadProgress>;
  installDownloadedApk(): Promise<'STARTED' | 'PERMISSION_REQUIRED' | 'FAILED'>;
}

export interface GameRepository {
  getCaroGame(): Promise<CaroGameState>;
  makeCaroMove(row: number, col: number): Promise<CaroGameState>;
  resetCaroGame(): Promise<CaroGameState>;
  getDecisionWheel(): Promise<DecisionWheelState>;
  updateDecisionWheel(input: { title?: string; options: string[] }): Promise<DecisionWheelState>;
  spinDecisionWheel(): Promise<DecisionWheelState>;
}
