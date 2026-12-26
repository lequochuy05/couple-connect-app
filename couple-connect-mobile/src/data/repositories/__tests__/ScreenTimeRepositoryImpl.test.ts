jest.mock('expo-sqlite', () => ({ openDatabaseAsync: jest.fn() }));
jest.mock('expo-location', () => ({
  LocationAccuracy: { High: 5, Balanced: 3, Low: 1 },
  PermissionStatus: { GRANTED: 'granted' },
}));
jest.mock('expo-task-manager', () => ({
  isTaskDefined: () => true,
  defineTask: jest.fn(),
}));
jest.mock('expo-notifications', () => ({
  getPermissionsAsync: jest.fn(),
  requestPermissionsAsync: jest.fn(),
}));
jest.mock('expo-constants', () => ({ default: {} }));
jest.mock('react-native', () => ({ Platform: { Version: 34 } }));
jest.mock('@modules/screen-time', () => ({
  triggerBackgroundSyncNow: jest.fn(async () => true),
}));

import { ScreenTimeRepositoryImpl } from '@/data/repositories/RepositoriesImpl';
import { CoupleConnectApiClient } from '@/infrastructure/api/CoupleConnectApiClient';
import { CachedScreenTimeRow, SqliteClient } from '@/infrastructure/database/SqliteClient';
import { ScreenTimeNativeAdapter } from '@/infrastructure/screen-time/ScreenTimeNativeAdapter';

describe('ScreenTimeRepositoryImpl', () => {
  it('collects native usage reports, upserts SQLite cache, syncs to backend, and marks synced', async () => {
    const cache: CachedScreenTimeRow[] = [];
    const mockSqlite = {
      upsertScreenTimeCache: jest.fn(async (row) => {
        cache.push(row);
      }),
      getPendingScreenTimeDays: jest.fn(async () => cache.filter((c) => c.sync_status === 'PENDING')),
      markScreenTimeSynced: jest.fn(async (dates: string[]) => {
        for (const c of cache) {
          if (dates.includes(c.local_date)) c.sync_status = 'SYNCED';
        }
      }),
    } as unknown as SqliteClient;

    const mockApi = {
      syncScreenTime: jest.fn(async (days) => ({
        acceptedCount: days.length,
        deduplicatedCount: 0,
        serverSyncAt: '2026-12-04T08:00:00Z',
      })),
    } as unknown as CoupleConnectApiClient;

    const mockNative = {
      hasUsageAccess: jest.fn(async () => true),
      collectLastDays: jest.fn(async () => [
        {
          localDate: '2026-12-04',
          timezone: 'Asia/Ho_Chi_Minh',
          totalForegroundMs: 7_200_000,
          postBedtimeUsageMs: 1_800_000,
          appLaunchCount: 15,
          telemetryStatus: 'AVAILABLE' as const,
          collectedAtMs: Date.UTC(2026, 11, 4, 8, 0, 0),
          lastRecordedActivityAtMs: Date.UTC(2026, 11, 4, 2, 30, 0),
          lastRecordedAppLabel: 'TikTok',
          apps: [
            {
              packageName: 'com.zhiliaoapp.musically',
              appLabel: 'TikTok',
              appCategory: 'SOCIAL',
              foregroundMs: 3_600_000,
              nighttimeMs: 1_800_000,
              lastUsedAtMs: Date.UTC(2026, 11, 4, 2, 30, 0),
            },
          ],
        },
      ]),
    } as unknown as ScreenTimeNativeAdapter;

    const repo = new ScreenTimeRepositoryImpl(mockApi, mockSqlite, mockNative);
    const ack = await repo.collectAndSyncDeviceUsage('dev-1');

    expect(ack.acceptedCount).toBe(1);
    expect(mockNative.collectLastDays).toHaveBeenCalledWith(7, expect.any(String), null, null);
    expect(mockSqlite.upsertScreenTimeCache).toHaveBeenCalledTimes(1);
    expect(mockApi.syncScreenTime).toHaveBeenCalledTimes(1);
    expect(mockSqlite.markScreenTimeSynced).toHaveBeenCalledWith(['2026-12-04']);
  });
});
