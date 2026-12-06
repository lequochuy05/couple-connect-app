# Feature Specification: Couple Connect Core Platform

**Feature Branch**: `001-couple-connect-core`

**Created**: 2026-12-04

**Status**: Clarified Draft (Ready for Architecture & Implementation Planning)

**Input**: User description: "Couple Connect – Together, Even When Apart: An Android application for two consenting connected partners to voluntarily share GPS location, location history, daily phone usage statistics, nighttime device activity, and shared routine notifications with explicit privacy controls."

## Overview & Actors

Couple Connect enables two consenting adults on Android devices to pair into an exclusive 1:1 relationship and voluntarily share location and phone-usage statistics with full transparency and revocable permissions.

### Actors

- **Unpaired User**: An authenticated user who does not currently have an active couple connection and may generate, send, accept, or reject an invitation.
- **Primary User (Sharer)**: An authenticated user in an active couple pair who configures sharing toggles, device permissions, geofences, and expected sleep schedules, and whose device collects and uploads authorized telemetry.
- **Connected Partner (Viewer)**: The second authenticated user in the same active couple pair who views shared locations, location history, screen time reports, nighttime device usage, and routine notifications permitted by the Primary User.
- **Android Device OS & System Services**: The host Android operating system governing runtime location permissions, Usage Access special app access, foreground service visibility, Doze mode, and OS-retained usage event windows.

## Clarifications

### Session 2026-12-04

*(Feasibility & requirement clarifications resolved with explicit industry-standard defaults; each default may be adjusted during the Phase 0–2 specification approval gate before implementation.)*

- Q: What minimum and target Android SDK levels should Couple Connect support? -> A: Minimum Android 8.0 (API 26) and Target Android 15 (API 35) to cover modern Google Play requirements and reliable `UsageStatsManager` / `NotificationChannel` / `WorkManager` / `FusedLocationProviderClient` behavior.
- Q: How many active couple relationships may a user hold simultaneously, and what happens to historical data upon disconnection? -> A: A user may hold at most one `ACTIVE` couple pair at any time; upon disconnection, both partners immediately lose read access to each other's data, local partner caches are cleared, and each user retains only their own historical records until deleted or aged out by retention policy.
- Q: What format and lifetime apply to couple invitations? -> A: Invitations use an 8-character uppercase alphanumeric code (plus optional recipient email targeting), expire after 24 hours, are single-use, and require explicit acceptance before establishing an `ACTIVE` pair.
- Q: How should daily and nighttime usage boundaries handle partners in different timezones or sessions spanning midnight? -> A: All telemetry timestamps are stored in UTC alongside the originating device/user IANA timezone; daily totals, timelines, and nighttime windows are computed in the sharer's configured local timezone, and usage sessions crossing midnight or a bedtime boundary are split accurately at the boundary timestamp.
- Q: How should password reset, data export, and data retention work in v1? -> A: Password reset uses a time-limited (15-minute), single-use verification token sent via email; data export provides a structured JSON archive containing only the requesting user's own account, consent history, locations, screen-time, sleep schedules, and summaries; raw granular location and per-app usage records are retained for 90 days and daily/nighttime summaries for 365 days (with immediate full purge upon account deletion).
- Q: What are the adaptive location update targets and background honesty constraints? -> A: Updates adapt by motion/app state (high accuracy when foreground/moving, reduced frequency when stationary, and deferred batching during OS Doze/offline states); continuous sub-minute real-time tracking is never promised when Android background/OEM battery restrictions limit execution, and a persistent user-visible notification is displayed whenever background tracking runs.

### Session 2026-12-04 (Personal 2-User Scope Refinement & MongoDB Migration)

