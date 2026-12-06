# Database Specification & Data Model: Couple Connect

**Feature**: `001-couple-connect-core` | **Database**: MongoDB 7 / MongoDB Atlas (NoSQL) | **ODM & Indexing**: Spring Data MongoDB (`@Document`, `auto-index-creation: true`, `uuid-representation: standard`, `MongoConfig`)

## 1. Entity-Relationship Diagram (ERD)

```mermaid
erDiagram
    users ||--o{ refresh_tokens : owns
    users ||--o{ password_reset_tokens : requests
    users ||--o{ devices : registers
    users ||--o| sleep_schedules : configures
    users ||--o{ couple_invitations : sends
    users ||--o{ couple_pairs : "user_a / user_b"
    users ||--o{ geofences : defines
    users ||--o{ notifications : receives

    devices ||--o| device_permissions : reports
    devices ||--o{ location_records : captures
    devices ||--o{ screen_time_records : reports
    devices ||--o{ app_usage_records : reports

    users ||--o{ location_records : owns
    users ||--o{ screen_time_records : owns
    users ||--o{ app_usage_records : owns
    users ||--o{ activity_summaries : aggregates

    couple_pairs ||--o{ notifications : contextualizes

    users {
        uuid id PK
        varchar email UK
        varchar password_hash
        varchar display_name
        varchar avatar_key
        varchar timezone
        varchar account_status
        timestamptz created_at
        timestamptz updated_at
    }

    couple_pairs {
        uuid id PK
        uuid user_a_id FK
        uuid user_b_id FK
        uuid initiated_by FK
        varchar status
        timestamptz paired_at
        date relationship_started_at
        timestamptz disconnected_at
        uuid disconnected_by FK
        timestamptz created_at
        timestamptz updated_at
    }

    couple_invitations {
        uuid id PK
        uuid inviter_id FK
        varchar invite_code UK
        varchar target_email
        uuid accepted_by FK
        varchar status
        timestamptz expires_at
        timestamptz responded_at
        timestamptz created_at
        timestamptz updated_at
    }

    devices {
        uuid id PK
        uuid user_id FK
        varchar installation_id UK
        varchar device_name
        varchar manufacturer
        varchar model
        int android_sdk
        varchar app_version
        varchar fcm_token
        boolean is_active
        int battery_percent
        boolean battery_charging
        timestamptz battery_updated_at
        timestamptz last_sync_at
        timestamptz created_at
        timestamptz updated_at
    }

    device_permissions {
        uuid id PK
        uuid user_id FK
        uuid device_id FK
        boolean location_sharing_enabled
        boolean screen_time_sharing_enabled
        boolean hide_app_names_in_nighttime
        boolean geofence_alerts_enabled
        varchar os_location_foreground
        varchar os_location_background
        varchar os_usage_access
        varchar os_notifications
        boolean battery_optimization_exempt
        timestamptz last_consent_changed_at
        timestamptz created_at
        timestamptz updated_at
    }

    location_records {
        uuid id PK
        uuid user_id FK
        uuid device_id FK
        uuid client_record_id
        double latitude
        double longitude
        double accuracy_meters
        double altitude_meters
        double speed_mps
        smallint battery_percent
        varchar source
        timestamptz recorded_at
        timestamptz created_at
        timestamptz updated_at
    }

    geofences {
        uuid id PK
        uuid user_id FK
        varchar label
        double latitude
        double longitude
        double radius_meters
        boolean notify_on_enter
        boolean notify_on_exit
        boolean is_active
        timestamptz created_at
        timestamptz updated_at
    }

    screen_time_records {
        uuid id PK
        uuid user_id FK
        uuid device_id FK
        date local_date
        varchar timezone
        bigint total_foreground_ms
        int app_launch_count
        varchar telemetry_status
        timestamptz collected_at
        timestamptz created_at
        timestamptz updated_at
    }

    app_usage_records {
        uuid id PK
        uuid user_id FK
        uuid device_id FK
        date local_date
        varchar package_name
        varchar app_label
        varchar app_category
        bigint foreground_ms
        bigint nighttime_ms
        timestamptz last_used_at
        timestamptz created_at
        timestamptz updated_at
    }

    sleep_schedules {
        uuid id PK
        uuid user_id FK
        time expected_bedtime
        time expected_wake_time
        varchar timezone
        boolean bedtime_reminder_enabled
        int reminder_minutes_before
        timestamptz created_at
        timestamptz updated_at
    }

    activity_summaries {
        uuid id PK
        uuid user_id FK
        date local_date
        varchar timezone
        time expected_bedtime
        time expected_wake_time
        bigint total_screen_time_ms
        bigint post_bedtime_usage_ms
        timestamptz last_recorded_activity_at
        varchar last_recorded_app_label
        varchar telemetry_status
        timestamptz computed_at
        timestamptz created_at
        timestamptz updated_at
    }

    notifications {
        uuid id PK
        uuid recipient_user_id FK
        uuid actor_user_id FK
        uuid couple_pair_id FK
        varchar type
        varchar title
        text body
        jsonb metadata
        varchar delivery_status
        boolean is_read
        timestamptz read_at
        timestamptz sent_at
        timestamptz created_at
        timestamptz updated_at
    }

    refresh_tokens {
        uuid id PK
        uuid user_id FK
        uuid device_id FK
        uuid token_family_id
        varchar token_hash UK
        timestamptz expires_at
        timestamptz revoked_at
        varchar revoke_reason
        timestamptz created_at
        timestamptz updated_at
    }

    password_reset_tokens {
        uuid id PK
        uuid user_id FK
        varchar token_hash UK
        timestamptz expires_at
        timestamptz used_at
        timestamptz created_at
        timestamptz updated_at
    }

    caro_games {
        uuid id PK
        uuid couple_pair_id UK
        int board_size
        uuid player_x_user_id FK
        uuid player_o_user_id FK
        uuid current_turn_user_id FK
        varchar status
        uuid winner_user_id FK
        array cells
        int last_move_row
        int last_move_col
        array winning_cells
        int round_number
        map scores
        int draws
        timestamptz last_move_at
    }

    decision_wheels {
        uuid id PK
        uuid couple_pair_id UK
        varchar title
        array options
        varchar last_spin_id
        int last_winning_index
        varchar last_winning_option
        uuid last_spun_by_user_id FK
        timestamptz last_spun_at
    }
```

