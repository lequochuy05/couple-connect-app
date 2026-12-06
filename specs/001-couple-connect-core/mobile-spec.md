# Mobile Architecture Specification: Couple Connect

**Feature**: `001-couple-connect-core` | **App Root**: `couple-connect-mobile/` | **Platform**: Android (`minSdk 26`, `targetSdk 35`)

## 1. Strict 4-Layer Architecture & Import Rules

Dependency direction MUST strictly point inward:
`presentation/` -> `domain/` <- `data/` <- `infrastructure/` (wired via `di/`).

| Layer | Directory | Allowed Dependencies | Forbidden Dependencies |
| --- | --- | --- | --- |
| **Presentation** | `src/presentation/` (`screens/`, `components/`, `layouts/`, `navigation/`, `hooks/`, `stores/`) | `domain/` entities/usecases, `shared/`, React Native, Expo Router, NativeWind, Zustand, TanStack Query, React Hook Form, Reanimated, RN Maps | Direct `infrastructure/` (Axios, SQLite, SecureStore, NativeModules) or `data/` DTOs |
| **Domain** | `src/domain/` (`entities/`, `value-objects/`, `repositories/`, `usecases/`) | Pure TypeScript + `shared/errors`, `shared/types`, `shared/utils` | **ZERO** React, React Native, Expo, Axios, SQLite, Zod, Zustand, or Native imports |
| **Data** | `src/data/` (`dto/`, `repositories/`) | `domain/` interfaces/entities, `shared/`, Zod, `infrastructure/` adapters via DI | `presentation/` components/stores/hooks |
| **Infrastructure** | `src/infrastructure/` (`api/`, `database/`, `location/`, `screen-time/`, `notifications/`, `websocket/`, `native/`) | `data/` datasource interfaces, `shared/`, Expo/RN/Kotlin native bridges | `presentation/` screens/stores |
| **DI Container** | `src/di/` | Wires `infrastructure` -> `data` -> `domain` use cases exposed to `presentation/hooks` | Business logic |

ESLint `no-restricted-imports` rules MUST enforce these layer boundaries in CI.

## 2. Expo Router Navigation & Screen Inventory

- `app/(auth)/`: `login.tsx`, `register.tsx` (`forgot-password.tsx` deferred in personal 2-user release; authenticated password change lives in `profile.tsx`)
- `app/(onboarding)/`: `pair-couple.tsx` (OS permissions & consent controls integrated into `PrivacySettingsScreen` and `DashboardScreen`)
- `app/(tabs)/`:
  - `index.tsx` -> Couple Dashboard (`DashboardScreen`, including Anniversary milestone, 1-Tap Voice Love Pings, and Couple Mini-Games quick-launch)
  - `map.tsx` -> Live/Latest Partner Map, Distance, Location History & Geofences (`MapScreen`)
  - `screen-time.tsx` -> Daily/Weekly/Monthly Screen Time & Partner Comparison (`ScreenTimeScreen`)
  - `nighttime.tsx` -> Factual Nighttime Device Activity & Expected Bedtime Comparison (`NighttimeScreen`)
  - `settings.tsx` -> Privacy Toggles, OS Permission Inspector, Notifications, Account & Delete (`SettingsScreen`)
- Root stack routes:
  - `app/notifications.tsx` -> Notification Inbox (`NotificationsScreen`)
  - `app/profile.tsx` -> Edit Profile & Change Password (`ProfileEditScreen`)
  - `app/sleep-schedule.tsx` -> Sleep Schedule Configuration (`SleepScheduleScreen`)
  - `app/games.tsx` -> Couple Mini-Games: Caro 15×15 & Decision Wheel (`GamesScreen`)

Every screen MUST implement explicit `LoadingState`, `EmptyState`, `PermissionRequiredState`, `SharingDisabledState`, and `ErrorState` components wrapped in an error boundary.

## 3. State Management Boundaries

- **Zustand (`src/presentation/stores/`)**: Ephemeral UI state, auth session hydration flag, active user profile snapshot, and current OS permission snapshot. Never duplicates server query caches.
- **TanStack Query**: Server state (`dashboard`, `couple`, `locations/latest`, `locations/history`, `screen-time/*`, `activity/nighttime`, `notifications`, `privacy/settings`). WebSocket STOMP events invalidate matching query keys cleanly.
- **React Hook Form + Zod**: All user input forms (register, login, password reset, invite code, sleep schedule, geofence creation, profile update).

## 4. Kotlin Native Module (`modules/screen-time/android/`)

- **Exposed TypeScript Interface (`modules/screen-time/index.ts`)**:
  - Usage & Battery Permissions: `hasUsageAccessPermission()`, `openUsageAccessSettings()`, `collectUsageSummary(...)`, `getInstalledAppLabels(...)`, `isIgnoringBatteryOptimizations()`, `openBatteryOptimizationSettings()`, `getBatteryStatus()`
  - Voice Alarm & Foreground Alert Service: `startBedtimeAlarm(durationMs, soundKey?)`, `postInsistentBedtimeNotification(title, body, autoCancelMs, soundKey?)`, `stopBedtimeAlarm()`, `startPartnerAlertService(...)`, `stopPartnerAlertService()`, `markNotificationSeen(id)`, `getAlertServiceTokens()`
  - FCM & OTA APK Updater: `getFcmToken()`, `syncFcmAuthContext(...)`, `clearFcmAuthContext()`, `getInstalledAppVersion()`, `canInstallUnknownApps()`, `openUnknownAppSourcesSettings()`, `startApkDownload(apkUrl)`, `getApkDownloadProgress()`, `installDownloadedApk()`
  - Game Audio Synthesizer: `playGameSound(effect)` (`GameSoundHelper.kt`)
