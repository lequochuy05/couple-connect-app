# Technical Research & Feasibility Analysis: Couple Connect

**Feature**: `001-couple-connect-core` | **Date**: 2026-12-04

## 1. Android SDK Selection (`minSdk` & `targetSdk`)

- **Decision**: `minSdkVersion = 26` (Android 8.0 Oreo), `targetSdkVersion = 35` (Android 15), `compileSdkVersion = 35`.
- **Rationale**:
  - Android 8.0+ provides `NotificationChannel`, `startForegroundService()`, `UsageEvents.Event.ACTIVITY_RESUMED`/`ACTIVITY_PAUSED` transition path (API 29 adds `ACTIVITY_RESUMED`/`PAUSED` alongside legacy `MOVE_TO_FOREGROUND`/`BACKGROUND`, handled via compat switch), `ApplicationInfo.category` (API 26+), and `WorkManager` `JobScheduler` backend.
  - Android 15 (`targetSdk 35`) complies with current Google Play Console target API level requirements and enforces foreground service types (`foregroundServiceType="location"`, `FOREGROUND_SERVICE_LOCATION` permission on API 34+) and runtime `POST_NOTIFICATIONS` (API 33+).
- **Alternatives Considered**: `minSdk 24` (rejected: lacks `ApplicationInfo.category` and introduces older background service differences) or `minSdk 29` (rejected: unnecessarily excludes Android 8–9 devices still supported by Expo SDK 52+).

## 2. Screen Time Collection: `UsageEvents` vs `UsageStatsManager.queryUsageStats`

- **Decision**: Primary session reconstruction using `UsageStatsManager.queryEvents(startUtcMs, endUtcMs)` paired with `PackageManager` launchable-app resolution, cross-checked against `queryUsageStats` only for fallback/diagnostics.
- **Rationale**:
  - `queryUsageStats(INTERVAL_DAILY, ...)` uses OEM-dependent bucket boundaries that frequently bleed across midnight and cannot report exact `lastRecordedActivityAt` timestamps for nighttime reporting (Module 5).
  - Iterating `UsageEvents` (`MOVE_TO_FOREGROUND` / `ACTIVITY_RESUMED` and `MOVE_TO_BACKGROUND` / `ACTIVITY_PAUSED` / `ACTIVITY_STOPPED`) yields exact millisecond intervals, enables accurate splitting at `00:00` local time and expected bedtime boundaries, and captures the true latest foreground interaction timestamp.
- **Edge Cases & Mitigations**:
  - *Open session at query end*: If an app entered foreground before `queryEnd` with no closing event yet (e.g., user is still in that app), cap the interval at `now` (if within current day) and mark continuation on next incremental scan.
  - *Cross-midnight & cross-bedtime sessions*: Split any interval `[start, end]` at local midnight and at `expectedBedtime` / `expectedWakeTime` before aggregating.
  - *Package filtering*: Exclude our own launcher/system UI transient overlays (`com.android.systemui`, launcher packages) only via documented `PackageManager.getLaunchIntentForPackage` / category checks, while never fabricating durations for restricted packages.
  - *OS 7-day buffer*: Run `WorkManager` every 2 hours (and on app foreground) to extract events since `lastWatermarkMs` and persist aggregated/bucketed records in local SQLite before OS rotation.

## 3. Adaptive Location Tracking & Battery Stewardship

- **Decision**: Dual-mode location strategy using `FusedLocationProviderClient` + Android Foreground Service (`foregroundServiceType="location"`) when active sharing is enabled, supplemented by `WorkManager` periodic check-ins and on-device `GeofencingClient`.
- **Adaptive Intervals**:
  - *Foreground / Active App*: Balanced/High accuracy (`PRIORITY_HIGH_ACCURACY`, 30s–60s interval, 25m min displacement).
  - *Background Moving*: `PRIORITY_BALANCED_POWER_ACCURACY`, 3–5 minute interval, 50m min displacement, batching up to 10 minutes.
  - *Stationary / Battery Saver (`<15%`)*: Backoff to 15-minute `WorkManager` / passive location check (`PRIORITY_LOW_POWER` or last known), suspending high-frequency updates while surfacing "Battery-saving / delayed updates" in metadata.
- **Honest Background Behavior**:
  - Under Doze mode or OEM task killers (Xiaomi MIUI, Samsung OneUI Sleeping Apps, Oppo ColorOS), Android throttles background GPS regardless of app configuration. Every `LocationRecord` includes `recordedAt`, `accuracyMeters`, `source` (`FOREGROUND`, `BACKGROUND_FGS`, `WORKMANAGER`, `GEOFENCE`), and `device.lastSyncAt`, and the UI explicitly surfaces freshness (`"Updated 14m ago"` or `"Background updates paused by device"`).
- **Alternatives Considered**: Silent headless JS polling without foreground service (rejected: killed immediately on Android 12+ and violates Android background location transparency guidelines).

## 4. Offline-First Sync & Idempotency

- **Decision**: SQLite `sync_queue` table in Expo SQLite storing immutable client-generated UUID `clientRecordId` per location sample and deterministic `(userId, deviceId, localDate)` upsert keys for daily screen time & app usage summaries.
- **Rationale**: Ensures 0 duplicate rows across retries/timeouts during connectivity drops up to 7 days (`NFR-003`).
- **Batching**: Upload up to 100 location points per `POST /api/v1/locations` batch request and 7 days per `POST /api/v1/screen-time/sync` request, deleting/marking `SYNCED` in SQLite only after `200/201` server acknowledgment.

## 5. Database & Caching Decisions (PostGIS & Redis)

- **PostGIS Decision**: **Not used in MVP**. Store `latitude` and `longitude` as `DOUBLE PRECISION` with composite B-Tree index `(user_id, recorded_at DESC)`. Partner distance uses deterministic Haversine math in Java/TypeScript; geofence entry/exit evaluation runs natively on Android via `GeofencingClient`. *Trigger to reconsider*: server-side spatial radius searches across all users or multi-polygon geo-analytics.
- **Redis Decision**: **Deferred in MVP**. Single-instance Spring Boot uses PostgreSQL `refresh_tokens` (indexed by `token_hash`), Spring WebSocket `SimpleBroker`, and an in-memory Bucket4j/Caffeine rate limiter behind an injectable `RateLimiterService` interface. *Trigger to reconsider*: horizontal scaling (`>1` backend replica) where shared WebSocket broker relay and distributed rate limiting become necessary.

## 6. Developer Environment Findings (Verified 2026-12-04)

- **JDK Selection**: System `/usr/bin/java` is OpenJDK `21.0.13.1`, whereas Maven currently picks `/home/qhuy/.jdk/jdk-25` because `JAVA_HOME` is unset. `pom.xml` MUST pin Java 21 (`<maven.compiler.release>21</maven.compiler.release>`) and local dev scripts/CI MUST export `JAVA_HOME=/usr/lib/jvm/java-21-openjdk`.
- **Android SDK**: `adb` is present at `/home/qhuy/.local/bin/adb`, while `ANDROID_HOME` is currently unset. Android SDK Platform 35, Build-Tools 35.0.0, and NDK/CMake (as required by Expo React Native) must be configured before Phase 3 PoC builds.