> **Note (`password_reset_tokens`)**: Collection and retention/deletion hooks are reserved for `FR-005` (email-based password reset), which is deferred in the personal 2-user release in favor of authenticated `PUT /api/v1/users/me/password`.

## 2. Table Specifications & Constraints

All tables include `id UUID PRIMARY KEY` (UUIDv4/UUIDv7 generated application-side or `gen_random_uuid()`), `created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`, and `updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`.

### 2.1 `users` (V1)
| Column | Type | Constraints | Notes |
| --- | --- | --- | --- |
| `id` | `UUID` | `PK` | User identifier |
| `email` | `VARCHAR(255)` | `NOT NULL, UNIQUE` | Normalized lowercase trimmed email |
| `password_hash` | `VARCHAR(255)` | `NOT NULL` | BCrypt (cost >= 12) |
| `display_name` | `VARCHAR(80)` | `NOT NULL` | 2–80 chars |
| `avatar_key` | `VARCHAR(120)` | `NULL` | Optional preset/avatar ref |
| `timezone` | `VARCHAR(64)` | `NOT NULL DEFAULT 'UTC'` | Valid IANA zone ID |
| `account_status` | `VARCHAR(20)` | `NOT NULL DEFAULT 'ACTIVE'` | `ACTIVE`, `DELETED` |
| `notification_preferences` | `JSONB` | `NOT NULL DEFAULT '{}'` | Per-category push/in-app opt-in toggles (`FR-032`) |
| `created_at`, `updated_at` | `TIMESTAMPTZ` | `NOT NULL` | Audit timestamps |

