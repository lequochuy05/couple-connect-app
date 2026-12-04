# Implementation Plan: Couple Connect Core Platform

**Branch**: `001-couple-connect-core` | **Date**: 2026-12-04 | **Spec**: [spec.md](file:///home/qhuy/Documents/Tools/couple-connect/specs/001-couple-connect-core/spec.md)

**Input**: Feature specification from `/specs/001-couple-connect-core/spec.md`

## Summary

Couple Connect is an Android-only mobile platform and Java 21 / Spring Boot 3.x backend enabling two consenting connected partners to voluntarily share adaptive GPS coordinates, location history, geofence events, Android `UsageStatsManager`/`UsageEvents` daily and nighttime phone usage statistics, and routine notifications. Both `couple-connect-mobile/` and `couple-connect-backend/` strictly enforce **Layered Architecture**, explicit mutual consent, immediate permission revocation, and factual-only nighttime reporting (never inferring awake/asleep state).

## Technical Context

**Mobile Language/Runtime**: TypeScript (strict mode) on React Native + Expo Development Build (Expo SDK 52+), Kotlin (Android native modules in `modules/screen-time/android/`), Android `minSdkVersion` 26 (Android 8.0), `targetSdkVersion` 35 (Android 15)
**Mobile Primary Dependencies**: Expo Router, Zustand, TanStack Query, Axios, React Hook Form, Zod, NativeWind, React Native Reanimated, React Native Maps, Expo Location, Expo Task Manager, Expo SQLite, Expo Secure Store, Expo Notifications, custom Kotlin Native Module (`UsageStatsManager`, `UsageEvents`, `FusedLocationProviderClient`, `WorkManager`, `GeofencingClient`, Foreground Service)
**Backend Language/Version**: Java 21 (Eclipse Temurin / OpenJDK 21), Maven 3.9+
**Backend Primary Dependencies**: Spring Boot 3.4.x, Spring Security, Spring Data MongoDB, Spring Validation, Spring WebSocket (STOMP), JJWT, MongoDB 7 / MongoDB Atlas, Firebase Admin SDK (FCM, optional), Springdoc OpenAPI (Swagger UI); Redis & SMTP mail deferred from MVP
**Storage**: MongoDB 7 / MongoDB Atlas (`uuid-representation: standard`, auto-indexed collections, partial unique index for active 1:1 couple enforcement), Expo SQLite (mobile offline queue & local cache), Expo Secure Store (mobile JWT/refresh tokens)
**Testing**: Mobile: Jest + React Native Testing Library + Kotlin JUnit/Robolectric; Backend: JUnit 5 + Mockito + Spring Security Test + MockMvc + Testcontainers MongoDB + ArchUnit; E2E & Physical Android Device Verification
**Target Platform**: Android smartphones and tablets/foldables (`minSdk 26`, `targetSdk 35`); containerized Linux backend (Docker / Railway or Render)
**Project Type**: Mobile + Backend REST/WebSocket API (`couple-connect-mobile/` + `couple-connect-backend/`)
**Performance Goals**: `< 400 ms` p95 on authenticated dashboard/report queries; `< 1,000 ms` on 200-record batch sync; `< 5%` 24-hour battery impact on physical Android hardware
**Constraints**: Android-only; Expo Go excluded; `AccessibilityService` forbidden; zero awake/asleep inference; strict 1:1 couple isolation; offline sync resilience up to 7 days
**Scale/Scope**: Initial production target up to 10,000–50,000 couples (single/horizontally-scaled stateless REST instances, 90-day raw telemetry retention, 365-day summary retention)

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-evaluated post-Phase 1 design.*

| Principle | Gate Requirement | Status | Verification Evidence |
| --- | --- | --- | --- |
| I. Spec-Driven Governance | Spec Kit artifacts under `.specify/` and `specs/` are single source of truth; no parallel docs | PASS | All architecture, DB, API, mobile, backend, security, and test specs live under `specs/001-couple-connect-core/` |
| II. Strict Layered Architecture | Mobile 4-layer (`presentation/`, `domain/`, `data/`, `infrastructure/`) with pure `domain/`; Backend (`config/`, `controller/`, `service/`, `repository/`, `entity/`, `dto/`, `mapper/`, `security/`, `exception/`, `websocket/`, `common/`) with no entity exposure or controller logic | PASS | Enforced in Project Structure below, [mobile-spec.md](file:///home/qhuy/Documents/Tools/couple-connect/specs/001-couple-connect-core/mobile-spec.md), and [backend-spec.md](file:///home/qhuy/Documents/Tools/couple-connect/specs/001-couple-connect-core/backend-spec.md) |
| III. Explicit Consent & Ethical Telemetry | Mutual opt-in, independent revocable toggles, sanctioned Android APIs only, no `AccessibilityService`, no sleep inference | PASS | Enforced in [spec.md](file:///home/qhuy/Documents/Tools/couple-connect/specs/001-couple-connect-core/spec.md), [data-model.md](file:///home/qhuy/Documents/Tools/couple-connect/specs/001-couple-connect-core/data-model.md), and [openapi.yaml](file:///home/qhuy/Documents/Tools/couple-connect/specs/001-couple-connect-core/contracts/openapi.yaml) |
| IV. Android Native & Battery Stewardship | Expo Dev Build + Kotlin, adaptive GPS, visible foreground service, honest background states, SQLite queue | PASS | Designed in [research.md](file:///home/qhuy/Documents/Tools/couple-connect/specs/001-couple-connect-core/research.md) and [mobile-spec.md](file:///home/qhuy/Documents/Tools/couple-connect/specs/001-couple-connect-core/mobile-spec.md) |
| V. Security & Code Quality | Zero-trust couple isolation, BCrypt/JJWT, no hardcoded secrets, strict TS/Zod, Bean Validation, Flyway | PASS | Specified in [security-spec.md](file:///home/qhuy/Documents/Tools/couple-connect/specs/001-couple-connect-core/security-spec.md) and [backend-spec.md](file:///home/qhuy/Documents/Tools/couple-connect/specs/001-couple-connect-core/backend-spec.md) |
| VI. Verification & Real-Device Testing | Automated unit/integration/security tests + mandatory real Android hardware verification | PASS | Specified in [testing-strategy.md](file:///home/qhuy/Documents/Tools/couple-connect/specs/001-couple-connect-core/testing-strategy.md) |

*Post-Design Re-Check*: Confirmed zero constitution violations across `data-model.md`, `contracts/`, `mobile-spec.md`, `backend-spec.md`, `security-spec.md`, and `testing-strategy.md`.

## Project Structure

### Documentation (this feature)

```text
specs/001-couple-connect-core/
├── spec.md                       # Product requirements, stories US1–US8, clarifications
├── checklists/
│   └── requirements.md           # Specification quality checklist
├── plan.md                       # This file (architecture & execution plan)
├── research.md                   # Android feasibility, Kotlin native module & DB/cache decisions
├── data-model.md                 # PostgreSQL ERD, constraints, indexes, Flyway plan, retention
├── contracts/
│   ├── openapi.yaml              # OpenAPI 3.1 REST API contract
│   └── websocket-events.md       # STOMP WebSocket channel & payload contract
├── mobile-spec.md                # Mobile 4-layer architecture, DI, SQLite & Kotlin bridge spec
├── backend-spec.md               # Backend layered design, security filter chain, jobs & FCM
├── security-spec.md              # Threat model, couple isolation matrix, token & Play compliance
├── testing-strategy.md           # Automated test pyramid + real Android device test matrix
├── quickstart.md                 # Environment setup & validation runbook
└── tasks.md                      # Actionable dependency-ordered implementation tasks
```

### Source Code (repository root — created only after Phase 0–2 approval)

```text
couple-connect/
├── .specify/                     # Spec Kit metadata, templates, scripts, constitution
├── .agents/skills/               # Spec Kit Antigravity skills
├── specs/001-couple-connect-core/# Single source of truth specifications
├── docker-compose.yml            # Local PostgreSQL (+ optional Mailpit/Redis profiles)
├── .github/workflows/            # CI/CD pipelines (backend Maven + mobile Jest/TS + EAS)
├── docs/                         # Only deployment/runbook links pointing to Spec Kit or Postman export
│   └── postman/                  # Postman collection exported from openapi.yaml
├── couple-connect-mobile/
│   ├── app/                      # Expo Router route entrypoints (thin wrappers delegating to presentation/screens)
│   ├── assets/                   # Fonts, icons, splash, notification icon
│   ├── modules/
│   │   └── screen-time/
│   │       ├── index.ts          # TypeScript Expo Modules API wrapper
│   │       └── android/          # Kotlin native module (UsageStatsManager, UsageEvents, permissions, WorkManager)
│   └── src/
│       ├── presentation/
│       │   ├── screens/          # Screen components (Auth, Pairing, Dashboard, Map, ScreenTime, Nighttime, Notifications, Privacy)
│       │   ├── components/       # Reusable UI primitives & state views (loading, empty, permission-required, error boundary)
│       │   ├── layouts/          # Responsive screen shells for 360dp phones to tablets
│       │   ├── navigation/       # Navigation guards, route helpers, deep links
│       │   ├── hooks/            # Presentation hooks / ViewModels orchestrating domain use cases & TanStack Query
│       │   └── stores/           # Zustand UI & session-state stores
│       ├── domain/               # Pure TypeScript ONLY (zero React Native / Expo / Axios / SQLite imports)
│       │   ├── entities/         # User, CouplePair, LocationPoint, ScreenTimeSummary, NighttimeReport, Geofence, Notification
│       │   ├── value-objects/    # Coordinates, DistanceMeters, LocalDateRange, BedtimeWindow, TelemetryStatus
│       │   ├── repositories/     # Pure TS repository interfaces
│       │   └── usecases/         # Auth, Couple, Location, ScreenTime, Nighttime, Dashboard, Privacy use cases
│       ├── data/
│       │   ├── repositories/     # Repository implementations coordinating remote & local datasources
│       │   ├── datasources/      # Remote & local datasource interfaces/adapters
│       │   ├── dto/              # API & SQLite DTOs + Zod runtime validators
│       │   └── mappers/          # Explicit DTO <-> Domain Entity mappers
│       ├── infrastructure/
│       │   ├── api/              # Axios client, JWT refresh interceptor, endpoint clients
│       │   ├── database/         # Expo SQLite schema, migrations, offline sync queue store
│       │   ├── location/         # Expo Location, TaskManager background handler, Geofencing integration
│       │   ├── screen-time/      # Bridge adapter to modules/screen-time Kotlin native module
│       │   ├── notifications/    # Expo Notifications + FCM token registration
│       │   ├── websocket/        # STOMP WebSocket client + reconnect manager
│       │   └── native/           # SecureStore wrapper, app-state listener, battery optimization helper
│       ├── shared/
│       │   ├── constants/        # Error codes, interval presets, telemetry status labels
│       │   ├── types/            # Shared utility types
│       │   ├── utils/            # Haversine helper, timezone/date formatters (pure TS)
│       │   ├── errors/           # Typed DomainError & ApiError hierarchy
│       │   └── config/           # Env schema validation
│       └── di/                   # Composition root wiring repositories, datasources, use cases
└── couple-connect-backend/
    ├── pom.xml
    ├── Dockerfile
    └── src/
        ├── main/
        │   ├── java/com/coupleconnect/
        │   │   ├── config/       # SecurityConfig, MongoConfig, OpenApiConfig, WebSocketConfig, FirebaseConfig, ClockConfig
        │   │   ├── controller/   # Thin REST controllers (auth, couple, location, screentime, activity, dashboard, notification, privacy, device, user)
        │   │   ├── service/      # Business logic services + CoupleAuthorizationService
        │   │   ├── repository/   # Spring Data MongoDB repositories
        │   │   ├── entity/       # MongoDB @Document classes (never exposed directly in API responses)
        │   │   ├── dto/
        │   │   │   ├── request/  # Validated request records/classes
        │   │   │   └── response/ # Explicit API response records/classes
        │   │   ├── mapper/       # Explicit mapper (Document <-> DTO)
        │   │   ├── security/     # JwtTokenProvider, JwtAuthenticationFilter, UserPrincipal, rate-limit filter
        │   │   ├── exception/    # GlobalExceptionHandler (RFC 7807 ProblemDetail) & domain exceptions
        │   │   ├── websocket/    # STOMP channel interceptor (JWT + couple verification) & event publisher
        │   │   └── common/       # BaseAuditableEntity, HaversineUtil, TimezoneUtil, scheduled retention tasks
        │   └── resources/
        │       ├── application.yml
        │       ├── application-dev.yml
        │       └── application-prod.yml
        └── test/java/com/coupleconnect/ # JUnit 5 + MockMvc + Testcontainers MongoDB + ArchUnit tests
```

**Structure Decision**: Strict dual-repository-folder layout (`couple-connect-mobile/` + `couple-connect-backend/`) inside the monorepo root, adhering identically to Master Prompt Sections 4.1–4.3.

## Key Architectural & Trade-Off Decisions

1. **PostGIS Excluded from MVP**: Couple Connect queries latest partner coordinates, single-user date-range histories (indexed by `(user_id, recorded_at DESC)`), and point-to-point partner distance (Haversine formula in `common/HaversineUtil.java` and mobile `shared/utils/`). Client-side OS `GeofencingClient` monitors circular fences on-device. Adding PostGIS creates unnecessary container/managed-DB operational friction without current spatial-join queries. *Revisit trigger*: if future features require multi-user polygon queries or spatial clustering across thousands of points per query.
2. **Redis Deferred from MVP**: Token validation uses stateless JWTs; refresh tokens are stored hashed in PostgreSQL (`refresh_tokens`); WebSocket uses Spring's `SimpleBroker` for single-instance Railway/Render deployment; per-IP auth rate limiting uses an in-memory Bucket4j/caffeine cache behind a replaceable interface. *Revisit trigger*: scaling backend beyond 1 instance (requires Redis STOMP broker relay or Pub/Sub + distributed rate limiting).
3. **Kotlin `UsageEvents` First, `UsageStatsManager.queryUsageStats` Cross-Check**: Android's pre-aggregated `queryUsageStats(INTERVAL_DAILY, ...)` buckets suffer from OEM rollover quirks and imprecise midnight boundaries. Reconstructing foreground intervals from `UsageEvents` (`MOVE_TO_FOREGROUND` / `ACTIVITY_RESUMED` -> `MOVE_TO_BACKGROUND` / `ACTIVITY_PAUSED` / `ACTIVITY_STOPPED`) yields accurate midnight-split durations and exact `lastRecordedActivityAt` timestamps for Module 5.

## Phased Delivery Roadmap (Post-Approval)

- **Phase 3 (Technical PoC)**: Standalone Kotlin Expo module proving `UsageEvents`/`UsageStatsManager` accuracy, foreground/background GPS + Foreground Service + `GeofencingClient`, runtime permission UX, and 24h battery drain measurement on a physical Android device.
- **Phase 4 (Mobile Foundation)**: Expo Dev Build setup, strict TS + ESLint layer-boundary rules, Expo Router navigation, DI composition root, NativeWind design system, SQLite offline sync queue, Axios JWT refresh client.
- **Phase 5 (Backend Foundation)**: Spring Boot 3.4.x + Java 21 project, Docker Compose PostgreSQL 16, Flyway `V1`–`V6` migrations, Spring Security + JWT filter, `GlobalExceptionHandler`, OpenAPI/Swagger, Testcontainers harness.
- **Phase 6 (Business Implementation)**: Vertical slices within strict layers ordered by spec priority: US1 Auth -> US2 Couple Connection -> US3 Privacy & Consent -> US4 Location & Geofencing -> US5 Screen Time -> US6 Sleep Activity -> US7 Couple Dashboard -> US8 Notifications.
- **Phase 7 (Integration & Testing)**: Mobile–backend E2E, STOMP WebSocket live updates, FCM push delivery, cross-couple security penetration tests, physical Android device matrix & battery verification.
- **Phase 8 (Deployment)**: Multi-stage backend Dockerfile, production Compose / Railway/Render manifests, GitHub Actions CI/CD, EAS Android APK/AAB build profile, Postman collection, deployment runbook.

## Technical Risks & Mitigations

| Risk | Impact | Mitigation |
| --- | --- | --- |
| OEM aggressive battery killing (Xiaomi/Samsung/Oppo) stops background location/sync | High | Adaptive intervals, visible foreground service for active tracking, WorkManager periodic fallback, `dontkillmyapp`/OEM battery-exemption guidance UI, honest stale-sync indicators |
| Google Play review rejection for `ACCESS_BACKGROUND_LOCATION` or `PACKAGE_USAGE_STATS` | High | Prominent in-app disclosure modal prior to OS dialog, strict voluntary couple-only UX copy, zero AccessibilityService usage, privacy policy & data deletion inside app |
| Local Maven defaults to JDK 25 (`JAVA_HOME` unset) while Spring Boot targets Java 21 | Medium | Pin `<java.version>21</java.version>` in `pom.xml`, enforce `JAVA_HOME=/usr/lib/jvm/java-21-openjdk` in `quickstart.md` & CI |
| `ANDROID_HOME` unset on developer machine | Medium | Document Android SDK CLI / Android Studio setup in `quickstart.md` prior to Phase 3 PoC build |
| `UsageEvents` buffer eviction (~7 days) on offline devices | Medium | Hourly/6-hour WorkManager local extraction into SQLite so data survives OS eviction until network upload |

## Complexity Tracking

No Constitution violations require exception tracking. All architectural choices satisfy Constitution Principles I–VI directly.