- **Android Manifest Permissions (`app.config.ts` / AndroidManifest)**:
  - `INTERNET`, `ACCESS_NETWORK_STATE`, `RECEIVE_BOOT_COMPLETED`, `POST_NOTIFICATIONS`
  - `ACCESS_COARSE_LOCATION`, `ACCESS_FINE_LOCATION`, `ACCESS_BACKGROUND_LOCATION`
  - `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_LOCATION`, `FOREGROUND_SERVICE_REMOTE_MESSAGING`
  - `USE_FULL_SCREEN_INTENT`, `WAKE_LOCK`, `VIBRATE`, `REQUEST_INSTALL_PACKAGES`
  - `PACKAGE_USAGE_STATS` (protected special access — never auto-granted; user guided to Settings)
  - **Explicitly Forbidden**: `BIND_ACCESSIBILITY_SERVICE`.

## 5. Offline SQLite Schema & Sync Engine (`src/infrastructure/database/`)

Local Expo SQLite database (`couple_connect.db`) tables:
1. `local_location_queue`: `client_record_id TEXT PK`, `device_id TEXT`, `latitude REAL`, `longitude REAL`, `accuracy_meters REAL`, `altitude_meters REAL`, `speed_mps REAL`, `battery_percent INTEGER`, `source TEXT`, `recorded_at TEXT`, `sync_status TEXT ('PENDING' | 'FAILED')`, `retry_count INTEGER`.
2. `local_screen_time_cache`: `local_date TEXT PK`, `payload_json TEXT`, `sync_status TEXT ('PENDING' | 'SYNCED')`, `collected_at TEXT`.
3. `local_kv_meta`: `key TEXT PK`, `value TEXT` (stores `last_usage_scan_utc_ms`, `device_installation_id`, `last_sync_at`).

Sync triggers: foreground resume, `WorkManager` / `Expo TaskManager` periodic background sync, network reconnect (`NetInfo`), and user pull-to-refresh. On logout or couple disconnection, partner-derived caches are wiped immediately; on account deletion, all local tables are dropped.

## 6. Approved Design System & UI Tokens (Clean + Hồng phấn)

Locked UI direction selected by user (`2026-12-04`): **Clean + Hồng phấn**:

- **Visual Face (`Clean`)**:
  - Primary & grouped screens: `#fdf8fa` (`--background`) soft blush-tinted canvas with `#ffffff` (`--surface`) cards, `1px` borders (`#f1d4e1`), and `rounded-[20px]` corners.
  - Highlighted sections (`PairCouple`, `Nighttime` morning summary, `Geofences`, `ChangePassword`): `#fdf2f8` (`--primary-tint`) blush highlight cards.
  - Dashboard Hero Distance Card & Nighttime Hero Card: warm plum-rose `#3b1d2e` (`--hero-bg`) with `#ffffff` typography and pastel pink `#f472b6` (`--hero-accent`) highlights.
- **Brand Accent (`Hồng phấn`)**:
  - `--primary: #db2777` (primary CTA fill; `4.6:1` WCAG AA contrast with `#ffffff` text)
  - `--primary-hover: #be185d`
  - `--primary-soft: #f472b6` (pastel pink chart bars, progress fills, hero icons)
  - `--primary-foreground: #ffffff`
  - `--primary-light: #fce7f3` (soft blush chips, active tab segments, invite code cards)
  - `--primary-tint: #fdf2f8`
  - `--primary-soft-text: #9d174d` (`7.5:1` AAA contrast on `#fce7f3`)
- **Semantic & Neutral Tokens**:
  - `--foreground: #2a1f26`, `--muted: #75626d`, `--border: #f6e4ec`, `--border-strong: #f1d4e1`, `--secondary: #f8eaf0`
  - `--danger: #be123c`, `--danger-bg: #fff1f2`
  - `--success: #007a55`, `--success-bg: #ecfdf5`
  - `--warning: #b45309`, `--warning-bg: #fffbeb`
- **Typography, Layout & Touch Standards**:
  - Font family: `Inter` (Vietnamese character set); `tabular-nums` on durations, distances, and timestamps.
  - Scale: Screen titles `26–28px` bold; Section titles `18px` semibold; Body/List labels `15–16px`; Secondary metadata `12–13px`; Bottom tab labels `11px`.
  - Touch targets: minimum `46–48dp` across all buttons (`rounded-2xl`), inputs, switches, and segmented tabs.
  - Navigation: 5-tab bar (`Trang chủ`, `Bản đồ`, `Screen Time`, `Ban đêm`, `Cài đặt`) with `#db2777` active tint and `#75626d` inactive tint.

