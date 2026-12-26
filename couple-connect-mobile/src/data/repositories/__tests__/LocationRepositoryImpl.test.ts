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

import { LocationRepositoryImpl } from '@/data/repositories/RepositoriesImpl';
import { CoupleConnectApiClient } from '@/infrastructure/api/CoupleConnectApiClient';
import { QueuedLocationRow, SqliteClient } from '@/infrastructure/database/SqliteClient';
import { AdaptiveLocationTracker } from '@/infrastructure/location/AdaptiveLocationTracker';

describe('LocationRepositoryImpl', () => {
  it('captures current GPS into SQLite queue, uploads batch, and clears synced rows', async () => {
    const queue: QueuedLocationRow[] = [];
    const mockSqlite = {
      enqueueLocation: jest.fn(async (row) => {
        queue.push({ ...row, sync_status: 'PENDING', retry_count: 0 });
      }),
      getPendingLocations: jest.fn(async () => [...queue]),
      markLocationsSynced: jest.fn(async (ids: string[]) => {
        for (const id of ids) {
          const idx = queue.findIndex((q) => q.client_record_id === id);
          if (idx >= 0) queue.splice(idx, 1);
        }
      }),
    } as unknown as SqliteClient;

    const mockApi = {
      uploadLocationBatch: jest.fn(async (records) => ({
        acceptedCount: records.length,
        deduplicatedCount: 0,
        serverSyncAt: '2026-12-04T08:00:00Z',
      })),
    } as unknown as CoupleConnectApiClient;

    const mockTracker = {
      captureCurrentLocation: jest.fn(async () => ({
        latitude: 10.776889,
        longitude: 106.700806,
        accuracyMeters: 12,
        altitudeMeters: null,
        speedMps: null,
        recordedAtIso: '2026-12-04T08:00:00Z',
        source: 'FOREGROUND' as const,
      })),
    } as unknown as AdaptiveLocationTracker;

    const repo = new LocationRepositoryImpl(mockApi, mockSqlite, mockTracker);
    const ack = await repo.captureAndSyncCurrentLocation('dev-123');

    expect(ack.acceptedCount).toBe(1);
    expect(mockApi.uploadLocationBatch).toHaveBeenCalledTimes(1);
    expect(mockSqlite.markLocationsSynced).toHaveBeenCalledTimes(1);
    expect(await repo.getPendingQueueCount()).toBe(0);
  });
});
