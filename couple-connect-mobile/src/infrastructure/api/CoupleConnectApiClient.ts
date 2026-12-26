import { HttpClient } from '@/infrastructure/api/HttpClient';
import {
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
  LatestLocations,
  LocationHistory,
  LocationSource,
  NighttimeReport,
  NotificationItem,
  NotificationPage,
  NotificationPreferences,
  PartnerBatteryStatus,
  PeriodScreenTime,
  PrivacySettings,
  RegisteredDevice,
  SleepSchedule,
  UpdatePrivacyInput,
  UserProfile,
} from '@/domain/entities/models';
import { TelemetryStatus } from '@/shared/constants/telemetry';

export interface LocationSamplePayload {
  clientRecordId: string;
  deviceId: string;
  latitude: number;
  longitude: number;
  accuracyMeters: number;
  altitudeMeters: number | null;
  speedMps: number | null;
  batteryPercent: number | null;
  batteryCharging?: boolean | null;
  source: LocationSource;
  recordedAt: string;
}

export interface ScreenTimeDaySyncPayload {
  deviceId: string;
  localDate: string;
  timezone: string;
  totalForegroundMs: number;
  appLaunchCount: number;
  telemetryStatus: TelemetryStatus;
  collectedAt: string;
  lastRecordedActivityAt: string | null;
  lastRecordedAppLabel: string | null;
  postBedtimeUsageMs?: number | null;
  apps: AppUsageItem[];
}

export class CoupleConnectApiClient {
  constructor(private readonly httpClient: HttpClient) {}

  private get http() {
    return this.httpClient.axiosInstance;
  }

  async register(body: {
    email: string;
    password: string;
    displayName: string;
    timezone: string;
  }): Promise<AuthSession> {
    const { data } = await this.http.post<AuthSession>('/api/v1/auth/register', body);
    return data;
  }

  async login(body: { email: string; password: string; deviceInstallationId?: string | null }): Promise<AuthSession> {
    const { data } = await this.http.post<AuthSession>('/api/v1/auth/login', body);
    return data;
  }

  async logout(refreshToken: string): Promise<void> {
    await this.http.post('/api/v1/auth/logout', { refreshToken });
  }

  async getProfile(): Promise<UserProfile> {
    const { data } = await this.http.get<UserProfile>('/api/v1/users/me');
    return data;
  }

  async updateProfile(body: {
    displayName: string;
    timezone: string;
    avatarKey?: string | null;
  }): Promise<UserProfile> {
    const { data } = await this.http.put<UserProfile>('/api/v1/users/me', body);
    return data;
  }

  async changePassword(body: { currentPassword: string; newPassword: string }): Promise<void> {
    await this.http.put('/api/v1/users/me/password', body);
  }

  async registerDevice(body: {
    installationId: string;
    deviceName: string;
    manufacturer: string;
    model: string;
    androidSdk: number;
    appVersion: string;
    fcmToken?: string | null;
  }): Promise<RegisteredDevice> {
    const { data } = await this.http.post<RegisteredDevice>('/api/v1/devices/register', body);
    return data;
  }

  async updateDeviceFcmToken(body: {
    installationId: string;
    fcmToken: string | null;
  }): Promise<RegisteredDevice> {
    const { data } = await this.http.put<RegisteredDevice>('/api/v1/devices/fcm-token', body);
    return data;
  }

  async clearDeviceFcmToken(installationId: string): Promise<void> {
    await this.http.delete('/api/v1/devices/fcm-token', {
      params: { installationId },
    });
  }

  async updateDeviceTelemetry(body: {
    installationId: string;
    batteryPercent: number | null;
    batteryCharging: boolean | null;
  }): Promise<PartnerBatteryStatus> {
    const { data } = await this.http.put<PartnerBatteryStatus>('/api/v1/devices/telemetry', body);
    return data;
  }

  async getLatestAppVersion(): Promise<AppVersionRelease> {
    const { data } = await this.http.get<AppVersionRelease>('/api/v1/app/version');
    return data;
  }

