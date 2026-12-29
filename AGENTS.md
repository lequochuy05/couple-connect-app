# Couple Connect — Project Rules

## Git, Voice Assets & Release Safety
- Never stage, commit, or push `.m4a`/`.aac` voice files (`voice/`, `di_ngu.m4a`, `thuc_day.m4a`, `ping_*.m4a`), secrets (`.env`, `google-services.json`, `*.keystore`), `*.apk`, or `couple-connect-mobile/android/` to GitHub.
- Never run `expo prebuild --clean` without preserving all custom `.m4a` voice files (currently 19: `di_ngu.m4a`, `thuc_day.m4a`, and 17 `ping_*.m4a`) in `couple-connect-mobile/android/app/src/main/res/raw/`.
- Do not run `git push`, build APKs, or create GitHub Releases unless the user explicitly asks in the current request.
- Always check `git log -n 5 --oneline` and `gh release list -L 5` before bumping `version`/`versionCode` so OTA tags never collide with an existing release.

## UI Preview Workflow
- When asked to preview, explore, or redesign a screen's UI, build/update a standalone interactive HTML preview first (in the conversation artifact directory) and do NOT modify `.tsx`/`.ts` source files until the user explicitly approves.

## Architecture & Domain Invariants
- **Backend (ArchUnit)**: Controllers must not depend on entities or repositories; repositories must not depend on services or controllers; mappers must not depend on repositories, services, or controllers (`ArchitectureLayerTest`).
- **Mobile (ESLint & TS)**: `src/domain/**/*.ts` must stay pure TypeScript; `src/presentation/**/*.{ts,tsx}` must not import `infrastructure`, `data`, `axios`, `expo-sqlite`, or `expo-secure-store`. Respect `noUncheckedIndexedAccess` in `tsconfig.json`.
- **Android Native Unit Testability**: Keep Android framework objects like `Handler(Looper.getMainLooper())` lazily initialized (`by lazy`) in helper objects (e.g., `BedtimeAlarmHelper`) so plain JVM unit tests run without Robolectric.
- **Native Background Sync & Auth Token Safety**: Place all custom Android native code, Manifest entries (`CoupleConnectBootReceiver`, services), and Gradle dependencies inside `couple-connect-mobile/modules/screen-time/android/` (never only in gitignored `android/`). Route Android token refresh through `NativeSyncAuthStore.refreshTokensLocked` to prevent JS/Kotlin `REFRESH_TOKEN_REUSED` races; NEVER clear tokens or expire sessions on network errors, timeouts, or 5xx — only on explicit `401`/`403`.
- **Android Native Compatibility & Testability**: Keep `NativeBackgroundSyncWorker` and `CoupleConnectBootReceiver` `public` (not `internal`), guard boot receivers with `UserManager.isUserUnlocked`, use `PeriodicWorkRequest.Builder`/`OneTimeWorkRequest.Builder` (no `work-runtime-ktx` or `setExpedited` without `getForegroundInfo`), pass `Map<String, Any?>` to Expo `AsyncFunction` when >8 params, and keep `testImplementation "org.json:json:20230227"` alongside lazy `Handler`s so JVM unit tests run without Robolectric.
- **Voice Audio & System Volume Sync**: Route voice playback via `USAGE_MEDIA` (`CONTENT_TYPE_SPEECH`) and notification channels via `USAGE_NOTIFICATION` with `setBypassDnd(false)` and `PlaybackPolicy` checks (Silent, Vibrate, DND, zero volume). Do not revert to `USAGE_ALARM` or `bypassDnd = true` unless explicitly requested.
- **Cross-Midnight Sleep Tracking**: Compute sleep nights continuously from `expectedBedtime(D-1) -> expectedWakeTime(D)` instead of splitting at calendar `00:00`. Never overwrite nighttime `lastRecordedActivityAt` with daytime app usage (`nighttimeMs == 0`).