### 2.2 `couple_pairs` (V2)
| Column | Type | Constraints | Notes |
| --- | --- | --- | --- |
| `id` | `UUID` | `PK` | Pair identifier |
| `user_a_id` | `UUID` | `NOT NULL, FK -> users(id) ON DELETE CASCADE` | Canonical smaller UUID (`user_a_id < user_b_id`) |
| `user_b_id` | `UUID` | `NOT NULL, FK -> users(id) ON DELETE CASCADE` | Canonical larger UUID |
| `initiated_by` | `UUID` | `NOT NULL, FK -> users(id)` | Inviter user ID |
| `status` | `VARCHAR(20)` | `NOT NULL` | `ACTIVE`, `DISCONNECTED` |
| `paired_at` | `TIMESTAMPTZ` | `NOT NULL` | Mutual acceptance timestamp |
| `disconnected_at` | `TIMESTAMPTZ` | `NULL` | Set on disconnect |
| `disconnected_by` | `UUID` | `NULL, FK -> users(id)` | Initiator of disconnect |
- **Check Constraints**: `CHECK (user_a_id < user_b_id)`, `CHECK (status IN ('ACTIVE', 'DISCONNECTED'))`.
- **Partial Unique Indexes (Enforcing strict 1:1 active relationship)**:
  - `CREATE UNIQUE INDEX uq_couple_active_user_a ON couple_pairs (user_a_id) WHERE status = 'ACTIVE';`
  - `CREATE UNIQUE INDEX uq_couple_active_user_b ON couple_pairs (user_b_id) WHERE status = 'ACTIVE';`
  - Plus service-layer check + composite functional index `(LEAST(user_a_id, user_b_id))` / trigger or dual partial check ensuring a user cannot appear as `user_a_id` in one `ACTIVE` row and `user_b_id` in another `ACTIVE` row: specifically, enforce via a `couple_active_members` constraint trigger or unique index on an auxiliary `user_id`? Better and pure PostgreSQL: enforce via `SELECT ... FOR UPDATE` on both `users` rows during invite acceptance AND a `BEFORE INSERT OR UPDATE` PostgreSQL trigger `trg_enforce_single_active_couple` checking `NOT EXISTS (SELECT 1 FROM couple_pairs WHERE status = 'ACTIVE' AND id <> NEW.id AND (user_a_id IN (NEW.user_a_id, NEW.user_b_id) OR user_b_id IN (NEW.user_a_id, NEW.user_b_id)))`.

### 2.3 `couple_invitations` (V2)
| Column | Type | Constraints | Notes |
| --- | --- | --- | --- |
| `id` | `UUID` | `PK` | Invitation ID |
| `inviter_id` | `UUID` | `NOT NULL, FK -> users(id) ON DELETE CASCADE` | Creator |
| `invite_code` | `VARCHAR(16)` | `NOT NULL, UNIQUE` | 8-char uppercase alphanumeric |
| `target_email` | `VARCHAR(255)` | `NULL` | Optional email recipient |
| `accepted_by` | `UUID` | `NULL, FK -> users(id) ON DELETE SET NULL` | Accepting user |
| `status` | `VARCHAR(20)` | `NOT NULL` | `PENDING`, `ACCEPTED`, `REJECTED`, `EXPIRED`, `CANCELLED` |
| `expires_at` | `TIMESTAMPTZ` | `NOT NULL` | `created_at + 24 hours` |
| `responded_at` | `TIMESTAMPTZ` | `NULL` | Accept/reject timestamp |
- **Indexes**: `idx_couple_inv_inviter_status (inviter_id, status)`, `idx_couple_inv_target_email_status (target_email, status)`.

### 2.4 `devices` & `device_permissions` (V3)
- `devices`: `id PK`, `user_id FK -> users(id) ON DELETE CASCADE`, `installation_id VARCHAR(128) NOT NULL UNIQUE`, `device_name VARCHAR(100)`, `manufacturer VARCHAR(60)`, `model VARCHAR(80)`, `android_sdk INT NOT NULL`, `app_version VARCHAR(32)`, `fcm_token VARCHAR(512)`, `is_active BOOLEAN NOT NULL DEFAULT TRUE`, `last_sync_at TIMESTAMPTZ`.
  - Index: `idx_devices_user_active (user_id, is_active)`.
- `device_permissions`: `id PK`, `user_id FK -> users(id) ON DELETE CASCADE`, `device_id FK -> devices(id) ON DELETE CASCADE`, `location_sharing_enabled BOOLEAN NOT NULL DEFAULT FALSE`, `screen_time_sharing_enabled BOOLEAN NOT NULL DEFAULT FALSE`, `hide_app_names_in_nighttime BOOLEAN NOT NULL DEFAULT FALSE`, `geofence_alerts_enabled BOOLEAN NOT NULL DEFAULT TRUE`, `os_location_foreground VARCHAR(24) NOT NULL DEFAULT 'UNKNOWN'`, `os_location_background VARCHAR(24) NOT NULL DEFAULT 'UNKNOWN'`, `os_usage_access VARCHAR(24) NOT NULL DEFAULT 'UNKNOWN'`, `os_notifications VARCHAR(24) NOT NULL DEFAULT 'UNKNOWN'`, `battery_optimization_exempt BOOLEAN NOT NULL DEFAULT FALSE`, `last_consent_changed_at TIMESTAMPTZ`.
  - Enum checks for OS permissions: `('GRANTED', 'DENIED', 'REVOKED', 'UNAVAILABLE', 'UNKNOWN')`.
  - Unique constraint: `UNIQUE (device_id)`, plus index `idx_dev_perm_user (user_id, updated_at DESC)`.

