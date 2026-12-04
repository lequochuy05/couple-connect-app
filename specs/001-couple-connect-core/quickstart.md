# Quickstart & Validation Guide: Couple Connect

**Feature**: `001-couple-connect-core` | **Prerequisites for Phase 3+ Implementation**

## 1. Local Environment Prerequisites

1. **Java 21**: Ensure Maven uses OpenJDK 21 rather than JDK 25:
   ```bash
   export JAVA_HOME=/usr/lib/jvm/java-21-openjdk
   export PATH="$JAVA_HOME/bin:$PATH"
   java -version   # Should output OpenJDK 21.x
   mvn -version    # Should report Java version: 21.x
   ```
2. **Android SDK (`ANDROID_HOME`)**: Install Android SDK Platform 35, Build-Tools 35.0.0, and Platform-Tools (`adb`) before building the Expo Development Build in Phase 3:
   ```bash
   export ANDROID_HOME="$HOME/Android/Sdk"
   export PATH="$ANDROID_HOME/platform-tools:$ANDROID_HOME/cmdline-tools/latest/bin:$PATH"
   ```
3. **Docker & Node.js**: Docker 29+ (with Compose plugin) and Node.js 20+ (currently `v26.13.1` verified).

## 2. Database & Backend Validation (Post-Phase 5)

```bash
# Start local PostgreSQL 16 (and Mailpit for password reset emails)
docker compose up -d postgres mailpit

# Run backend tests (including Testcontainers integration & Flyway migrations)
cd couple-connect-backend
JAVA_HOME=/usr/lib/jvm/java-21-openjdk mvn test

# Start backend locally (Swagger UI at http://localhost:8080/swagger-ui.html)
JAVA_HOME=/usr/lib/jvm/java-21-openjdk mvn spring-boot:run -Dspring-boot.run.profiles=dev
```

## 3. Mobile Expo Development Build Validation (Post-Phase 3/4)

```bash
cd couple-connect-mobile
npm ci
npm run typecheck
npm run lint
npm test

# Build & install Android Development Build onto USB/ADB-connected physical Android device
npx expo prebuild --platform android
npx expo run:android
```

## 4. End-to-End Smoke Verification Sequence

1. Verify Swagger UI loads all endpoints from [contracts/openapi.yaml](file:///home/qhuy/Documents/Tools/couple-connect/specs/001-couple-connect-core/contracts/openapi.yaml).
2. Register two test accounts on two Android devices/emulators and pair via 8-char invite code.
3. Grant Usage Access and Location permissions via in-app consent flows; confirm `couple-connect-backend` stores `device_permissions` and syncs telemetry.
4. Toggle Location sharing off on Device A and confirm Device B's dashboard/map immediately displays `SHARING_DISABLED`.