- Q: Should the project run on a cloud database or SQLite-only, and which optional endpoints can be streamlined for a personal 2-user deployment? -> A: Use **MongoDB (NoSQL)** via Spring Data MongoDB (`MONGODB_URI` for MongoDB Atlas M0 free tier or local Docker `mongo:7`) + **Spring Boot** + **Mobile Expo SQLite offline queue** (SQLite alone cannot sync telemetry between two separate phones). Defer SMTP email password reset (`FR-005`) and JSON archive export (`FR-035`) for this personal 2-user release; provide authenticated in-app password change (`PUT /api/v1/users/me/password`) instead, and keep FCM push optional (`FCM_ENABLED=false` safe fallback to in-app notifications).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Authentication & Account Lifecycle (Priority: P1)

An individual can register an account, sign in securely, maintain an active session across app restarts via refresh tokens, reset a forgotten password, manage their display profile, and sign out safely.

**Why this priority**: Every capability in Couple Connect requires verified user identity, ownership isolation, and secure session credentials.

**Independent Test**: Can be fully tested by registering a new account, signing in, updating profile fields, refreshing an expired session, resetting the password, and signing out without needing a partner or telemetry data.

**Acceptance Scenarios**:

1. **Given** an unregistered user on the registration screen, **When** they submit a valid email, display name, and password meeting complexity rules, **Then** their account is created, authenticated session tokens are issued, and they land on the unpaired home state.
2. **Given** an existing user with expired short-lived credentials, **When** the app performs a protected action using a valid refresh token, **Then** a new token pair is issued transparently and the previous refresh token is invalidated.
3. **Given** a signed-in user, **When** they trigger logout or submit a valid password reset token, **Then** active refresh tokens for that session (or all sessions on password reset) are revoked and protected endpoints reject old credentials.

---

### User Story 2 - Mutual Couple Connection & Disconnection (Priority: P1)

Two unpaired users can connect via an explicit invitation code and mutual acceptance to form a strict 1:1 couple relationship, and either partner can disconnect at any time.

**Why this priority**: Couple pairing establishes the trust boundary required before any location or screen-time data can be shared.

**Independent Test**: Can be fully tested with two accounts: User A generates/sends an invite, User B accepts or rejects it, both verify connected status, and either user disconnects to verify immediate access termination.

**Acceptance Scenarios**:

1. **Given** an unpaired User A, **When** User A generates a couple invitation (or targets User B by email), **Then** a single-use 8-character code valid for 24 hours is created and User B receives an invitation notification if targeted.
2. **Given** a pending invitation and unpaired User B, **When** User B explicitly accepts the invitation, **Then** an `ACTIVE` couple pair is created between User A and User B, both users receive confirmation, and no third user can pair with either of them while the pair is active.
3. **Given** a pending invitation, **When** User B rejects it or it expires after 24 hours, **Then** no relationship is formed and the code cannot be reused.
4. **Given** an `ACTIVE` couple pair, **When** either partner confirms disconnection, **Then** the relationship ends immediately, both partners lose access to each other's shared telemetry and dashboard, and cached partner data on the devices is purged.

---

### User Story 3 - Privacy Controls, Consent & Data Rights (Priority: P1)

Each connected partner can explicitly grant or revoke Location sharing and Screen Time sharing independently, inspect active device permissions, export their personal data, or delete their account permanently.

**Why this priority**: Voluntary explicit consent and immediate revocability are core ethical and Play-Store compliance requirements.

**Independent Test**: Can be fully tested by toggling Location and Screen Time sharing off/on independently, verifying partner API/UI views block revoked categories immediately, exporting personal data, and deleting an account.

**Acceptance Scenarios**:

1. **Given** a newly paired User A, **When** pairing completes, **Then** Location sharing and Screen Time sharing start in an explicit user-controlled state where sharing requires both user toggle activation and the corresponding Android OS permission.
2. **Given** User A has Screen Time sharing enabled and Location sharing enabled, **When** User A toggles Location sharing off, **Then** User B immediately sees that Location sharing is disabled by User A, cannot read User A's current or historical locations, and continues to view Screen Time normally.
3. **Given** any authenticated user, **When** they request a personal data export or confirm permanent account deletion, **Then** export returns only their own records in JSON format, and deletion immediately revokes tokens, severs any active couple pair, and removes personal records.

