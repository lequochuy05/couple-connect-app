import * as SQLite from 'expo-sqlite';

export type SqliteParam = string | number | null | boolean | Uint8Array;

export interface SqliteExecutor {
  execAsync(source: string): Promise<void>;
  runAsync(source: string, params?: SqliteParam[]): Promise<{ changes: number }>;
  getAllAsync<T>(source: string, params?: SqliteParam[]): Promise<T[]>;
  getFirstAsync<T>(source: string, params?: SqliteParam[]): Promise<T | null>;
}

export interface QueuedLocationRow {
  client_record_id: string;
  device_id: string;
  latitude: number;
  longitude: number;
  accuracy_meters: number;
  altitude_meters: number | null;
  speed_mps: number | null;
  battery_percent: number | null;
  battery_charging?: number | null;
  source: string;
  recorded_at: string;
  sync_status: 'PENDING' | 'FAILED';
  retry_count: number;
}

export interface CachedScreenTimeRow {
  local_date: string;
  payload_json: string;
  sync_status: 'PENDING' | 'SYNCED';
  collected_at: string;
}

const MIGRATION_V1_SQL = `
CREATE TABLE IF NOT EXISTS local_location_queue (
  client_record_id TEXT PRIMARY KEY NOT NULL,
  device_id TEXT NOT NULL,
  latitude REAL NOT NULL,
  longitude REAL NOT NULL,
  accuracy_meters REAL NOT NULL,
  altitude_meters REAL,
  speed_mps REAL,
  battery_percent INTEGER,
  battery_charging INTEGER,
  source TEXT NOT NULL,
  recorded_at TEXT NOT NULL,
  sync_status TEXT NOT NULL DEFAULT 'PENDING',
  retry_count INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_local_loc_status_time
  ON local_location_queue (sync_status, recorded_at ASC);

CREATE TABLE IF NOT EXISTS local_screen_time_cache (
  local_date TEXT PRIMARY KEY NOT NULL,
  payload_json TEXT NOT NULL,
  sync_status TEXT NOT NULL DEFAULT 'PENDING',
  collected_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS local_kv_meta (
  key TEXT PRIMARY KEY NOT NULL,
  value TEXT NOT NULL
);
`;

export class SqliteClient {
  private executorPromise: Promise<SqliteExecutor> | null = null;
  private readonly customExecutor?: SqliteExecutor;

  constructor(customExecutor?: SqliteExecutor) {
    this.customExecutor = customExecutor;
  }

  private async getDb(): Promise<SqliteExecutor> {
    if (!this.executorPromise) {
      this.executorPromise = this.initDb();
    }
    return this.executorPromise;
  }

  private async initDb(): Promise<SqliteExecutor> {
    let db: SqliteExecutor;
    if (this.customExecutor) {
      db = this.customExecutor;
    } else {
      const nativeDb = await SQLite.openDatabaseAsync('couple_connect.db');
      db = {
        execAsync: (source) => nativeDb.execAsync(source),
        runAsync: (source, params = []) => nativeDb.runAsync(source, params),
        getAllAsync: <T>(source: string, params: SqliteParam[] = []) =>
          nativeDb.getAllAsync<T>(source, params),
        getFirstAsync: <T>(source: string, params: SqliteParam[] = []) =>
          nativeDb.getFirstAsync<T>(source, params),
      };
    }
    if (!this.customExecutor) {
      try {
        await db.execAsync('PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL;');
      } catch {
        // Ignore if PRAGMA WAL unsupported on test/legacy executor
      }
    }
    await db.execAsync(MIGRATION_V1_SQL);
    try {
      await db.execAsync('ALTER TABLE local_location_queue ADD COLUMN battery_charging INTEGER');
    } catch {
      // Column already exists on initialized schema
    }
    return db;
  }

  async enqueueLocation(row: Omit<QueuedLocationRow, 'sync_status' | 'retry_count'>): Promise<void> {
    await this.enqueueLocationsBatch([row]);
  }