  async createInvitation(targetEmail?: string): Promise<CoupleInvitation> {
    const { data } = await this.http.post<CoupleInvitation>(
      '/api/v1/couples/invitations',
      targetEmail ? { targetEmail } : {},
    );
    return data;
  }

  async listPendingInvitations(): Promise<CoupleInvitation[]> {
    const { data } = await this.http.get<CoupleInvitation[]>('/api/v1/couples/invitations');
    return data;
  }

  async acceptInvitation(inviteCode: string): Promise<CouplePair> {
    const { data } = await this.http.post<CouplePair>('/api/v1/couples/invitations/accept', { inviteCode });
    return data;
  }

  async rejectInvitation(invitationId: string): Promise<void> {
    await this.http.post(`/api/v1/couples/invitations/${invitationId}/reject`);
  }

  async getMyCouple(): Promise<CouplePair> {
    const { data } = await this.http.get<CouplePair>('/api/v1/couples/me');
    return data;
  }

  async updateRelationshipAnniversary(relationshipStartedAt: string): Promise<CouplePair> {
    const { data } = await this.http.put<CouplePair>('/api/v1/couples/me/anniversary', {
      relationshipStartedAt,
    });
    return data;
  }

  async disconnectCouple(): Promise<void> {
    await this.http.delete('/api/v1/couples/me');
  }

  async getPrivacySettings(): Promise<PrivacySettings> {
    const { data } = await this.http.get<PrivacySettings>('/api/v1/privacy/settings');
    return data;
  }

  async updatePrivacySettings(body: UpdatePrivacyInput): Promise<PrivacySettings> {
    const { data } = await this.http.put<PrivacySettings>('/api/v1/privacy/settings', body);
    return data;
  }

  async deleteAccount(currentPassword: string): Promise<void> {
    await this.http.delete('/api/v1/privacy/account', { data: { currentPassword } });
  }

  async uploadLocationBatch(records: LocationSamplePayload[]): Promise<BatchSyncAck> {
    const { data } = await this.http.post<BatchSyncAck>('/api/v1/locations', { records });
    return data;
  }

  async getLatestLocations(): Promise<LatestLocations> {
    const { data } = await this.http.get<LatestLocations>('/api/v1/locations/latest');
    return data;
  }

  async getLocationHistory(target: 'SELF' | 'PARTNER', date: string): Promise<LocationHistory> {
    const { data } = await this.http.get<LocationHistory>('/api/v1/locations/history', {
      params: { target, date },
    });
    return data;
  }

  async listGeofences(): Promise<Geofence[]> {
    const { data } = await this.http.get<Geofence[]>('/api/v1/geofences');
    return data;
  }

  async createGeofence(body: CreateGeofenceInput): Promise<Geofence> {
    const { data } = await this.http.post<Geofence>('/api/v1/geofences', body);
    return data;
  }

  async deleteGeofence(geofenceId: string): Promise<void> {
    await this.http.delete(`/api/v1/geofences/${geofenceId}`);
  }

  async syncScreenTime(days: ScreenTimeDaySyncPayload[]): Promise<BatchSyncAck> {
    const { data } = await this.http.post<BatchSyncAck>('/api/v1/screen-time/sync', { days });
    return data;
  }

  async getDailyScreenTime(date: string): Promise<DailyScreenTime> {
    const { data } = await this.http.get<DailyScreenTime>('/api/v1/screen-time/daily', {
      params: { date },
    });
    return data;
  }

  async getPeriodScreenTime(range: 'WEEKLY' | 'MONTHLY', endDate?: string): Promise<PeriodScreenTime> {
    const { data } = await this.http.get<PeriodScreenTime>('/api/v1/screen-time/weekly', {
      params: endDate ? { range, endDate } : { range },
    });
    return data;
  }

  async getApplications(target: 'SELF' | 'PARTNER', date: string): Promise<AppUsageItem[]> {
    const { data } = await this.http.get<AppUsageItem[]>('/api/v1/screen-time/applications', {
      params: { target, date },
    });
    return data;
  }

