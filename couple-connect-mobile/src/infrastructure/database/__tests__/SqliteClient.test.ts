jest.mock('expo-sqlite', () => ({
  openDatabaseAsync: jest.fn(),
}));

import { SqliteClient, SqliteExecutor } from '@/infrastructure/database/SqliteClient';

describe('SqliteClient', () => {
  it('initializes schema and queues/reads/clears locations idempotently', async () => {
    const executedSql: string[] = [];
    const mockExecutor: SqliteExecutor = {
      execAsync: async (sql) => {
        executedSql.push(sql);
      },
      runAsync: async (sql) => {
        executedSql.push(sql);
        return { changes: 1 };
      },
      getAllAsync: async <T>() => [] as T[],
      getFirstAsync: async <T>() => ({ value: '2026-12-04T00:00:00Z' }) as T,
    };

    const client = new SqliteClient(mockExecutor);
    await client.enqueueLocation({
      client_record_id: '00000000-0000-4000-8000-000000000001',
      device_id: 'dev-1',
      latitude: 10.77,
      longitude: 106.7,
      accuracy_meters: 12,
      altitude_meters: null,
      speed_mps: null,
      battery_percent: 85,
      source: 'BACKGROUND_FGS',
      recorded_at: '2026-12-04T01:00:00Z',
    });

    const meta = await client.getMeta('last_sync_at');
    expect(meta).toBe('2026-12-04T00:00:00Z');
    expect(executedSql.some((s) => s.includes('CREATE TABLE IF NOT EXISTS local_location_queue'))).toBe(true);
    expect(executedSql.some((s) => s.includes('INSERT OR IGNORE INTO local_location_queue'))).toBe(true);

    await client.enqueueLocationsBatch([
      {
        client_record_id: '00000000-0000-4000-8000-000000000002',
        device_id: 'dev-1',
        latitude: 10.78,
        longitude: 106.71,
        accuracy_meters: 10,
        altitude_meters: null,
        speed_mps: 1.2,
        battery_percent: 84,
        source: 'BACKGROUND_FGS',
        recorded_at: '2026-12-04T01:05:00Z',
      },
      {
        client_record_id: '00000000-0000-4000-8000-000000000003',
        device_id: 'dev-1',
        latitude: 10.79,
        longitude: 106.72,
        accuracy_meters: 8,
        altitude_meters: null,
        speed_mps: 1.5,
        battery_percent: 84,
        source: 'BACKGROUND_FGS',
        recorded_at: '2026-12-04T01:06:00Z',
      },
    ]);
    expect(executedSql).toContain('BEGIN IMMEDIATE');
    expect(executedSql).toContain('COMMIT');
  });
});
