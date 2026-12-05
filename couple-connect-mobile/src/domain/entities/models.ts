import { OsPermissionStatus, TelemetryStatus } from '@/shared/constants/telemetry';

export interface UserProfile {
  id: string;
  email: string;
  displayName: string;
  avatarKey: string | null;
  timezone: string;
}

export interface AuthSession {
  accessToken: string;
  refreshToken: string;
  expiresInSeconds: number;
  user: UserProfile;
}

export interface RegisteredDevice {
  id: string;
  installationId: string;
  lastSyncAt: string | null;
}

export type InvitationStatus = 'PENDING' | 'ACCEPTED' | 'REJECTED' | 'EXPIRED' | 'CANCELLED';

export interface CoupleInvitation {
  id: string;
  inviteCode: string;
  inviterDisplayName: string;
  targetEmail: string | null;
  status: InvitationStatus;
  expiresAt: string;
}

export interface SharingStatusSummary {
  locationSharingEnabled: boolean;
  screenTimeSharingEnabled: boolean;
  osLocationStatus: OsPermissionStatus;
  osUsageAccessStatus: OsPermissionStatus;
}

export interface CouplePair {
  pairId: string;
  status: 'ACTIVE' | 'DISCONNECTED';
  pairedAt: string;
  relationshipStartedAt?: string | null;
  partner: UserProfile;
  selfPermissions: SharingStatusSummary;
  partnerPermissions: SharingStatusSummary;
}

export interface PrivacySettings {
  deviceId: string;
  locationSharingEnabled: boolean;
  screenTimeSharingEnabled: boolean;
  hideAppNamesInNighttime: boolean;
  geofenceAlertsEnabled: boolean;
  osLocationForeground: OsPermissionStatus;
  osLocationBackground: OsPermissionStatus;
  osUsageAccess: OsPermissionStatus;
  osNotifications: OsPermissionStatus;
  batteryOptimizationExempt: boolean;
  lastConsentChangedAt: string | null;
}

export interface UpdatePrivacyInput {
  deviceId: string;
  locationSharingEnabled?: boolean;
  screenTimeSharingEnabled?: boolean;
  hideAppNamesInNighttime?: boolean;
  geofenceAlertsEnabled?: boolean;
  osLocationForeground?: OsPermissionStatus;
  osLocationBackground?: OsPermissionStatus;
  osUsageAccess?: OsPermissionStatus;
  osNotifications?: OsPermissionStatus;
  batteryOptimizationExempt?: boolean;
}

export type LocationSource = 'FOREGROUND' | 'BACKGROUND_FGS' | 'WORKMANAGER' | 'GEOFENCE';

export type MotionState = 'STATIONARY' | 'WALKING' | 'MOVING';

export interface LocationPoint {
  latitude: number;
  longitude: number;
  accuracyMeters: number;
  speedMps?: number | null;
  source: LocationSource;
  recordedAt: string;
}

export interface PartnerBatteryStatus {
  batteryPercent: number | null;
  batteryCharging: boolean | null;
  updatedAt: string | null;
}

export interface LatestLocations {
  selfStatus: TelemetryStatus;
  selfLocation: LocationPoint | null;
  partnerStatus: TelemetryStatus;
  partnerLocation: LocationPoint | null;
  distanceMeters: number | null;
  partnerBattery?: PartnerBatteryStatus | null;
}

export interface LocationHistory {
  date: string;
  target: string;
  points: LocationPoint[];
}

export interface Geofence {
  id: string;
  label: string;
  latitude: number;
  longitude: number;
  radiusMeters: number;
  notifyOnEnter: boolean;
  notifyOnExit: boolean;
  active: boolean;
}

export interface CreateGeofenceInput {
  label: string;
  latitude: number;
  longitude: number;
  radiusMeters: number;
  notifyOnEnter?: boolean;
  notifyOnExit?: boolean;
}

export interface AppUsageItem {
  packageName: string;
  appLabel: string;
  appCategory: string;
  foregroundMs: number;
  nighttimeMs: number;
  lastUsedAt: string | null;
}

export interface UserScreenTimeSummary {
  telemetryStatus: TelemetryStatus;
  localDate: string;
  timezone: string;
  totalForegroundMs: number | null;
  topApps: AppUsageItem[];
  lastSyncAt: string | null;
}