  async getSleepSchedule(): Promise<SleepSchedule> {
    const { data } = await this.http.get<SleepSchedule>('/api/v1/activity/sleep-schedule');
    return data;
  }

  async upsertSleepSchedule(body: SleepSchedule): Promise<SleepSchedule> {
    const { data } = await this.http.put<SleepSchedule>('/api/v1/activity/sleep-schedule', body);
    return data;
  }

  async getDailyActivity(date: string): Promise<CoupleActivityComparison> {
    const { data } = await this.http.get<CoupleActivityComparison>('/api/v1/activity/daily', {
      params: { date },
    });
    return data;
  }

  async getNighttimeReport(endDate: string, days: number): Promise<NighttimeReport> {
    const { data } = await this.http.get<NighttimeReport>('/api/v1/activity/nighttime', {
      params: { endDate, days },
    });
    return data;
  }

  async getDashboard(): Promise<CoupleDashboard> {
    const { data } = await this.http.get<CoupleDashboard>('/api/v1/dashboard');
    return data;
  }

  async requestPartnerSync(): Promise<{ requested: boolean }> {
    const { data } = await this.http.post<{ requested: boolean }>(
      '/api/v1/dashboard/request-partner-sync',
    );
    return data;
  }

  async listNotifications(page = 0, size = 20): Promise<NotificationPage> {
    const { data } = await this.http.get<NotificationPage>('/api/v1/notifications', {
      params: { page, size },
    });
    return data;
  }

  async markNotificationRead(notificationId: string): Promise<void> {
    await this.http.patch(`/api/v1/notifications/${notificationId}/read`);
  }

  async getNotificationPreferences(): Promise<NotificationPreferences> {
    const { data } = await this.http.get<NotificationPreferences>('/api/v1/notifications/preferences');
    return data;
  }

  async updateNotificationPreferences(body: NotificationPreferences): Promise<NotificationPreferences> {
    const { data } = await this.http.put<NotificationPreferences>('/api/v1/notifications/preferences', body);
    return data;
  }

  async sendBedtimeNudge(message?: string): Promise<NotificationItem> {
    const { data } = await this.http.post<NotificationItem>('/api/v1/notifications/bedtime-nudge', {
      message: message?.trim() || null,
    });
    return data;
  }

  async sendWakeUpCall(message?: string): Promise<NotificationItem> {
    const { data } = await this.http.post<NotificationItem>('/api/v1/notifications/wakeup-call', {
      message: message?.trim() || null,
    });
    return data;
  }

  async sendLovePing(message: string): Promise<NotificationItem> {
    const { data } = await this.http.post<NotificationItem>('/api/v1/notifications/love-ping', {
      message: message.trim(),
    });
    return data;
  }

  async getCaroGame(): Promise<CaroGameState> {
    const { data } = await this.http.get<CaroGameState>('/api/v1/games/caro');
    return data;
  }

  async makeCaroMove(row: number, col: number): Promise<CaroGameState> {
    const { data } = await this.http.post<CaroGameState>('/api/v1/games/caro/move', { row, col });
    return data;
  }

  async resetCaroGame(): Promise<CaroGameState> {
    const { data } = await this.http.post<CaroGameState>('/api/v1/games/caro/reset');
    return data;
  }

  async getDecisionWheel(): Promise<DecisionWheelState> {
    const { data } = await this.http.get<DecisionWheelState>('/api/v1/games/wheel');
    return data;
  }

  async updateDecisionWheel(body: { title?: string; options: string[] }): Promise<DecisionWheelState> {
    const { data } = await this.http.put<DecisionWheelState>('/api/v1/games/wheel', body);
    return data;
  }

  async spinDecisionWheel(): Promise<DecisionWheelState> {
    const { data } = await this.http.post<DecisionWheelState>('/api/v1/games/wheel/spin');
    return data;
  }
}
