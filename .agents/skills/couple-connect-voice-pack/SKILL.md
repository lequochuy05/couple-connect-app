---
name: couple-connect-voice-pack
description: >-
  Add, replace, audit, and test custom Love Ping or alarm voice clips from voice/
  into Couple Connect's Android res/raw/ assets and TypeScript/Kotlin registries.
  Use when the user asks to add, update, rename, or sync voice clips or sound presets.
---

# Couple Connect Voice Pack Runbook

## 1. Diff `voice/` Against `res/raw/` by Checksum
Never rely on filenames alone — compare SHA-256 hashes between `voice/` and `couple-connect-mobile/android/app/src/main/res/raw/`:
```bash
sha256sum voice/* && echo "--- res/raw ---" && sha256sum couple-connect-mobile/android/app/src/main/res/raw/*
```
List which files already exist in `res/raw/` (keep untouched unless requested) and which files are new/changed.

## 2. Confirm Labels & Intent With the User Before Editing
For every new or modified clip, ask the user:
- Exact display label (Vietnamese wording/casing)
- Action: **add** a new button, **replace** an existing Love Ping clip, or **replace** `di_ngu.m4a`/`thuc_day.m4a`
- Whether to build an APK and publish a GitHub Release afterward (do not push/release unless asked).

## 3. Probe Codecs & Durations, Convert `.aac` → `.m4a`
Check every new/replacement file with `ffprobe`:
```bash
for f in voice/*; do
  echo "=== $(basename "$f") ==="
  ffprobe -v error -show_entries format=format_name,duration -show_entries stream=codec_name,sample_rate,channels -of compact "$f"
done
```
- Copy `.m4a` files directly into `couple-connect-mobile/android/app/src/main/res/raw/ping_<key>.m4a` (lowercase `a-z0-9_` only for Android raw resources).
- Convert `.aac` (or non-M4A) files to clean MP4/AAC 44.1 kHz faststart `.m4a`:
  ```bash
  ffmpeg -y -v error -i "voice/<input>.aac" -c:a aac -b:a 128k -ar 44100 -movflags +faststart "couple-connect-mobile/android/app/src/main/res/raw/ping_<key>.m4a"
  ```
- Note any clip longer than **20 seconds** (e.g., `ping_xuan_den.m4a` at ~26s) so its playback timeout can be extended (`duration + ~2s` buffer) instead of cutting off mid-clip.

## 4. Update All Voice Registries Consistently
Keep these 5 files in lockstep:
1. `couple-connect-mobile/src/domain/value-objects/LovePingPresets.ts`: add to `LovePingSoundKey`, `LOVE_PING_PRESETS`, and `resolveLovePingSoundKey`.
2. `couple-connect-mobile/modules/screen-time/index.ts`: add to `AlarmSoundKey`.
3. `couple-connect-mobile/modules/screen-time/android/src/main/java/expo/modules/screentime/BedtimeAlarmHelper.kt`: add to `LOVE_PING_SOUND_KEYS`, `resolveLovePingSoundKey`, and `resolveLovePingDurationMs` (for clips >20s).
4. `couple-connect-mobile/src/infrastructure/notifications/NotificationPermissionAdapter.ts`: update `defaultDurationMs` in `resolveAlarmSpec` for clips >20s.
5. Verify `CoupleConnectFirebaseMessagingService.kt` and `PartnerAlertForegroundService.kt` pass `BedtimeAlarmHelper.resolveLovePingDurationMs(soundKey)`.

### Collision-Safe Matching Order
In both TS and Kotlin `resolveLovePingSoundKey`, always place **more specific phrases before substrings**:
- `love cục dàng` before `cục dàng`
- `love kít thúi` before `cục kít thúi`
- Preserve legacy aliases when replacing labels (e.g., `moaz (ly)`, `moaz (huy)`, `cho cắn cái`).

## 5. Update & Run Tests
- `couple-connect-mobile/src/domain/value-objects/__tests__/LovePingPresets.test.ts`: assert exact `LOVE_PING_PRESETS` length, every preset label, collision pairs, legacy aliases, and fallback.
- `couple-connect-mobile/modules/screen-time/android/src/test/java/expo/modules/screentime/BedtimeAlarmHelperTest.kt`: mirror the same cases plus duration assertions for >20s clips.
- Verify:
  ```bash
  cd couple-connect-mobile && npm run typecheck && npm run lint && npm test
  cd android && JAVA_HOME=/usr/lib/jvm/java-21-openjdk ANDROID_HOME=/home/qhuy/Android/Sdk ./gradlew :screen-time:testDebugUnitTest
  ```

## 6. Release (Only If Requested)
Follow the `couple-connect-release` skill. Double-check that zero `.m4a`, `.aac`, or `voice/` files are staged before committing.
