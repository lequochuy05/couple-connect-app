# Testing Strategy & Verification Matrix: Couple Connect

**Feature**: `001-couple-connect-core` | **Date**: 2026-12-04

## 1. Mobile & Kotlin Test Pyramid

| Layer | Framework | Mandatory Scope |
| --- | --- | --- |
| **Domain Unit Tests** | Jest (TypeScript) | All use cases, value objects (`BedtimeWindow`, `DistanceMeters`), midnight-split & nighttime calculation rules, factual terminology guards |
| **Data & Offline Sync Tests** | Jest + in-memory/mock SQLite | DTO Zod schemas, entity mappers, idempotent batch queue, retry backoff, disconnect cache wipe |
| **Presentation & Component Tests** | Jest + React Native Testing Library | Login/Register validation, Pairing flow, Dashboard cards (paired, revoked, permission-missing, empty, offline), Privacy toggles, Error boundaries |
| **Kotlin Native Module Tests** | JUnit 4/5 + Robolectric / Mock `UsageEvents` | `UsageEvents` session reconstruction, cross-midnight & bedtime splitting, `lastRecordedActivityAt`, `PACKAGE_USAGE_STATS` AppOps check, Android 8–15 compatibility |

## 2. Backend Test Pyramid

| Layer | Framework | Mandatory Scope |
| --- | --- | --- |
| **Service & Mapper Unit Tests** | JUnit 5 + Mockito | Auth token rotation/reuse detection, couple 1:1 pairing/disconnect, Haversine distance, nighttime summary aggregation, permission-change notification triggers |
| **Controller & Validation Tests** | `@WebMvcTest` + MockMvc | Request DTO validation (`400 ProblemDetail`), RFC 7807 error formatting, Swagger exposure |
| **Security & Isolation Tests** | Spring Security Test + MockMvc | Unauthorized (`401`), unpaired (`403/404`), revoked location/screen-time (`403/masked`), cross-couple IDOR attempts, Raw WebSocket JWT auth & rejection |
| **Repository & Schema Integration Tests** | `@SpringBootTest` + Testcontainers (`mongo:7`) | MongoDB schema & unique/compound index invariants (`MongoSchemaAndIndexIntegrationTest`), batch location deduplication, end-to-end flows (`CoupleConnectEndToEndIntegrationTest`), ArchUnit (`ArchitectureLayerTest`) |

## 3. End-to-End & Physical Android Device Verification Matrix

Automated or scripted E2E suites plus mandatory manual/ADB-assisted verification on **at least 2 physical Android devices** (e.g., Android 11/12/14/15 across at least one OEM with aggressive battery management):

1. **E2E-01 Auth & Pairing**: Register User A & User B -> generate invite -> accept -> verify mutual active state -> attempt 3rd user pair (rejected `409`).
2. **E2E-02 Location & Geofencing**: Grant foreground -> prominent disclosure -> background location -> move/simulate route -> verify map markers, Haversine distance, date history, and geofence entry/exit notification.
3. **E2E-03 Screen Time & Nighttime Factual Report**: Grant Usage Access in Android Settings -> use apps before & after expected bedtime (e.g., 23:00 bedtime, app open until 02:30) -> verify daily report, `postBedtimeUsageMs`, `lastRecordedActivityAt`, and absence of any awake/asleep label.
4. **E2E-04 Permission Revocation**: Toggle Location off -> partner immediately blocked; revoke Usage Access in Android OS Settings -> app updates state to `PERMISSION_REVOKED`, stops collection, notifies partner.
5. **E2E-05 Offline Sync & Doze**: Enable Airplane Mode for 4+ hours while capturing location & usage -> restore connectivity -> verify 100% batch sync with 0 duplicates.
6. **E2E-06 Battery Benchmark**: Run adaptive background location + 2-hour WorkManager screen-time sync for 24h on physical device -> inspect `adb shell dumpsys batterystats` confirming `< 5%` app battery share.
7. **E2E-07 Disconnect & Account Deletion**: Disconnect pair -> verify immediate partner access termination & local cache wipe; delete account -> verify cascade purge and token invalidation.