### 2.5 `location_records` & `geofences` (V4)
- `location_records`: `id PK`, `user_id FK -> users(id) ON DELETE CASCADE`, `device_id FK -> devices(id) ON DELETE CASCADE`, `client_record_id UUID NOT NULL`, `latitude DOUBLE PRECISION NOT NULL CHECK (latitude BETWEEN -90 AND 90)`, `longitude DOUBLE PRECISION NOT NULL CHECK (longitude BETWEEN -180 AND 180)`, `accuracy_meters DOUBLE PRECISION NOT NULL CHECK (accuracy_meters >= 0)`, `altitude_meters DOUBLE PRECISION`, `speed_mps DOUBLE PRECISION`, `battery_percent SMALLINT CHECK (battery_percent BETWEEN 0 AND 100)`, `source VARCHAR(24) NOT NULL`, `recorded_at TIMESTAMPTZ NOT NULL`.
  - Unique constraint for idempotent offline batch sync: `UNIQUE (user_id, client_record_id)`.
  - Indexes: `idx_location_user_recorded (user_id, recorded_at DESC)` (serves latest & date-range queries without PostGIS).
- `geofences`: `id PK`, `user_id FK -> users(id) ON DELETE CASCADE`, `label VARCHAR(60) NOT NULL`, `latitude DOUBLE PRECISION NOT NULL`, `longitude DOUBLE PRECISION NOT NULL`, `radius_meters DOUBLE PRECISION NOT NULL CHECK (radius_meters BETWEEN 50 AND 10000)`, `notify_on_enter BOOLEAN NOT NULL DEFAULT TRUE`, `notify_on_exit BOOLEAN NOT NULL DEFAULT TRUE`, `is_active BOOLEAN NOT NULL DEFAULT TRUE`.
  - Index: `idx_geofences_user_active (user_id, is_active)`.

### 2.6 `screen_time_records`, `app_usage_records`, `sleep_schedules`, `activity_summaries` (V5)
- `screen_time_records`: `id PK`, `user_id FK`, `device_id FK`, `local_date DATE NOT NULL`, `timezone VARCHAR(64) NOT NULL`, `total_foreground_ms BIGINT NOT NULL CHECK (total_foreground_ms BETWEEN 0 AND 86400000)`, `app_launch_count INT NOT NULL DEFAULT 0`, `telemetry_status VARCHAR(32) NOT NULL`, `collected_at TIMESTAMPTZ NOT NULL`.
  - Unique constraint: `UNIQUE (user_id, device_id, local_date)`.
  - Index: `idx_screentime_user_date (user_id, local_date DESC)`.
- `app_usage_records`: `id PK`, `user_id FK`, `device_id FK`, `local_date DATE NOT NULL`, `package_name VARCHAR(255) NOT NULL`, `app_label VARCHAR(120) NOT NULL`, `app_category VARCHAR(40) NOT NULL DEFAULT 'OTHER'`, `foreground_ms BIGINT NOT NULL CHECK (foreground_ms BETWEEN 0 AND 86400000)`, `nighttime_ms BIGINT NOT NULL DEFAULT 0 CHECK (nighttime_ms BETWEEN 0 AND 86400000)`, `last_used_at TIMESTAMPTZ`.
  - Unique constraint: `UNIQUE (user_id, device_id, local_date, package_name)`.
  - Index: `idx_app_usage_user_date_ms (user_id, local_date DESC, foreground_ms DESC)`.
