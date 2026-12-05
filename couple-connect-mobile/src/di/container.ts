import { HttpClient } from '@/infrastructure/api/HttpClient';
import { CoupleConnectApiClient } from '@/infrastructure/api/CoupleConnectApiClient';
import { SqliteClient } from '@/infrastructure/database/SqliteClient';
import { AdaptiveLocationTracker } from '@/infrastructure/location/AdaptiveLocationTracker';
import { DeviceInfoAdapter } from '@/infrastructure/native/DeviceInfoAdapter';
import { SecureTokenStorage } from '@/infrastructure/native/SecureTokenStorage';
import { NotificationPermissionAdapter } from '@/infrastructure/notifications/NotificationPermissionAdapter';
import { RealtimeLocationClient } from '@/infrastructure/realtime/RealtimeLocationClient';
import { ScreenTimeNativeAdapter } from '@/infrastructure/screen-time/ScreenTimeNativeAdapter';
import { ApkUpdateNativeAdapter } from '@/infrastructure/updates/ApkUpdateNativeAdapter';
import { GameSoundAdapter } from '@/infrastructure/audio/GameSoundAdapter';
import {
  ActivityRepositoryImpl,
  AppUpdateRepositoryImpl,
  AuthRepositoryImpl,
  CoupleRepositoryImpl,
  DashboardRepositoryImpl,
  GameRepositoryImpl,
  LocationRepositoryImpl,
  NotificationRepositoryImpl,
  PrivacyRepositoryImpl,
  ScreenTimeRepositoryImpl,
} from '@/data/repositories/RepositoriesImpl';
import {
  ActivityUseCases,
  AppUpdateUseCases,
  AuthUseCases,
  CoupleUseCases,
  DashboardUseCases,
  GameUseCases,
  LocationUseCases,
  NotificationUseCases,
  PrivacyUseCases,
  ScreenTimeUseCases,
} from '@/domain/usecases/usecases';

export interface AppContainer {
  tokenStorage: SecureTokenStorage;
  httpClient: HttpClient;
  sqliteClient: SqliteClient;
  locationTracker: AdaptiveLocationTracker;
  gameSound: GameSoundAdapter;
  authUseCases: AuthUseCases;
  coupleUseCases: CoupleUseCases;
  privacyUseCases: PrivacyUseCases;
  locationUseCases: LocationUseCases;
  screenTimeUseCases: ScreenTimeUseCases;
  activityUseCases: ActivityUseCases;
  dashboardUseCases: DashboardUseCases;
  notificationUseCases: NotificationUseCases;
  appUpdateUseCases: AppUpdateUseCases;
  gameUseCases: GameUseCases;
}

let singletonContainer: AppContainer | null = null;

export function getAppContainer(): AppContainer {
  if (!singletonContainer) {
    const tokenStorage = new SecureTokenStorage();
    const httpClient = new HttpClient(tokenStorage);
    const sqliteClient = new SqliteClient();
    const locationTracker = new AdaptiveLocationTracker();
    const apiClient = new CoupleConnectApiClient(httpClient);
    const deviceInfo = new DeviceInfoAdapter(tokenStorage);
    const screenTimeNative = new ScreenTimeNativeAdapter();
    const notificationPerm = new NotificationPermissionAdapter();
    const realtimeClient = new RealtimeLocationClient();
    const apkUpdateNative = new ApkUpdateNativeAdapter();
    const gameSound = new GameSoundAdapter();

    const authRepo = new AuthRepositoryImpl(
      apiClient,
      tokenStorage,
      sqliteClient,
      deviceInfo,
      notificationPerm,
    );
    const coupleRepo = new CoupleRepositoryImpl(apiClient, sqliteClient);
    const privacyRepo = new PrivacyRepositoryImpl(
      apiClient,
      tokenStorage,
      sqliteClient,
      locationTracker,
      screenTimeNative,
      notificationPerm,
    );
    const screenTimeRepo = new ScreenTimeRepositoryImpl(apiClient, sqliteClient, screenTimeNative);
    const activityRepo = new ActivityRepositoryImpl(apiClient);
    let lastBgScreenTimeSyncMs = 0;

    const locationRepo = new LocationRepositoryImpl(
      apiClient,
      sqliteClient,
      locationTracker,
      tokenStorage,
      realtimeClient,
      async (deviceId: string) => {
        if (Date.now() - lastBgScreenTimeSyncMs < 15 * 60_000) {
          return;
        }
        const [privacy, hasAccess] = await Promise.all([
          privacyRepo.getSettings().catch(() => null),
          screenTimeNative.hasUsageAccess().catch(() => false),
        ]);
        if (!privacy?.screenTimeSharingEnabled || !hasAccess) {
          return;
        }
        const schedule = await activityRepo.getSleepSchedule().catch(() => null);
        await screenTimeRepo.collectAndSyncDeviceUsage(deviceId, schedule);
        lastBgScreenTimeSyncMs = Date.now();
      },
      deviceInfo,
      () => httpClient.refreshAccessToken(),
    );
    const dashboardRepo = new DashboardRepositoryImpl(apiClient);
    const notificationRepo = new NotificationRepositoryImpl(
      apiClient,
      notificationPerm,
      tokenStorage,
      deviceInfo,
    );
    const appUpdateRepo = new AppUpdateRepositoryImpl(apiClient, apkUpdateNative);
    const gameRepo = new GameRepositoryImpl(apiClient);

    singletonContainer = {
      tokenStorage,
      httpClient,
      sqliteClient,
      locationTracker,
      gameSound,
      authUseCases: new AuthUseCases(authRepo),
      coupleUseCases: new CoupleUseCases(coupleRepo),
      privacyUseCases: new PrivacyUseCases(privacyRepo),
      locationUseCases: new LocationUseCases(locationRepo),
      screenTimeUseCases: new ScreenTimeUseCases(screenTimeRepo),
      activityUseCases: new ActivityUseCases(activityRepo),
      dashboardUseCases: new DashboardUseCases(dashboardRepo),
      notificationUseCases: new NotificationUseCases(notificationRepo),
      appUpdateUseCases: new AppUpdateUseCases(appUpdateRepo),
      gameUseCases: new GameUseCases(gameRepo),
    };
  }
  return singletonContainer;
}
