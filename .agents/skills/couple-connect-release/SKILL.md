---
name: couple-connect-release
description: >-
  Run full verification tests, refresh Expo typed routes, audit secrets/voice assets,
  bump version, push to GitHub, build the Android release APK, and publish a GitHub
  Release for OTA updates in Couple Connect. Use when the user asks to test, push,
  build an APK, or publish a new release.
---

# Couple Connect Verification & Release Runbook

## 1. Refresh Expo Typed Routes (When Adding `app/*.tsx`)
If a new route under `couple-connect-mobile/app/` causes `tsc --noEmit` to reject its path while Metro is not running, regenerate `.expo/types/router.d.ts` via `expo-router/build/typed-routes/generate`:
```bash
cd couple-connect-mobile && node -e "
const fs = require('fs'), path = require('path');
const { getTypedRoutesDeclarationFile } = require('expo-router/build/typed-routes/generate');
const appDir = path.resolve('app'); const keys = [];
function walk(d, r) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name), k = r ? r + '/' + e.name : './' + e.name;
    if (e.isDirectory()) walk(p, k);
    else if (/\.(ts|tsx|js|jsx)$/.test(e.name)) keys.push(k);
  }
}
walk(appDir, '');
const ctx = () => ({}); ctx.keys = () => keys; ctx.resolve = (k) => k; ctx.id = appDir;
fs.writeFileSync('.expo/types/router.d.ts', getTypedRoutesDeclarationFile(ctx));
"
```

## 2. Run All 3 Verification Suites
- **Backend** *(force JDK 21 — `~/.mavenrc` otherwise selects JDK 25 and breaks Mockito inline mocking)*:
  ```bash
  cd couple-connect-backend && MAVEN_SKIP_RC=true JAVA_HOME=/usr/lib/jvm/java-21-openjdk mvn test
  ```
- **Mobile**:
  ```bash
  cd couple-connect-mobile && npm run typecheck && npm run lint && npm test
  ```
- **Android Native (`:screen-time`)**:
  ```bash
  cd couple-connect-mobile/android && JAVA_HOME=/usr/lib/jvm/java-21-openjdk ANDROID_HOME=/home/qhuy/Android/Sdk ./gradlew :screen-time:testDebugUnitTest
  ```

## 3. Bump Version (Only When Releasing)
1. Check existing tags and releases first:
   ```bash
   git log -n 5 --oneline && gh release list -L 5
   ```
2. Pick the next unused `version` + `versionCode` and update **both**:
   - `couple-connect-mobile/app.config.ts` (`version`, `android.versionCode`)
   - `couple-connect-mobile/android/app/build.gradle` (`versionName`, `versionCode`)

## 4. Audit, Commit & Push (No Voice/Secret Leaks)
```bash
git add -A && git diff --cached --name-status
git diff --cached --name-status | grep -E '\.(m4a|aac)$|voice/|\.env|google-services\.json|\.keystore|\.apk|couple-connect-mobile/android/' || echo "AUDIT_CLEAN"
```
Only proceed once the audit output shows no added/modified `.m4a`/`.aac` files, secrets, or generated Android build files:
```bash
git commit -m "<conventional commit message> (v<version>)" && git tag -a v<version>+<code> -m "Couple Connect v<version> (Build <code>)" && git push origin main v<version>+<code>
```

## 5. Build Release APK & Publish GitHub Release
1. Confirm all custom voice `.m4a` files (`LOVE_PING_PRESETS.length + 2`, currently 19) exist in `couple-connect-mobile/android/app/src/main/res/raw/` (do NOT run `expo prebuild --clean`).
2. Build and copy APK:
   ```bash
   cd couple-connect-mobile/android && JAVA_HOME=/usr/lib/jvm/java-21-openjdk ANDROID_HOME=/home/qhuy/Android/Sdk ./gradlew assembleRelease
   cat app/build/outputs/apk/release/output-metadata.json
   cp app/build/outputs/apk/release/app-release.apk ../../couple-connect-v<version>.apk
   ```
   Confirm `output-metadata.json` matches the bumped `versionCode` and `versionName`.
3. Publish GitHub Release:
   ```bash
   gh release create v<version>+<code> couple-connect-v<version>.apk --title "Couple Connect v<version> (Build <code>)" --notes "<changelog>"
   gh release view v<version>+<code> --json url,tagName,name,assets
   ```
4. If backend APIs or DTOs changed, remind the user to pull/rebuild/restart the backend server alongside the new APK.