- `sleep_schedules`: `id PK`, `user_id FK UNIQUE`, `expected_bedtime TIME NOT NULL`, `expected_wake_time TIME NOT NULL`, `timezone VARCHAR(64) NOT NULL`, `bedtime_reminder_enabled BOOLEAN NOT NULL DEFAULT TRUE`, `reminder_minutes_before INT NOT NULL DEFAULT 15 CHECK (reminder_minutes_before BETWEEN 5 AND 120)`.
- `activity_summaries`: `id PK`, `user_id FK`, `local_date DATE NOT NULL`, `timezone VARCHAR(64) NOT NULL`, `expected_bedtime TIME`, `expected_wake_time TIME`, `total_screen_time_ms BIGINT NOT NULL DEFAULT 0`, `post_bedtime_usage_ms BIGINT NOT NULL DEFAULT 0`, `last_recorded_activity_at TIMESTAMPTZ`, `last_recorded_app_label VARCHAR(120)`, `telemetry_status VARCHAR(32) NOT NULL`, `computed_at TIMESTAMPTZ NOT NULL`.
  - Unique constraint: `UNIQUE (user_id, local_date)`.
  - Index: `idx_activity_summary_user_date (user_id, local_date DESC)`.
  - Allowed `telemetry_status`: `AVAILABLE`, `NO_RECORDED_USAGE`, `PERMISSION_REVOKED`, `SHARING_DISABLED`, `OFFLINE_UNKNOWN`. *(Strictly factual; zero sleep-inference fields.)*

### 2.7 `notifications`, `refresh_tokens`, `password_reset_tokens` (V1 / V6)
- `notifications` (V6): `id PK`, `recipient_user_id FK -> users(id) ON DELETE CASCADE`, `actor_user_id FK -> users(id) ON DELETE SET NULL`, `couple_pair_id FK -> couple_pairs(id) ON DELETE SET NULL`, `type VARCHAR(48) NOT NULL`, `title VARCHAR(140) NOT NULL`, `body TEXT NOT NULL`, `metadata JSONB NOT NULL DEFAULT '{}'`, `delivery_status VARCHAR(24) NOT NULL DEFAULT 'PENDING'`, `is_read BOOLEAN NOT NULL DEFAULT FALSE`, `read_at TIMESTAMPTZ`, `sent_at TIMESTAMPTZ`.
  - Index: `idx_notifications_recipient_unread (recipient_user_id, is_read, created_at DESC)`.
- `refresh_tokens` (V1): `id PK`, `user_id FK -> users(id) ON DELETE CASCADE`, `device_id FK -> devices(id) ON DELETE SET NULL`, `token_family_id UUID NOT NULL`, `token_hash VARCHAR(128) NOT NULL UNIQUE`, `expires_at TIMESTAMPTZ NOT NULL`, `revoked_at TIMESTAMPTZ`, `revoke_reason VARCHAR(40)`.
  - Indexes: `idx_refresh_user_active (user_id, revoked_at, expires_at)`, `idx_refresh_family (token_family_id)`.
- `password_reset_tokens` (V1): `id PK`, `user_id FK -> users(id) ON DELETE CASCADE`, `token_hash VARCHAR(128) NOT NULL UNIQUE`, `expires_at TIMESTAMPTZ NOT NULL`, `used_at TIMESTAMPTZ`.

## 3. MongoDB Indexing & Data Retention Strategy

- **Single Active Couple Enforcement (`MongoConfig`)**:
  - `CouplePairEntity` maintains `activeUserIds = [userAId, userBId]` while `status == ACTIVE` and `null` when `DISCONNECTED`.
  - Partial unique multikey index `uq_couple_pairs_active_member` on `(activeUserIds ASC)` with partial filter `{ status: "ACTIVE" }` enforces strict 1:1 pairing at the MongoDB storage engine level and permits re-pairing after disconnect.
- **Retention Job (`RetentionCleanupJob` @ 03:00 UTC daily)**:
  - Delete `location_records` where `recordedAt < now - 90 days`.
  - Delete `app_usage_records` where `localDate < todayUtc - 90 days`.
  - Delete `screen_time_records` and `activity_summaries` where `localDate < todayUtc - 365 days`.
  - Delete read `notifications` older than 180 days and expired `refresh_tokens` / `password_reset_tokens` / `couple_invitations` older than 30 days.
  - Account deletion (`DELETE /api/v1/privacy/account`) revokes tokens, severs any active couple pair, and explicitly purges user-owned documents across all collections in `PrivacyService.deleteAccount`.
