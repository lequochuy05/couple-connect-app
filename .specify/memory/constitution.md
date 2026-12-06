<!--
Sync Impact Report
- Version change: template (unratified) -> 1.0.0 (Initial Ratification)
- Modified principles:
  - [PRINCIPLE_1_NAME] -> I. Specification-Driven Governance (NON-NEGOTIABLE)
  - [PRINCIPLE_2_NAME] -> II. Strict Layered Architecture (NON-NEGOTIABLE)
  - [PRINCIPLE_3_NAME] -> III. Explicit Consent, Privacy & Ethical Telemetry (NON-NEGOTIABLE)
  - [PRINCIPLE_4_NAME] -> IV. Android-Only Native Pragmatism & Battery Stewardship
  - [PRINCIPLE_5_NAME] -> V. Security, Data Isolation & Code Quality Discipline
  - Added: VI. Verification, Testing & Real-Device Validation
- Added sections:
  - Security & Privacy Non-Negotiables
  - Development Workflow & Quality Gates
- Removed sections: None
- Follow-up TODOs: None
-->
# Couple Connect Constitution

## Core Principles

### I. Specification-Driven Governance (NON-NEGOTIABLE)

GitHub Spec Kit artifacts under `.specify/` and `specs/` MUST serve as the single source of truth for all product requirements, architectural decisions, database schemas, API contracts, implementation plans, and task breakdowns. Parallel or contradicting documentation systems MUST NOT be created.

- Every feature or requirement change MUST flow through the SDD lifecycle (`spec.md` -> clarification -> `plan.md` & design contracts -> `tasks.md` -> consistency analysis) before application source code is written or modified.
- Requirement changes discovered during development MUST update the affected Spec Kit artifacts, re-verify architectural compatibility, and pass consistency checks prior to code edits.

*Rationale*: Maintaining one authoritative specification prevents requirement drift between mobile, native Kotlin, and backend implementations.

### II. Strict Layered Architecture (NON-NEGOTIABLE)

Both the mobile application and backend service MUST strictly follow Layered Architecture. Feature-based Architecture, Modular Monolith, Microservices, Vertical Slice Architecture, or hybrid mixtures of unrelated architectural patterns are strictly forbidden.

- **Mobile Application (`couple-connect-mobile/`)**: MUST organize code into four strict layers — `presentation/`, `domain/`, `data/`, and `infrastructure/` (supported by `shared/`, `di/`, `app/`, and `modules/screen-time/android/`).
  - `domain/` MUST remain pure TypeScript with zero imports from React Native, Expo, Axios, SQLite, SecureStore, or any infrastructure/UI library.
  - `presentation/` MUST NOT contain business logic or direct database, storage, or HTTP calls; it interacts with `domain/` use cases via hooks/stores wired in `di/`.
  - `data/` implements `domain/` repository interfaces, DTOs, mappers, and sync orchestration without leaking UI concerns.
  - `infrastructure/` encapsulates REST clients, SQLite, SecureStore, GPS, Kotlin native modules, Firebase, and WebSocket adapters.
- **Backend Service (`couple-connect-backend/`)**: MUST organize Java 21 / Spring Boot code into `config/`, `controller/`, `service/`, `repository/`, `entity/`, `dto/request/`, `dto/response/`, `mapper/`, `security/`, `exception/`, `websocket/`, and `common/`.
  - Controllers MUST NOT contain business logic and MUST delegate to services.
  - Database `@Document` entities MUST NEVER be exposed directly in REST or WebSocket responses; explicit DTOs and mappers are mandatory.

*Rationale*: Strict layer boundaries keep business rules testable in isolation, protect native/framework boundaries, and guarantee predictable dependency direction across the team.

### III. Explicit Consent, Privacy & Ethical Telemetry (NON-NEGOTIABLE)

Couple Connect is a voluntary mutual-sharing application between two consenting adults. Hidden surveillance, deceptive reporting, and unsupported data inference are strictly forbidden.

- **Mutual Opt-In**: A couple connection MUST require explicit invitation and explicit acceptance by both participants. A user MUST have at most one active couple connection at any time.
- **Independent & Revocable Controls**: Location sharing and Screen Time sharing MUST be controlled by independent, immediately revocable toggles, and a user MUST be able to disconnect, export their own data, or delete their account and data at any time.
- **Sanctioned Android APIs Only**: Device telemetry MUST use only documented Android APIs (`UsageStatsManager`, `UsageEvents`, `FusedLocationProviderClient`, `WorkManager`, `GeofencingClient`, foreground services, and standard Android notifications). `AccessibilityService` MUST NEVER be used to monitor user activity, and hidden background tracking without user-visible disclosure is forbidden.
- **Factual Reporting Only (No Sleep Inference)**: Reports MUST distinguish `expected bedtime`, `recorded application usage`, `last recorded activity`, and `unknown/unavailable activity`. The system MUST NEVER claim, label, or infer whether a person is awake or asleep from phone inactivity or activity.

*Rationale*: Transparent consent, accurate statistical framing, and strict adherence to Android platform boundaries protect user trust, legal compliance, and Google Play policy eligibility.

### IV. Android-Only Native Pragmatism & Battery Stewardship

Couple Connect targets Android exclusively and MUST deliver reliable telemetry within Android OS power, background, and permission constraints without misleading users about OS-imposed limits.