---

### User Story 4 - Adaptive Location Sharing, Map & History (Priority: P1)

A connected user with Location sharing enabled shares periodic GPS coordinates with their partner, views both partners on an interactive map with distance and freshness timestamps, and browses date-filtered location history.

**Why this priority**: Mutual location visibility and history are primary value propositions of Couple Connect.

**Independent Test**: Can be fully tested by enabling location permission and sharing on two devices/emulators, uploading coordinates, verifying map markers, distance calculation, freshness timestamps, and date-filtered history, including offline queuing.

**Acceptance Scenarios**:

1. **Given** both partners have Location sharing enabled and valid coordinates, **When** User B opens the Map view, **Then** both partners' markers, straight-line distance between them, and each marker's `lastUpdatedAt` timestamp are displayed.
2. **Given** User A has recorded coordinates over multiple days, **When** User B selects a specific date in Location History (while User A's location sharing is enabled), **Then** User B sees User A's chronological route/points for that date within the retention window.
3. **Given** User A's device loses network connectivity or enters stationary/Doze state, **When** location samples are captured within Android OS allowances, **Then** samples are queued locally and batch-uploaded upon reconnection without losing order or duplicating records, while UI honestly displays the last sync/location timestamp instead of claiming live tracking.

---

### User Story 5 - Screen Time Collection & Reports (Priority: P1)

A connected user who explicitly grants Android Usage Access collects accurate daily app usage summaries from OS-supported APIs, syncs them to the backend, and lets both partners compare daily, weekly, and monthly phone usage.

**Why this priority**: Shared daily phone usage awareness is the second core pillar of the product.

**Independent Test**: Can be fully tested by granting Usage Access on an Android device, recording foreground app sessions via `UsageEvents`/`UsageStatsManager`, syncing daily/app records, and verifying daily timeline, top apps, weekly/monthly reports, and partner comparison.

**Acceptance Scenarios**:

1. **Given** User A has not granted Android Usage Access permission, **When** Screen Time collection initializes, **Then** the app clearly explains why Usage Access is needed, opens the system Usage Access settings screen, records an `unavailable / permission_required` state, and never uses Accessibility services or workarounds.
2. **Given** User A has granted Usage Access and enabled Screen Time sharing, **When** foreground usage is collected and synced, **Then** User A and User B can view total daily usage duration, top used applications, hourly/daily usage timeline, weekly/monthly aggregates, and side-by-side partner comparison.
3. **Given** an application or system component is not exposed by Android's Usage Stats APIs, **When** usage is aggregated, **Then** only OS-exposed package usage is reported and uncollectable data is never fabricated.

---

### User Story 6 - Sleep Schedule & Nighttime Device Activity (Priority: P2)

Each user can define an expected bedtime and wake schedule so both partners can view factual nighttime device usage reports (usage after expected bedtime and last recorded app usage) without ever inferring whether the user is awake or asleep.

**Why this priority**: Directly supports the flagship routine-transparency scenario (e.g., expected bedtime 11:00 PM vs recorded app usage until 2:30 AM) while enforcing strict factual reporting.

**Independent Test**: Can be fully tested by configuring an expected bedtime (e.g., 23:00–07:00), syncing app usage events occurring at 01:15–02:30, and verifying the nighttime report displays expected bedtime, post-bedtime duration, last recorded application usage timestamp, and weekly comparison without any "awake/asleep" label.

**Acceptance Scenarios**:

1. **Given** User A configures an expected bedtime of 23:00 (user local timezone) and uses applications until 02:30, **When** User B views the Morning / Nighttime Activity report, **Then** the report displays `Expected bedtime: 23:00`, `Recorded usage after expected bedtime: <duration>`, and `Last recorded application usage: 02:30` alongside the top nighttime apps.
2. **Given** User A has no recorded app usage after 23:00 because the phone was off, offline, or Usage Access was revoked, **When** User B views the report, **Then** the UI states `No recorded application usage` or `Usage data unavailable` (with reason) and NEVER states "Asleep" or "Awake".
3. **Given** seven days of nighttime activity records, **When** either partner opens Weekly Nighttime Comparison, **Then** daily post-bedtime usage trends and last-recorded-usage timestamps are compared clearly for both partners.

---

### User Story 7 - Couple Dashboard (Priority: P2)

Connected partners have a single unified dashboard summarizing both users' shared locations, distance apart, daily screen time, nighttime device usage, most-used apps, last synchronization times, and recent shared activities.

**Why this priority**: Provides the everyday at-a-glance experience uniting location, screen time, nighttime stats, and sync freshness.

**Independent Test**: Can be fully tested by loading the dashboard under four states: both sharing, one category revoked, offline/stale sync, and unpaired empty state.

**Acceptance Scenarios**:

1. **Given** an active couple with both Location and Screen Time sharing enabled, **When** a partner opens the Dashboard, **Then** all summary cards render current partner distance, both users' daily screen time, nighttime usage since expected bedtime, top 3–5 apps, `lastSyncAt` per device, and recent activity feed.
2. **Given** one partner has disabled Location sharing or revoked OS Usage Access, **When** the Dashboard loads, **Then** only permitted cards show data while revoked/unavailable cards render clear, non-error informational placeholders indicating the sharing or permission state.

---

### User Story 8 - Geofencing & Activity Notifications (Priority: P2)

Users receive timely push and in-app notifications for couple invitations, invitation acceptance, location sharing updates, geofence arrivals/departures, permission changes, daily activity summaries, bedtime reminders, and synchronization errors.

**Why this priority**: Keeps partners informed asynchronously without requiring constant app opening, while reinforcing transparency whenever permissions change.

**Independent Test**: Can be fully tested by triggering each notification event (invite, accept, toggle permission off, geofence transition, scheduled daily summary/bedtime reminder, sync failure) and verifying notification delivery, in-app notification center listing, and read state.

**Acceptance Scenarios**:

1. **Given** User A changes a sharing toggle or revokes OS Usage Access/Location permission, **When** the state change is synced, **Then** User B receives a transparent permission-change notification and an entry is logged in notifications.
2. **Given** User A configures a named geofence zone (e.g., Home or Work) with partner arrival/departure alerts enabled while Location sharing is on, **When** the device crosses the geofence boundary, **Then** the partner receives an arrival/departure notification respecting cooldown/debouncing rules.
3. **Given** a user sets a bedtime reminder or enables daily activity summary notifications, **When** the scheduled time arrives or a repeated background sync fails, **Then** the user receives the appropriate actionable notification.

---

### Edge Cases

- **OS Permission Revoked Mid-Session**: If a user revokes Location or Usage Access in Android System Settings while sharing is toggled on, the mobile app detects the OS revocation on resume/worker run, updates `device_permissions` to `REVOKED`, stops collection immediately, queues a permission-state update to the backend, and surfaces a re-grant prompt to the user.
- **Partner Disconnects While Device Is Offline**: The offline device continues queuing local telemetry until reconnection; upon the next API/sync call, the backend returns `403 / COUPLE_INACTIVE`, causing the mobile app to stop partner sync, purge cached partner views, and return to the unpaired state.
- **Midnight Rollover & Cross-Timezone Couples**: If Partner A is in `Asia/Ho_Chi_Minh` (UTC+7) and Partner B is in `America/Los_Angeles` (UTC-8), each user's daily screen time and nighttime window are anchored to that user's own IANA timezone; usage sessions spanning `00:00` or bedtime are split across boundaries so daily totals never exceed 24 hours.
- **Android 7-Day `UsageEvents` Window**: Because Android's system `UsageEvents` buffer typically retains ~7–10 days, the mobile app persists collected daily/app summaries in local SQLite before OS eviction and uploads idempotently.
- **Device Reboot & Doze Mode**: On device reboot (`BOOT_COMPLETED`), `WorkManager` periodic sync and registered `GeofencingClient` fences are re-registered if sharing permissions remain granted; offline records are flushed with exponential backoff when connectivity resumes.
- **Concurrent Invitation Acceptance / Self-Invite**: A user cannot accept their own invitation, cannot accept an expired/already-used code, and a database uniqueness constraint prevents race conditions from creating two active pairs for the same user.
- **Multi-Device Limitation**: If a user logs into a new Android device, `devices` distinguishes active devices by `deviceInstallationId` and clearly indicates which device last synced telemetry (`deviceId` on records).

## Requirements *(mandatory)*

### Functional Requirements

#### Authentication & Account (Module 1)

- **FR-001**: System MUST allow new users to register with unique email, password (min 8 characters, complexity enforced), display name, and initial IANA timezone.
- **FR-002**: System MUST authenticate users with email and password, issuing a short-lived JWT access token and a rotating refresh token stored securely on the device.
- **FR-003**: System MUST support token refresh with refresh-token rotation and reuse detection (revoking the token family on reuse).
- **FR-004**: System MUST allow authenticated users to log out, invalidating the active refresh token and clearing local cached user/partner telemetry.
- **FR-005**: System MUST support password reset via a time-limited (15-minute), single-use verification token, revoking all existing refresh tokens upon successful reset.
- **FR-006**: System MUST allow authenticated users to view and update their profile (display name, avatar URL/identifier, timezone).

#### Couple Connection (Module 2)

- **FR-007**: System MUST allow an unpaired user to generate a single-use 8-character alphanumeric invitation code valid for 24 hours, optionally addressed to a partner's email.
- **FR-008**: System MUST allow an unpaired user to accept or reject a valid pending invitation not created by themselves, requiring explicit confirmation from the accepting user.
- **FR-009**: System MUST enforce a strict 1:1 pairing invariant: a user MUST belong to at most one `ACTIVE` couple pair at any moment.
- **FR-010**: System MUST allow either partner in an active pair to view current pair metadata (partner profile, paired timestamp, sharing statuses) and to disconnect the relationship at any time.
- **FR-011**: System MUST immediately revoke partner cross-read access and notify the partner when a couple pair is disconnected.

#### Location Tracking & Geofencing (Module 3)

- **FR-012**: Mobile app MUST request foreground location permission first and only request background location (`ACCESS_BACKGROUND_LOCATION`) after explicit user rationale and consent, never bypassing OS dialogs.
- **FR-013**: Mobile app MUST collect GPS coordinates using adaptive update intervals based on motion/foreground state to conserve battery and display a persistent user-visible Android foreground service notification whenever background tracking is active.
- **FR-014**: Mobile app MUST persist captured location samples locally in SQLite and batch-upload them idempotently to the backend when network is available.
- **FR-015**: System MUST allow a connected partner (when Location sharing is enabled) to view the latest shared location of both users on a map, each marker's `lastUpdatedAt` timestamp, and the calculated straight-line (Haversine) distance between partners.
- **FR-016**: System MUST allow a connected partner (when Location sharing is enabled) to query and visualize location history filtered by local date within the 90-day retention window.
- **FR-017**: System MUST allow users to create, list, toggle, and delete named circular geofence zones (latitude, longitude, radius meters) and notify the connected partner on verified entry/exit transitions when Location sharing is enabled.
- **FR-018**: System MUST transparently indicate stale or unavailable location states caused by Doze mode, connectivity loss, or disabled sharing, and MUST NOT claim uninterrupted real-time GPS under OS restrictions.

#### Screen Time Tracking (Module 4)

- **FR-019**: Mobile app MUST check Android Usage Access (`PACKAGE_USAGE_STATS`) status and guide users explicitly to Android System Settings to grant permission; Accessibility services MUST NEVER be used.
- **FR-020**: Kotlin native module MUST reconstruct accurate foreground application usage durations and session intervals from `UsageEvents` (cross-checked with `UsageStatsManager`), split sessions across midnight boundaries, and report only packages exposed by Android APIs.
- **FR-021**: Mobile app MUST store collected daily/app usage records locally in SQLite and synchronize them idempotently to the backend via background work and manual pull-to-refresh.
- **FR-022**: System MUST provide daily total screen time, per-application usage duration, most-used applications ranking, daily usage timeline (hourly buckets), weekly reports, and monthly reports.
- **FR-023**: System MUST provide side-by-side daily and weekly screen time comparisons between connected partners when both have Screen Time sharing enabled (or partial view indicating when one partner's sharing is disabled/unavailable).

#### Sleep Activity & Nighttime Usage (Module 5)

- **FR-024**: System MUST allow each user to configure an expected sleep schedule (expected bedtime `HH:mm`, expected wake time `HH:mm`, active days or daily schedule, and IANA timezone).
- **FR-025**: System MUST compute nighttime activity metrics from recorded application usage occurring between expected bedtime and expected wake time (handling cross-midnight spans), including total post-bedtime usage duration, `lastRecordedActivityAt`, and top nighttime applications.
- **FR-026**: System MUST explicitly distinguish and label `expected_bedtime`, `recorded_app_usage_duration`, `last_recorded_activity_at`, and `telemetry_status` (`AVAILABLE`, `NO_RECORDED_USAGE`, `PERMISSION_REVOKED`, `SHARING_DISABLED`, `OFFLINE_UNKNOWN`).
- **FR-027**: System MUST NEVER infer, state, or display whether a user is "awake" or "asleep" based on phone usage or inactivity.
- **FR-028**: System MUST provide daily nighttime reports and 7-day weekly nighttime activity comparisons between partners (respecting Screen Time sharing permissions).

#### Couple Dashboard (Module 6)

- **FR-029**: System MUST provide a unified Couple Dashboard endpoint and screen displaying: both partners' latest shared locations (if permitted), distance between partners, daily screen time totals, nighttime device usage summaries, most-used apps, per-device `lastSyncAt`, and recent shared activities.
- **FR-030**: Dashboard MUST handle loading, unpaired empty, partner-revoked, OS-permission-missing, and offline/stale-sync states gracefully without crashing or displaying misleading zeroes.

#### Notifications (Module 7)

- **FR-031**: System MUST create and deliver push notifications (via FCM) and persistent in-app notification records for: couple invitation received, invitation accepted/rejected, couple disconnected, location sharing state/updates, geofence entry/exit, sharing permission or OS permission changes, daily activity summary ready, bedtime reminder, and synchronization failure alerts.
- **FR-032**: System MUST allow users to list notifications, mark notifications as read, and configure per-category notification preferences.

#### Privacy, Security & Data Lifecycle (Module 8)

- **FR-033**: System MUST store independent per-user sharing controls (`locationSharingEnabled`, `screenTimeSharingEnabled`, `nighttimeActivitySharingEnabled` or unified Screen Time toggle covering app & nighttime stats, `geofenceAlertsEnabled`) and enforce them server-side on every partner read and WebSocket broadcast. *(Clarified default: Location sharing and Screen Time sharing are the two primary independent toggles; nighttime activity derives from Screen Time and follows the Screen Time toggle plus an optional sub-toggle to hide app names while sharing total/last-activity timestamps — see Clarifications & Data Model).*
- **FR-034**: System MUST record and track per-device OS permission states (`LOCATION_FOREGROUND`, `LOCATION_BACKGROUND`, `USAGE_ACCESS`, `NOTIFICATIONS`) and notify the partner when sharing toggles or critical OS permissions change.
- **FR-035**: System MUST provide a personal data export endpoint generating a downloadable JSON archive of the authenticated user's own data (never exposing a partner's private raw records).
- **FR-036**: System MUST provide permanent account deletion that immediately revokes sessions, terminates any active couple pair, deletes user-owned personal data, and notifies the partner of disconnection without retaining deleted user telemetry.
- **FR-037**: Backend MUST enforce a configurable data retention purge job (90 days for granular `location_records` and `app_usage_records`; 365 days for `screen_time_records`, `activity_summaries`, and read `notifications`).

#### Couple Engagement, Alarms, Mini-Games & OTA Updates (Module 9 — Added v0.3.0–v0.3.3)

- **FR-038 (Anniversary & Battery Telemetry)**: System MUST allow an active couple to set/update `relationshipStartedAt` (`PUT /api/v1/couples/me/anniversary`) for milestone tracking on Dashboard, and allow devices to upload battery telemetry (`PUT /api/v1/devices/telemetry`) broadcast via `PARTNER_BATTERY_UPDATE`.
- **FR-039 (Interactive Voice Nudges & Love Pings)**: Connected partners MUST be able to trigger high-priority 1-touch voice alerts (`POST /api/v1/notifications/bedtime-nudge`, `POST /api/v1/notifications/wakeup-call`, `POST /api/v1/notifications/love-ping`) delivered via FCM and WebSocket (`PARTNER_NOTIFICATION`) and played through Android alarm/notification channels (`BedtimeAlarmHelper`, `AlarmAlertActivity`).
- **FR-040 (Realtime Couple Mini-Games & Sound Effects)**: Active couples MUST be able to play **Cờ Caro 15×15** (`/api/v1/games/caro`, `/caro/move`, `/caro/reset`) and **Decision Wheel** (`/api/v1/games/wheel`, `/wheel/spin`) synchronized via `CARO_GAME_UPDATE` and `DECISION_WHEEL_UPDATE` WebSocket events, with toggleable native Android game sound synthesis (`GameSoundHelper`).
- **FR-041 (In-App OTA Version Check & APK Installer)**: Backend MUST expose `GET /api/v1/app/version` (public) returning latest release metadata, and the Android app MUST support checking for updates (`AppUpdateModal`) and downloading/installing release APKs via `ApkUpdateHelper` (`REQUEST_INSTALL_PACKAGES`).
- **FR-042 (Authenticated Password Change)**: Authenticated users MUST be able to change their password in-app via `PUT /api/v1/users/me/password` (Profile Edit screen `/profile`), revoking existing refresh tokens on change (`FR-005` email reset remains deferred for the personal 2-user release).

### Non-Functional Requirements

- **NFR-001 (Platform & Screen Support)**: Mobile application MUST target Android only (`minSdkVersion` 26 / Android 8.0, `targetSdkVersion` 35 / Android 15) and adapt cleanly across small phones (360dp width), standard phones, large phones, and tablets/foldables.
- **NFR-002 (Battery Stewardship)**: Adaptive background location and periodic WorkManager usage sync MUST consume less than 5% additional battery per 24 hours under typical daily usage on physical Android devices.
- **NFR-003 (Offline Resilience)**: Mobile client MUST persist unsent location and screen-time batches in SQLite and survive app termination, network loss, and device reboot without data loss for up to 7 days of offline telemetry.
- **NFR-004 (API Latency)**: Authenticated dashboard and report read endpoints MUST respond in under 400 ms at p95 under normal load; batch sync endpoints MUST process up to 200 records in under 1,000 ms.
- **NFR-005 (Security)**: All transport MUST use TLS in production; passwords MUST use adaptive hashing (BCrypt strength >= 12); JWTs MUST use asymmetric or >=256-bit HMAC secrets injected via environment variables; zero secrets in source code.
- **NFR-006 (Strict Layering)**: Mobile and backend codebases MUST pass automated architecture/lint rules confirming zero infrastructure/UI imports in mobile `domain/` and zero JPA entities returned from backend controllers.
- **NFR-007 (Observability)**: Backend MUST emit structured JSON logs with correlation/request IDs and health checks while redacting tokens, passwords, and raw GPS coordinates from info-level logs.

### Key Entities

- **User**: Registered individual with email, password hash, display name, timezone, account status, and timestamps.
- **CouplePair**: Exclusive 1:1 relationship linking two users (`ACTIVE` or `DISCONNECTED`), tracking initiation, activation timestamp, and disconnection timestamp.
- **CoupleInvitation**: Single-use, 24-hour expiring invitation code linking an inviter to an optional target email or open code (`PENDING`, `ACCEPTED`, `REJECTED`, `EXPIRED`, `CANCELLED`).
- **Device**: Registered Android installation belonging to a user (manufacturer, model, OS version, app version, FCM token, last sync timestamp).
- **DevicePermission**: Current OS permission state and user sharing-toggle preferences per user/device (`locationSharingEnabled`, `screenTimeSharingEnabled`, OS permission statuses, updated timestamps).
- **LocationRecord**: Timestamped GPS coordinate (latitude, longitude, accuracy, optional speed/altitude, battery level, source) captured by a user's device.
- **Geofence**: User-defined circular geographic zone (label, center coordinates, radius, alert settings) monitored by the device.
- **ScreenTimeRecord**: Daily aggregate screen time for a user on a local calendar date (total foreground duration, unlock/session count if available, telemetry status, last sync timestamp).
- **AppUsageRecord**: Per-application usage summary or bucketed session for a user/date/package (package name, app label, category if available, duration ms, last used timestamp).
- **SleepSchedule**: User's configured expected bedtime (`HH:mm`), expected wake time (`HH:mm`), timezone, and bedtime reminder preferences.
- **ActivitySummary**: Daily combined factual summary linking a user's local date, expected bedtime, post-bedtime recorded usage duration, last recorded application activity timestamp, total screen time, and explicit `telemetryStatus`.
- **Notification**: Delivered or queued user alert (type, title, body, metadata payload, read status, delivery channel).
- **RefreshToken** & **PasswordResetToken**: Server-managed hashed security tokens supporting rotation/reuse detection (`PasswordResetToken` collection/cleanup retained for future `FR-005` recovery, currently deferred).
- **CaroGame** & **DecisionWheel**: Per-couple persistent mini-game states (`caro_games`, `decision_wheels`) tracking 15×15 board cells, scores, round numbers, wheel options, and last spin results.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Two new users can register, pair via invitation code, grant permissions, and see each other's initial shared dashboard within 3 minutes on first setup.
- **SC-002**: Revoking Location or Screen Time sharing takes effect on the backend immediately (100% of subsequent partner requests for the revoked category are denied within < 1 second of toggle persistence).
- **SC-003**: Nighttime device activity reports accurately reflect OS-recorded `UsageEvents` within ±1 minute of actual foreground app exit timestamps across midnight boundaries, with 0 instances of awake/asleep inference labels anywhere in the UI or API.
- **SC-004**: Offline telemetry recorded across a 24-hour connectivity outage synchronizes completely without duplicate records once connectivity is restored.
- **SC-005**: Physical Android device testing confirms background location + hourly screen-time sync adds < 5% battery drain over a 24-hour normal-use period.
- **SC-006**: Security and isolation test suites verify 0 cross-couple data leaks (unauthorized users and disconnected ex-partners receive `403 Forbidden` or `404` across 100% of partner-scoped endpoints).
- **SC-007**: Automated test suites achieve >= 85% line coverage on mobile `domain/` and `data/` layers and >= 80% line coverage on backend `service/` and `security/` layers with 0 skipped assertions.

## Assumptions

- Both partners use Android devices running Android 8.0 (API 26) or newer with Google Play Services available for `FusedLocationProviderClient`, `GeofencingClient`, and FCM.
- Each user primarily carries one active Android phone at a time; multi-device aggregation is supported by tracking `deviceId` without attempting cross-device deduplication of simultaneous app usage.
- Email delivery for password reset tokens uses an external SMTP or transactional email provider configured via environment variables (with a local mail-catcher like Mailpit/log adapter in development).
- Google Maps API key (Android SDK) and Firebase project credentials (`google-services.json` / FCM service account JSON) are provided at deployment/build time via environment secrets, never committed to Git.
- Application categorization (e.g., Social, Video, Productivity) relies on Android's `ApplicationInfo.category` (API 26+) where exposed by the OS, falling back to `OTHER` when unspecified.