  async enqueueLocationsBatch(
    rows: Array<Omit<QueuedLocationRow, 'sync_status' | 'retry_count'>>,
  ): Promise<void> {
    if (rows.length === 0) return;
    const db = await this.getDb();
    const insertSql = `INSERT OR IGNORE INTO local_location_queue
       (client_record_id, device_id, latitude, longitude, accuracy_meters, altitude_meters, speed_mps, battery_percent, battery_charging, source, recorded_at, sync_status, retry_count)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', 0)`;

    const toParams = (row: Omit<QueuedLocationRow, 'sync_status' | 'retry_count'>): SqliteParam[] => [
      row.client_record_id,
      row.device_id,
      row.latitude,
      row.longitude,
      row.accuracy_meters,
      row.altitude_meters,
      row.speed_mps,
      row.battery_percent,
      row.battery_charging ?? null,
      row.source,
      row.recorded_at,
    ];

    if (rows.length === 1) {
      const single = rows[0];
      if (single) {
        await db.runAsync(insertSql, toParams(single));
      }
      return;
    }

    await db.execAsync('BEGIN IMMEDIATE');
    try {
      for (const row of rows) {
        await db.runAsync(insertSql, toParams(row));
      }
      await db.execAsync('COMMIT');
    } catch (err) {
      await db.execAsync('ROLLBACK').catch(() => {});
      throw err;
    }
  }

  async getPendingLocations(limit = 100): Promise<QueuedLocationRow[]> {
    const db = await this.getDb();
    return db.getAllAsync<QueuedLocationRow>(
      `SELECT * FROM local_location_queue WHERE sync_status IN ('PENDING', 'FAILED') ORDER BY recorded_at ASC LIMIT ?`,
      [limit],
    );
  }

  async markLocationsSynced(clientRecordIds: string[]): Promise<void> {
    if (clientRecordIds.length === 0) return;
    const db = await this.getDb();
    const placeholders = clientRecordIds.map(() => '?').join(',');
    await db.runAsync(
      `DELETE FROM local_location_queue WHERE client_record_id IN (${placeholders})`,
      clientRecordIds,
    );
  }

  async upsertScreenTimeCache(row: CachedScreenTimeRow): Promise<void> {
    const db = await this.getDb();
    await db.runAsync(
      `INSERT INTO local_screen_time_cache (local_date, payload_json, sync_status, collected_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(local_date) DO UPDATE SET
         payload_json = excluded.payload_json,
         sync_status = excluded.sync_status,
         collected_at = excluded.collected_at`,
      [row.local_date, row.payload_json, row.sync_status, row.collected_at],
    );
  }

  async getPendingScreenTimeDays(): Promise<CachedScreenTimeRow[]> {
    const db = await this.getDb();
    return db.getAllAsync<CachedScreenTimeRow>(
      `SELECT * FROM local_screen_time_cache WHERE sync_status = 'PENDING' ORDER BY local_date ASC`,
    );
  }

  async markScreenTimeSynced(localDates: string[]): Promise<void> {
    if (localDates.length === 0) return;
    const db = await this.getDb();
    const placeholders = localDates.map(() => '?').join(',');
    await db.runAsync(
      `UPDATE local_screen_time_cache SET sync_status = 'SYNCED' WHERE local_date IN (${placeholders})`,
      localDates,
    );
  }

  async setMeta(key: string, value: string): Promise<void> {
    const db = await this.getDb();
    await db.runAsync(
      `INSERT INTO local_kv_meta (key, value) VALUES (?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
      [key, value],
    );
  }

  async getMeta(key: string): Promise<string | null> {
    const db = await this.getDb();
    const row = await db.getFirstAsync<{ value: string }>(
      `SELECT value FROM local_kv_meta WHERE key = ?`,
      [key],
    );
    return row?.value ?? null;
  }

  async clearAllData(): Promise<void> {
    const db = await this.getDb();
    await db.execAsync(
      `DELETE FROM local_location_queue; DELETE FROM local_screen_time_cache; DELETE FROM local_kv_meta;`,
    );
  }
}