- **Expo Development Build + Kotlin**: Custom native functionality (`UsageStatsManager`, `UsageEvents`, adaptive foreground/background location, `GeofencingClient`, `WorkManager`) MUST be implemented in Kotlin modules under an Expo Development Build; Expo Go MUST NOT be relied upon.
- **Adaptive Battery & Honest Background Behavior**: Location tracking MUST use adaptive intervals and visible foreground service notifications when continuous/periodic background updates are active, MUST NOT promise uninterrupted real-time GPS when Doze mode or OEM battery restrictions prevent it, and MUST persist unsent telemetry locally in SQLite for resilient synchronization.
- **Graceful Degradation**: Revoked permissions, OS-killed background tasks, rebooted devices, and unavailable usage buckets MUST surface explicit `unknown` or `permission_required` states rather than fabricating zeroed or stale data.

*Rationale*: Designing explicitly for Android OS constraints avoids fragile hacks and ensures predictable battery life and truthful telemetry across diverse Android devices.

### V. Security, Data Isolation & Code Quality Discipline

All user telemetry (locations, app usage, sleep schedules) is sensitive personal data and MUST be protected by defense-in-depth engineering and strict code quality standards.

- **Zero-Trust Couple Isolation**: Every API endpoint and WebSocket channel MUST verify JWT authentication, resource ownership, active couple membership, and the partner's active sharing permission for that specific data category before returning or broadcasting partner data.
- **No Secrets or Fake Production Data**: Secrets, signing keys, and credentials MUST NEVER be hardcoded in source control; fake or stubbed telemetry MUST NEVER appear in production paths.
- **Type & Contract Safety**: Mobile code MUST enforce strict TypeScript (avoiding unnecessary `any`), Zod schema validation, and explicit error boundaries. Backend code MUST follow SOLID principles, Jakarta Bean Validation on request DTOs, centralized exception handling, structured logging (without leaking PII/tokens), and Spring Data MongoDB schema/index management (`MongoConfig`, `auto-index-creation`).
- **Simplicity & Non-Duplication**: Business logic MUST NOT be duplicated across layers or endpoints; classes and functions MUST remain single-purpose and avoid speculative abstractions.

*Rationale*: Enforcing strict isolation and validation at every boundary prevents cross-couple data leaks and keeps the codebase maintainable at production quality.

### VI. Verification, Testing & Real-Device Validation

Working claims require observed verification; tests MUST NOT be skipped, mocked into vacuity, or fabricated to force a passing build.

- **Comprehensive Automated Suite**: Mobile (`Jest`, `React Native Testing Library`) MUST cover domain use cases, repositories, offline SQLite synchronization, permission state handling, and UI states (loading, empty, error, revoked). Backend (`JUnit 5`, `Mockito`, `Spring Security` test support, MongoDB Testcontainers integration tests) MUST cover controllers, services, repositories, validation, security isolation, and MongoDB schema/index invariants.
- **End-to-End & Security Verification**: Registration/login, mutual pairing, location sharing, screen time sync, permission revocation, and cross-couple data isolation MUST be verified end-to-end.
- **Mandatory Real Android Device Testing**: `UsageStatsManager` / `UsageEvents` collection, runtime permission flows, background location under Doze/OEM restrictions, geofencing triggers, and battery consumption MUST be validated on physical Android hardware in addition to emulators.

*Rationale*: Android telemetry and background execution behave materially differently on real devices than in emulators or unit mocks; real-device validation is the only reliable proof of production readiness.

## Security & Privacy Non-Negotiables

- **Authentication & Token Hygiene**: Passwords MUST be hashed using a strong adaptive one-way hash (BCrypt/Argon2). Access tokens MUST be short-lived JWTs; refresh tokens MUST be stored server-side (hashed) with rotation and reuse revocation, and stored client-side exclusively in Android `Expo Secure Store`.
- **Transport & Storage**: All network traffic (REST and WebSocket) MUST use TLS in deployed environments. Local SQLite caches MUST store only scoped telemetry required for offline sync and UI display and MUST be cleared on logout, disconnect (partner cache), or account deletion.
- **Auditability of Consent**: Granting, revoking, or changing Location or Screen Time sharing permissions MUST update persisted permission state atomically, notify the affected partner transparently, and immediately block further partner reads when revoked.

## Development Workflow & Quality Gates

- **Phased Execution Gate**: Development MUST proceed sequentially through Spec Kit Setup & Specification (Phases 0–2) -> Technical Proof of Concept (Phase 3) -> Mobile & Backend Foundations (Phases 4–5) -> Module Business Implementation (Phase 6) -> Integration & Real-Device Testing (Phase 7) -> Deployment (Phase 8). Application code MUST NOT be written before initial specification, plan, tasks, and consistency analysis are approved.
- **Schema & API Discipline**: MongoDB `@Document` schema and index changes MUST remain synchronized with `data-model.md` and `MongoSchemaAndIndexIntegrationTest`; REST endpoints MUST be documented in OpenAPI/Swagger and stay synchronized with mobile DTOs.
- **CI/CD Quality Gate**: Automated builds, linters, type checks, and unit/integration test suites MUST pass without suppressed failures or skipped assertions.

## Governance

This Constitution supersedes all ad-hoc engineering conventions within the Couple Connect repository.

- **Amendment Procedure**: Any change to a Core Principle or Non-Negotiable rule requires a documented rationale, an explicit Constitution update via `/speckit-constitution`, a semantic version bump (`MAJOR` for incompatible principle removals/redefinitions, `MINOR` for new principles or material expansions, `PATCH` for wording clarifications), and a cross-artifact consistency check (`/speckit-analyze`) across active specifications.
- **Compliance Verification**: Every implementation plan (`plan.md`), task list (`tasks.md`), and code review MUST include an explicit Constitution Check verifying layered boundaries, consent/privacy invariants, factual sleep-reporting terminology, and test coverage.

**Version**: 1.0.1 | **Ratified**: 2026-12-04 | **Last Amended**: 2026-12-06