export interface DailyScreenTime {
  self: UserScreenTimeSummary;
  partner: UserScreenTimeSummary;
}

export interface PeriodScreenTime {
  range: string;
  selfDailySeries: UserScreenTimeSummary[];
  partnerDailySeries: UserScreenTimeSummary[];
}

export interface SleepSchedule {
  expectedBedtime: string;
  expectedWakeTime: string;
  timezone: string;
  bedtimeReminderEnabled: boolean;
  reminderMinutesBefore: number;
}

export interface FactualNighttimeSummary {
  localDate: string;
  timezone: string;
  expectedBedtime: string | null;
  expectedWakeTime: string | null;
  postBedtimeUsageMs: number | null;
  lastRecordedActivityAt: string | null;
  lastRecordedAppLabel: string | null;
  telemetryStatus: TelemetryStatus;
}

export interface CoupleActivityComparison {
  self: FactualNighttimeSummary;
  partner: FactualNighttimeSummary;
}

export interface NighttimeReport {
  selfDays: FactualNighttimeSummary[];
  partnerDays: FactualNighttimeSummary[];
}

export type PartnerAlarmKind = 'BEDTIME' | 'WAKEUP' | 'LOVE_PING';

export interface NotificationItem {
  id: string;
  type: string;
  title: string;
  body: string;
  read: boolean;
  createdAt: string;
}

export interface NotificationPage {
  items: NotificationItem[];
  totalElements: number;
  unreadCount: number;
}

export interface NotificationPreferences {
  coupleEvents: boolean;
  locationUpdates: boolean;
  geofenceAlerts: boolean;
  permissionChanges: boolean;
  dailyReports: boolean;
  bedtimeReminders: boolean;
  syncErrors: boolean;
}

export interface CoupleDashboard {
  paired: boolean;
  relationshipStartedAt?: string | null;
  partnerBattery?: PartnerBatteryStatus | null;
  locations: LatestLocations;
  screenTimeToday: DailyScreenTime;
  nighttimeLatest: CoupleActivityComparison;
  selfLastSyncAt: string | null;
  partnerLastSyncAt: string | null;
  recentActivities: NotificationItem[];
}

export interface BatchSyncAck {
  acceptedCount: number;
  deduplicatedCount: number;
  serverSyncAt: string;
}

export interface LocalOsPermissionsSnapshot {
  usageAccessGranted: boolean;
  batteryOptimizationExempt: boolean;
  locationForegroundStatus: OsPermissionStatus;
  locationBackgroundStatus: OsPermissionStatus;
  notificationsStatus: OsPermissionStatus;
}

export interface InstalledAppVersion {
  versionName: string;
  versionCode: number;
}

export interface AppVersionRelease {
  latestVersionCode: number;
  latestVersionName: string;
  apkUrl: string | null;
  releaseNotes: string | null;
  mandatory: boolean;
  publishedAt: string | null;
}

export interface ApkDownloadProgress {
  status: 'IDLE' | 'DOWNLOADING' | 'READY' | 'FAILED';
  progressPercent: number;
  downloadedBytes: number;
  totalBytes: number;
  errorMessage: string | null;
}

export interface AppUpdateCheckResult {
  updateAvailable: boolean;
  current: InstalledAppVersion;
  latest: AppVersionRelease;
}

export type CaroGameStatus = 'PLAYING' | 'X_WON' | 'O_WON' | 'DRAW';

export interface CaroGameState {
  couplePairId: string;
  boardSize: number;
  playerXUserId: string;
  playerOUserId: string;
  currentTurnUserId: string;
  status: CaroGameStatus;
  winnerUserId: string | null;
  cells: string[];
  lastMoveRow: number | null;
  lastMoveCol: number | null;
  winningCells: number[];
  roundNumber: number;
  scores: Record<string, number>;
  draws: number;
  lastMoveAt: string | null;
}

export interface DecisionWheelState {
  couplePairId: string;
  title: string;
  options: string[];
  lastSpinId: string | null;
  lastWinningIndex: number | null;
  lastWinningOption: string | null;
  lastSpunByUserId: string | null;
  lastSpunAt: string | null;
}
