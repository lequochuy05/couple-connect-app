---

description: "Actionable, dependency-ordered implementation tasks for Couple Connect Core Platform"
---

# Tasks: Couple Connect Core Platform

**Input**: Design documents from `/specs/001-couple-connect-core/`
**Prerequisites**: [plan.md](file:///home/qhuy/Documents/Tools/couple-connect/specs/001-couple-connect-core/plan.md), [spec.md](file:///home/qhuy/Documents/Tools/couple-connect/specs/001-couple-connect-core/spec.md), [research.md](file:///home/qhuy/Documents/Tools/couple-connect/specs/001-couple-connect-core/research.md), [data-model.md](file:///home/qhuy/Documents/Tools/couple-connect/specs/001-couple-connect-core/data-model.md), [openapi.yaml](file:///home/qhuy/Documents/Tools/couple-connect/specs/001-couple-connect-core/contracts/openapi.yaml), [websocket-events.md](file:///home/qhuy/Documents/Tools/couple-connect/specs/001-couple-connect-core/contracts/websocket-events.md), [mobile-spec.md](file:///home/qhuy/Documents/Tools/couple-connect/specs/001-couple-connect-core/mobile-spec.md), [backend-spec.md](file:///home/qhuy/Documents/Tools/couple-connect/specs/001-couple-connect-core/backend-spec.md), [security-spec.md](file:///home/qhuy/Documents/Tools/couple-connect/specs/001-couple-connect-core/security-spec.md), [testing-strategy.md](file:///home/qhuy/Documents/Tools/couple-connect/specs/001-couple-connect-core/testing-strategy.md)

**Tests**: Automated unit, integration, security, and physical-device verification tasks are mandatory per Constitution Principle VI and [testing-strategy.md](file:///home/qhuy/Documents/Tools/couple-connect/specs/001-couple-connect-core/testing-strategy.md).

**Format**: `- [ ] [TaskID] [P?] [Story?] Description with exact file path`

---

## Phase 3: Technical Proof of Concept (Android Native & Battery Validation)

**Purpose**: Validate Android native telemetry feasibility (`minSdk 26`, `targetSdk 35`) in an Expo Development Build before full app buildout.

- [X] T001 Initialize Expo Development Build PoC scaffold with `minSdkVersion` 26 and `targetSdkVersion` 35 in `couple-connect-mobile/app.config.ts` and `couple-connect-mobile/package.json` (`NFR-001`)
- [X] T002 Create Kotlin Expo native module skeleton (`ExpoModulesCore`) for `UsageStatsManager` and `UsageEvents` in `couple-connect-mobile/modules/screen-time/android/src/main/java/expo/modules/screentime/ScreenTimeModule.kt` and `couple-connect-mobile/modules/screen-time/index.ts` (`FR-019`, `FR-020`)
- [X] T003 [P] Implement `AppOpsManager.OPSTR_GET_USAGE_STATS` permission check and `Settings.ACTION_USAGE_ACCESS_SETTINGS` launcher in `couple-connect-mobile/modules/screen-time/android/src/main/java/expo/modules/screentime/UsageAccessHelper.kt` (`FR-019`)
- [X] T004 Implement `UsageEvents` foreground session reconstructor with midnight/bedtime interval splitting and `lastRecordedActivityAt` extraction in `couple-connect-mobile/modules/screen-time/android/src/main/java/expo/modules/screentime/UsageEventsAggregator.kt` (`FR-020`, `FR-025`)
- [X] T005 [P] Add Kotlin JUnit/Robolectric unit tests for cross-midnight session splitting and restricted/revoked permission states in `couple-connect-mobile/modules/screen-time/android/src/test/java/expo/modules/screentime/UsageEventsAggregatorTest.kt` (`FR-020`, `SC-003`)
- [X] T006 Implement PoC adaptive background GPS (`FusedLocationProviderClient` + `FOREGROUND_SERVICE_LOCATION` visible notification + `WorkManager` fallback) and `GeofencingClient` registration in `couple-connect-mobile/src/infrastructure/location/AdaptiveLocationTracker.ts` and Android manifest entries in `couple-connect-mobile/app.config.ts` (`FR-012`, `FR-013`, `FR-017`)
- [ ] T007 Execute physical Android device PoC benchmark measuring 24h battery drain (`< 5%`), `UsageEvents` accuracy, and Doze behavior via `adb shell dumpsys batterystats` documented in `specs/001-couple-connect-core/research.md` (`NFR-002`, `SC-005`) — *Pending physical Android device connection via ADB*

**Checkpoint**: PoC confirms `UsageEvents` accuracy, permission UX, foreground service compliance, and `< 5%` battery impact on physical hardware.

---

## Phase 4: Mobile Foundation (Layered Architecture & Core Infrastructure)

**Purpose**: Establish strict 4-layer mobile structure, DI wiring, design system, SQLite offline engine, and API client (`couple-connect-mobile/`).

- [X] T008 Configure strict TypeScript (`strict: true`, `noImplicitAny: true`) and ESLint `no-restricted-imports` layer boundary enforcement (`domain/` isolated from RN/Expo/infra; `presentation/` isolated from `infrastructure/`) in `couple-connect-mobile/tsconfig.json` and `couple-connect-mobile/eslint.config.js` (`NFR-006`)
- [X] T009 [P] Create 4-layer directory skeleton (`src/presentation/`, `src/domain/`, `src/data/`, `src/infrastructure/`, `src/shared/`, `src/di/`, `app/`, `assets/`) per `plan.md` in `couple-connect-mobile/` (`NFR-006`)
- [X] T010 [P] Implement shared error hierarchy, env config validator, Haversine utility, and factual telemetry constants in `couple-connect-mobile/src/shared/errors/AppError.ts`, `couple-connect-mobile/src/shared/config/env.ts`, `couple-connect-mobile/src/shared/utils/geo.ts`, and `couple-connect-mobile/src/shared/constants/telemetry.ts` (`FR-015`, `FR-026`)
- [X] T011 [P] Configure NativeWind theme tokens, responsive layouts (360dp phones to tablets), error boundary, and shared state components (`LoadingState`, `EmptyState`, `PermissionRequiredState`, `SharingDisabledState`, `ErrorState`) in `couple-connect-mobile/src/presentation/layouts/ResponsiveScreen.tsx` and `couple-connect-mobile/src/presentation/components/states/` (`NFR-001`, `FR-030`)
- [X] T012 Implement `Expo Secure Store` token vault and `Axios` HTTP client with single-flight JWT access refresh interceptor and correlation headers in `couple-connect-mobile/src/infrastructure/native/SecureTokenStorage.ts` and `couple-connect-mobile/src/infrastructure/api/HttpClient.ts` (`FR-002`, `FR-003`, `NFR-005`)
- [X] T013 Implement `Expo SQLite` database schema (`local_location_queue`, `local_screen_time_cache`, `local_kv_meta`), migrations, and cache-purge hooks in `couple-connect-mobile/src/infrastructure/database/SqliteClient.ts` (`FR-014`, `FR-021`, `NFR-003`)
- [X] T014 Configure Expo Router root layout, TanStack Query client, Zustand session store, and composition root in `couple-connect-mobile/app/_layout.tsx`, `couple-connect-mobile/src/presentation/stores/useSessionStore.ts`, and `couple-connect-mobile/src/di/container.ts` (`NFR-006`)

**Checkpoint**: Mobile foundation builds cleanly with ESLint layer-boundary verification passing.

---

## Phase 5: Backend Foundation (Spring Boot 3.4.x, MongoDB NoSQL, Security)

**Purpose**: Establish layered Spring Boot backend, MongoDB `@Document` collections/indexes, `MongoConfig` auditing & partial unique active-couple index, JWT security filter chain, centralized RFC 7807 error handling, and Swagger/OpenAPI (`couple-connect-backend/`).

- [X] T015 Initialize Maven Spring Boot 3.4.x project pinned to Java 21 with Spring Web, Security, Data MongoDB, Validation, WebSocket, JJWT, Firebase Admin, Springdoc OpenAPI, ArchUnit, and Testcontainers MongoDB dependencies in `couple-connect-backend/pom.xml` (`NFR-005`, `NFR-006`)
- [X] T016 [P] Create local Docker Compose environment (`mongo:7`) in `docker-compose.yml` and Spring profiles in `couple-connect-backend/src/main/resources/application.yml`, `application-dev.yml`, `application-prod.yml` (`NFR-005`, `NFR-007`)
- [X] T017 Configure `MongoConfig` (`BeforeConvertCallback` auditing + partial unique multikey index `uq_couple_pairs_active_member`) and `@Indexed` / `@CompoundIndex` constraints on all 14 `@Document` collections per [data-model.md](file:///home/qhuy/Documents/Tools/couple-connect/specs/001-couple-connect-core/data-model.md)
- [X] T018 [P] Create `BaseAuditableEntity`, `HaversineUtil`, `TimezoneUtil`, and all MongoDB `@Document` entities (`UserEntity`, `CouplePairEntity`, `CoupleInvitationEntity`, `DeviceEntity`, `DevicePermissionEntity`, `LocationRecordEntity`, `GeofenceEntity`, `ScreenTimeRecordEntity`, `AppUsageRecordEntity`, `SleepScheduleEntity`, `ActivitySummaryEntity`, `NotificationEntity`, `RefreshTokenEntity`, `PasswordResetTokenEntity`) in `couple-connect-backend/src/main/java/com/coupleconnect/common/` and `couple-connect-backend/src/main/java/com/coupleconnect/entity/` (`NFR-006`)
- [X] T019 [P] Create Spring Data `MongoRepository` interfaces for all 14 documents in `couple-connect-backend/src/main/java/com/coupleconnect/repository/` (`NFR-006`)
- [X] T020 Implement JWT security filter chain (`JwtTokenProvider`, `JwtAuthenticationFilter`, `UserPrincipal`, BCrypt `PasswordEncoder` strength 12, `AuthRateLimitFilter`, `SecurityConfig`) and OpenAPI config in `couple-connect-backend/src/main/java/com/coupleconnect/security/` and `couple-connect-backend/src/main/java/com/coupleconnect/config/` (`FR-002`, `NFR-005`)
- [X] T021 Implement centralized `@RestControllerAdvice GlobalExceptionHandler` emitting RFC 7807 `ProblemDetail` (including `DuplicateKeyException` -> 409) and typed domain exceptions in `couple-connect-backend/src/main/java/com/coupleconnect/exception/` (`NFR-005`, `NFR-007`)
- [X] T022 Implement Testcontainers MongoDB base integration test verifying partial unique active-couple index & re-pairing and ArchUnit layered-architecture test in `couple-connect-backend/src/test/java/com/coupleconnect/IntegrationTestBase.java`, `MongoSchemaAndIndexIntegrationTest.java`, `CoupleConnectEndToEndIntegrationTest.java`, and `ArchitectureLayerTest.java` (`NFR-006`)

**Checkpoint**: Backend boots against MongoDB 7.0 (Testcontainers verified), Swagger UI compiles, and ArchUnit enforces layered boundaries.

---

## Phase 6: Business Implementation (Modules 1–8 Ordered by Priority)

### Phase 6.1: User Story 1 — Authentication & Account Lifecycle (Priority: P1) 🎯 MVP Core

**Goal**: Complete registration, login, rotating refresh tokens with reuse detection, logout, password reset, device registration, and profile management (`FR-001`–`FR-006`).
**Independent Test**: Register, login, refresh token, detect token reuse, reset password, update profile, register device, and logout end-to-end.

- [ ] T023 [P] [US1] Write backend unit & MockMvc security tests for register, login, refresh rotation/reuse revocation, logout, password reset, and profile update in `couple-connect-backend/src/test/java/com/coupleconnect/service/AuthServiceTest.java` and `controller/AuthControllerTest.java` (`FR-001`, `FR-002`, `FR-003`, `FR-004`, `FR-005`, `FR-006`)
- [ ] T024 [P] [US1] Write mobile domain & form validation tests for auth use cases and Zod schemas in `couple-connect-mobile/src/domain/usecases/auth/__tests__/AuthUseCases.test.ts` and `src/presentation/screens/auth/__tests__/LoginScreen.test.tsx` (`FR-001`, `FR-002`, `FR-003`, `FR-004`, `FR-005`, `FR-006`)
- [X] T025 [US1] Implement backend auth/user/device DTOs, `DomainDtoMapper`, `AuthService`, `UserService`, `DeviceService`, and controllers (`/api/v1/auth/*`, `/api/v1/users/me`, `/api/v1/users/me/password`, `/api/v1/devices/register`) in `couple-connect-backend/src/main/java/com/coupleconnect/` (`FR-001`, `FR-002`, `FR-003`, `FR-004`, `FR-006`; SMTP `FR-005` deferred in Personal 2-User Edition)
- [X] T026 [US1] Implement mobile `User`/`AuthSession` domain entities, repository interfaces, auth use cases, `AuthRepositoryImpl`, Zod DTOs, and `CoupleConnectApiClient` in `couple-connect-mobile/src/domain/`, `src/data/`, and `src/infrastructure/api/CoupleConnectApiClient.ts` (`FR-001`, `FR-002`, `FR-003`, `FR-004`, `FR-006`)
- [X] T027 [US1] Implement mobile `LoginScreen`, `RegisterScreen`, `ProfileEditScreen` (with in-app password change), and Expo Router routes in `couple-connect-mobile/src/presentation/screens/auth/`, `settings/ProfileEditScreen.tsx`, and `couple-connect-mobile/app/` (`FR-001`, `FR-002`, `FR-003`, `FR-004`, `FR-006`; `ForgotPasswordScreen` omitted per Personal 2-User Edition)

---

### Phase 6.2: User Story 2 — Mutual Couple Connection & Disconnection (Priority: P1)

**Goal**: Single-use 24h 8-char couple invite generation, explicit accept/reject, strict 1:1 pairing constraint, and instant disconnect (`FR-007`, `FR-008`, `FR-009`, `FR-010`, `FR-011`).
**Independent Test**: Pair two accounts, reject/expire codes, attempt duplicate pairing (`409`), and disconnect with immediate access & local cache termination.

- [ ] T028 [P] [US2] Write backend unit & PostgreSQL concurrency tests verifying 1:1 `couple_pairs` uniqueness trigger and invitation lifecycle in `couple-connect-backend/src/test/java/com/coupleconnect/service/CoupleServiceTest.java` and `CouplePairConcurrencyIT.java` (`FR-007`, `FR-008`, `FR-009`, `FR-010`, `FR-011`, `SC-006`)
- [ ] T029 [P] [US2] Write mobile pairing use case & screen tests in `couple-connect-mobile/src/domain/usecases/couple/__tests__/CoupleUseCases.test.ts` (`FR-007`, `FR-008`, `FR-009`, `FR-010`, `FR-011`)
- [X] T030 [US2] Implement backend `CoupleAuthorizationService`, `CoupleService`, DTOs (citing `data-model.md` `couple_invitations.invite_code`, `couple_invitations.target_email`, `couple_invitations.status`, `couple_invitations.expires_at`, `couple_pairs.user_a_id`, `couple_pairs.user_b_id`, `couple_pairs.status`), mappers, and `CoupleController` (`/api/v1/couples/invitations*`, `/api/v1/couples/me`) in `couple-connect-backend/src/main/java/com/coupleconnect/` (`FR-007`, `FR-008`, `FR-009`, `FR-010`, `FR-011`)
- [X] T031 [US2] Implement mobile `CouplePair`/`CoupleInvitation` domain, data repository, `CoupleConnectApiClient`, and `PairCoupleScreen` (generate/enter code, accept/reject, disconnect confirmation) in `couple-connect-mobile/src/` and `couple-connect-mobile/app/(onboarding)/pair-couple.tsx` (`FR-007`, `FR-008`, `FR-009`, `FR-010`, `FR-011`)

---

### Phase 6.3: User Story 3 — Privacy Controls, Consent & Data Rights (Priority: P1)

**Goal**: Independent revocable sharing toggles, OS permission tracking, prominent disclosures, personal JSON data export, and permanent account deletion (`FR-033`, `FR-034`, `FR-035`, `FR-036`).
**Independent Test**: Toggle Location and Screen Time off independently, verify partner read blocking `< 1s`, export personal JSON, and delete account permanently.

- [ ] T032 [P] [US3] Write backend security & privacy tests verifying independent toggle enforcement, JSON export scoping (no partner private records), and cascade account deletion in `couple-connect-backend/src/test/java/com/coupleconnect/service/PrivacyServiceTest.java` and `security/CoupleIsolationSecurityTest.java` (`FR-033`, `FR-034`, `FR-035`, `FR-036`, `SC-002`, `SC-006`)
- [ ] T033 [P] [US3] Write mobile tests for privacy toggles, OS permission mismatch warnings, and account deletion confirmation in `couple-connect-mobile/src/presentation/screens/settings/__tests__/PrivacySettingsScreen.test.tsx` (`FR-033`, `FR-034`, `FR-035`, `FR-036`)
- [X] T034 [US3] Implement backend `PrivacyService`, DTOs, mappers, and `PrivacyController` (`/api/v1/privacy/settings`, `/account`) with explicit MongoDB cascade deletion in `couple-connect-backend/src/main/java/com/coupleconnect/` (`FR-033`, `FR-034`, `FR-036`; JSON export `FR-035` deferred in Personal 2-User Edition)
- [X] T035 [US3] Implement mobile `PrivacyRepositoryImpl`, OS permission sync hook (`AppState` foreground re-check), and `PrivacySettingsScreen` (independent toggles, battery exemption & Usage Access helpers, permanent account deletion) in `couple-connect-mobile/src/` (`FR-033`, `FR-034`, `FR-036`; `FR-035` deferred in Personal 2-User Edition)

---

### Phase 6.4: User Story 4 — Adaptive Location Sharing, Map, History & Geofencing (Priority: P1)

**Goal**: Idempotent batch GPS upload, partner map with Haversine distance and freshness timestamps, date-filtered history, and circular geofences (`FR-012`, `FR-013`, `FR-014`, `FR-015`, `FR-016`, `FR-017`, `FR-018`).
**Independent Test**: Capture offline GPS batch, reconnect to verify deduplicated upload, view partner markers + distance + date history, and block partner read when Location sharing is disabled.

- [ ] T036 [P] [US4] Write backend tests for batch location deduplication (`client_record_id`), Haversine distance, date-filtered partner history, geofence CRUD/events, and sharing-disabled `403` in `couple-connect-backend/src/test/java/com/coupleconnect/service/LocationServiceTest.java` and `controller/LocationControllerTest.java` (`FR-014`, `FR-015`, `FR-016`, `FR-017`)
- [X] T037 [P] [US4] Write mobile tests for SQLite location queue & offline batch sync in `couple-connect-mobile/src/data/repositories/__tests__/LocationRepositoryImpl.test.ts` (`FR-013`, `FR-014`, `FR-015`, `SC-004`)
- [X] T038 [US4] Implement backend `LocationService`, `GeofenceService`, DTOs (citing `data-model.md` `location_records.client_record_id`, `location_records.latitude`, `location_records.longitude`, `location_records.accuracy_meters`, `location_records.battery_percent`, `location_records.source`, `geofences.label`, `geofences.latitude`, `geofences.longitude`, `geofences.radius_meters`), mappers, `LocationController`, and `GeofenceController` (`/api/v1/locations*`, `/api/v1/geofences*`) in `couple-connect-backend/src/main/java/com/coupleconnect/` (`FR-014`, `FR-015`, `FR-016`, `FR-017`)
- [X] T039 [US4] Implement mobile adaptive `Expo Location` / `TaskManager` foreground service + SQLite queue sync, `LocationRepositoryImpl`, and `MapScreen` (RN Maps dual markers, distance badge, date history picker, geofence manager, honest stale-GPS copy) in `couple-connect-mobile/src/` and `couple-connect-mobile/app/(tabs)/map.tsx` (`FR-012`, `FR-013`, `FR-014`, `FR-015`, `FR-016`, `FR-017`, `FR-018`)

---

### Phase 6.5: User Story 5 — Screen Time Collection & Reports (Priority: P1)

**Goal**: Production Kotlin `UsageEvents`/`UsageStatsManager` sync, daily/weekly/monthly screen time reports, top apps, and partner comparisons (`FR-019`, `FR-020`, `FR-021`, `FR-022`, `FR-023`).
**Independent Test**: Grant Usage Access, collect & sync daily app usage idempotently, and view daily timeline, weekly/monthly trends, and partner comparison.

- [ ] T040 [P] [US5] Write backend tests for idempotent `screen-time/sync`, daily/weekly/monthly aggregation, and `screenTimeSharingEnabled == false` enforcement in `couple-connect-backend/src/test/java/com/coupleconnect/service/ScreenTimeServiceTest.java` (`FR-021`, `FR-022`, `FR-023`)
- [X] T041 [P] [US5] Write mobile tests for `ScreenTimeNativeAdapter` + local SQLite cache upsert + backend sync in `couple-connect-mobile/src/data/repositories/__tests__/ScreenTimeRepositoryImpl.test.ts` (`FR-019`, `FR-020`, `FR-021`)
- [X] T042 [US5] Implement backend `ScreenTimeService`, DTOs (citing `data-model.md` `screen_time_records.local_date`, `screen_time_records.timezone`, `screen_time_records.total_foreground_ms`, `screen_time_records.telemetry_status`, `app_usage_records.package_name`, `app_usage_records.app_label`, `app_usage_records.foreground_ms`), mappers, and `ScreenTimeController` (`/api/v1/screen-time/*`) in `couple-connect-backend/src/main/java/com/coupleconnect/` (`FR-021`, `FR-022`, `FR-023`)
- [X] T043 [US5] Implement mobile `ScreenTimeNativeAdapter` (wrapping `modules/screen-time`), SQLite sync, `ScreenTimeRepositoryImpl`, and `ScreenTimeScreen` (daily/weekly/monthly tabs, top apps, partner comparison, Usage Access prompt) in `couple-connect-mobile/src/` and `couple-connect-mobile/app/(tabs)/screen-time.tsx` (`FR-019`, `FR-020`, `FR-021`, `FR-022`, `FR-023`)

---

### Phase 6.6: User Story 6 — Sleep Schedule & Nighttime Device Activity (Priority: P2)

**Goal**: Configurable expected bedtime/wake schedule and factual nighttime device activity reports (`expected_bedtime`, `post_bedtime_usage_ms`, `last_recorded_activity_at`, `telemetry_status`) with zero awake/asleep inference (`FR-024`, `FR-025`, `FR-026`, `FR-027`, `FR-028`).
**Independent Test**: Configure 23:00 bedtime, sync usage until 02:30, verify factual report & weekly comparison contain exact timestamps/durations and zero sleep-status claims.

- [ ] T044 [P] [US6] Write backend & mobile domain tests verifying cross-midnight bedtime calculations, `hide_app_names_in_nighttime` redaction, and absence of any awake/asleep inference strings in `couple-connect-backend/src/test/java/com/coupleconnect/service/ActivityServiceTest.java` and `couple-connect-mobile/src/domain/usecases/activity/__tests__/NighttimeCalculator.test.ts` (`FR-024`, `FR-025`, `FR-026`, `FR-027`, `FR-028`, `SC-003`)
- [X] T045 [US6] Implement backend `SleepScheduleService`, `ActivityService`, DTOs (citing `data-model.md` `sleep_schedules.expected_bedtime`, `sleep_schedules.expected_wake_time`, `sleep_schedules.timezone`, `sleep_schedules.reminder_minutes_before`, `app_usage_records.nighttime_ms`, `activity_summaries.post_bedtime_usage_ms`, `activity_summaries.telemetry_status`), mappers, and `ActivityController` (`/api/v1/activity/sleep-schedule`, `/daily`, `/nighttime`) in `couple-connect-backend/src/main/java/com/coupleconnect/` (`FR-024`, `FR-025`, `FR-026`, `FR-027`, `FR-028`)
- [X] T046 [US6] Implement mobile `SleepScheduleScreen` and `NighttimeScreen` (factual morning summary card, 7-day partner nighttime comparison, explicit `NO_RECORDED_USAGE` / `PERMISSION_REVOKED` / `OFFLINE_UNKNOWN` badges) in `couple-connect-mobile/src/` and `couple-connect-mobile/app/(tabs)/nighttime.tsx` (`FR-024`, `FR-025`, `FR-026`, `FR-027`, `FR-028`)

---

### Phase 6.7: User Story 7 — Couple Dashboard (Priority: P2)

**Goal**: Unified dashboard consolidating both partners' locations, distance, daily screen time, nighttime usage, top apps, `lastSyncAt`, and recent activities (`FR-029`–`FR-030`).
**Independent Test**: Load dashboard across paired, partially revoked, offline/stale, and unpaired states.

- [ ] T047 [P] [US7] Write backend & mobile tests for `CoupleDashboardService` permission masking and `DashboardScreen` state rendering in `couple-connect-backend/src/test/java/com/coupleconnect/service/CoupleDashboardServiceTest.java` and `couple-connect-mobile/src/presentation/screens/dashboard/__tests__/DashboardScreen.test.tsx` (`FR-029`, `FR-030`)
- [X] T048 [US7] Implement backend `CoupleDashboardService` and `DashboardController` (`GET /api/v1/dashboard`) in `couple-connect-backend/src/main/java/com/coupleconnect/` (`FR-029`, `FR-030`)
- [X] T049 [US7] Implement mobile `DashboardScreen` (location & distance card, screen-time summary card, nighttime activity card, top apps, per-device `lastSyncAt`, recent feed, pull-to-refresh) in `couple-connect-mobile/src/presentation/screens/dashboard/DashboardScreen.tsx` and `couple-connect-mobile/app/(tabs)/index.tsx` (`FR-029`, `FR-030`)

---

### Phase 6.8: User Story 8 — Geofence Alerts, Notifications & Retention Jobs (Priority: P2)

**Goal**: In-app notification inbox, category preferences, FCM push delivery, scheduled daily summaries/bedtime reminders, and data retention cleanup (`FR-031`, `FR-032`, `FR-037`).
**Independent Test**: Trigger invite, accept, permission-change, geofence transition, daily report, bedtime reminder, and retention purge jobs.

- [ ] T050 [P] [US8] Write backend tests for `NotificationService`, preference filtering, `BedtimeReminderJob`, `DailyActivityReportJob`, and `RetentionCleanupJob` (90d/365d cutoffs) in `couple-connect-backend/src/test/java/com/coupleconnect/service/NotificationServiceTest.java` and `common/RetentionCleanupJobTest.java` (`FR-031`, `FR-032`, `FR-037`)
- [ ] T051 [US8] Implement backend `NotificationDispatchService` (FCM + persistence), `NotificationController` (`/api/v1/notifications*`), `DailyActivityReportJob`, `BedtimeReminderJob`, and `RetentionCleanupJob` in `couple-connect-backend/src/main/java/com/coupleconnect/` (`FR-031`, `FR-032`, `FR-037`; done: `NotificationService`, `NotificationController`, `RetentionCleanupJob`; pending: optional FCM push, `DailyActivityReportJob`, `BedtimeReminderJob`)
- [X] T052 [US8] Implement mobile notification permission adapter, `NotificationsScreen` inbox, read-state mutation, and notification preferences UI in `couple-connect-mobile/src/infrastructure/notifications/`, `src/presentation/screens/notifications/`, and `couple-connect-mobile/app/notifications.tsx` (`FR-031`, `FR-032`)

---

## Phase 7: Integration, WebSocket, Security & Real-Device Testing

**Purpose**: Wire real-time STOMP WebSocket foreground updates, run full cross-couple security & E2E suites, and validate on physical Android hardware.

- [ ] T053 Implement backend `WebSocketConfig`, `WebSocketAuthChannelInterceptor`, and `StompEventPublisher` (enforcing JWT + active couple + sharing permissions per [websocket-events.md](file:///home/qhuy/Documents/Tools/couple-connect/specs/001-couple-connect-core/contracts/websocket-events.md)) plus STOMP security tests in `couple-connect-backend/src/main/java/com/coupleconnect/websocket/` and `src/test/java/com/coupleconnect/websocket/` (`FR-015`, `FR-031`, `SC-006`)
- [ ] T054 [P] Implement mobile `StompWebSocketClient` with exponential backoff and TanStack Query cache invalidation in `couple-connect-mobile/src/infrastructure/websocket/StompWebSocketClient.ts` (`FR-015`, `FR-031`)
- [ ] T055 Execute full backend Testcontainers & security isolation test suite (`mvn verify`), API latency / 200-record batch sync benchmark (`< 400 ms` p95 read, `< 1,000 ms` batch sync), and mobile Jest + RNTL suite (`npm test`) verifying coverage thresholds (`>= 85%` mobile domain/data, `>= 80%` backend service/security) (`NFR-004`, `SC-006`, `SC-007`)
- [ ] T056 Execute physical Android device verification checklist (`E2E-01` through `E2E-07`) across 2 real Android devices and record results in `specs/001-couple-connect-core/checklists/real-device-verification.md` (`NFR-002`, `SC-001`, `SC-002`, `SC-003`, `SC-004`, `SC-005`)

---

## Phase 8: Deployment, CI/CD & Polish

**Purpose**: Containerize backend, configure CI/CD, prepare Railway/Render & EAS Android AAB/APK builds, export Postman collection, and validate `quickstart.md`.

- [ ] T057 [P] Create multi-stage production `couple-connect-backend/Dockerfile`, Railway/Render deployment manifest (`render.yaml` / `railway.toml`), and `.env.example` templates (zero secrets committed) (`NFR-005`)
- [ ] T058 [P] Create GitHub Actions CI/CD workflows (backend Java 21 `mvn verify`, mobile `tsc --noEmit` + `eslint` + `jest`, Docker image build check) in `.github/workflows/backend-ci.yml` and `.github/workflows/mobile-ci.yml` (`NFR-006`)
- [ ] T059 [P] Configure EAS Build profiles (`development`, `preview` APK, `production` AAB) in `couple-connect-mobile/eas.json` and export Postman collection from `contracts/openapi.yaml` to `docs/postman/couple-connect.postman_collection.json` (`NFR-001`)
- [ ] T060 Run full `quickstart.md` clean-environment validation and final Spec Kit `/speckit-converge` check against `specs/001-couple-connect-core/` (`SC-001`–`SC-007`)

---

## Dependencies & Execution Order

- **Phase 3 (PoC)** runs first to de-risk Android native APIs & battery budget before large-scale scaffolding.
- **Phase 4 (Mobile Foundation)** and **Phase 5 (Backend Foundation)** can proceed in parallel once Phase 3 validates native module contracts.
- **Phase 6 (Business Modules)**:
  - `US1 (Auth)` -> blocks `US2`, `US3`, `US4`, `US5`, `US6`, `US7`, `US8`.
  - `US2 (Couple)` + `US3 (Privacy)` -> block partner-facing slices of `US4`, `US5`, `US6`, `US7`, `US8`.
  - `US4 (Location)` & `US5 (Screen Time)` can run in parallel after `US2` & `US3`.
  - `US6 (Sleep Activity)` depends on `US5` (`app_usage_records` sync).
  - `US7 (Dashboard)` & `US8 (Notifications)` integrate outputs from `US2`–`US6`.
- **Phase 7 (Integration & Real-Device Testing)** follows Phase 6 completion.
- **Phase 8 (Deployment & CI/CD)** finalizes production artifacts after Phase 7 verification.
