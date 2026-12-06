# Backend Architecture Specification: Couple Connect

**Feature**: `001-couple-connect-core` | **Service Root**: `couple-connect-backend/` | **Runtime**: Java 21 + Spring Boot 3.4.x

## 1. Strict Layered Package Responsibilities

| Package | Responsibility | Strictly Prohibited |
| --- | --- | --- |
| `controller/` | HTTP routing, `@Valid` request binding, `UserPrincipal` extraction, HTTP status mapping | Business logic, direct repository calls, returning Mongo `@Document` entities |
| `service/` | Business rules, orchestration, `CoupleAuthorizationService` checks, realtime WebSocket/FCM dispatch | HTTP/Servlet types (`HttpServletRequest`, `ResponseEntity`) |
| `repository/` | Spring Data MongoDB `MongoRepository` interfaces & derived/annotated queries | Business validation or DTO construction |
| `entity/` | MongoDB `@Document` entities extending `BaseAuditableEntity` (`createdAt`, `updatedAt`) | Serialization annotations for REST responses |
| `dto/request/` & `dto/response/` | Immutable Java `record` DTOs with Jakarta Bean Validation (`@NotBlank`, `@Email`, `@Min`, `@Max`) | Persistence lifecycle hooks |
| `mapper/` | Explicit Document <-> DTO mapping (`DomainDtoMapper`) | Repository/DB queries inside mappers |
| `security/` | `JwtTokenProvider`, `JwtAuthenticationFilter`, `UserPrincipal`, `AuthRateLimitFilter` | Feature business logic |
| `exception/` | `@RestControllerAdvice GlobalExceptionHandler` emitting RFC 7807 `ProblemDetail` + domain exception hierarchy | Stack trace leakage in `prod` |
| `websocket/` | `WebSocketConfig` + `RealtimeLocationSocketHandler` (Raw WebSocket `/ws?token=...`) | Unauthenticated broadcasts |
| `config/` | `SecurityConfig`, `OpenApiConfig`, `MongoConfig`, `ClockConfig` | Hardcoded credentials |
| `common/` | `BaseAuditableEntity`, `HaversineUtil`, `TimezoneUtil`, `RetentionCleanupJob` | Stateful singletons |

## 2. Couple Authorization & Permission Guard

All partner-facing reads (`CoupleDashboardService`, `LocationService`, `ScreenTimeService`, `ActivityService`, `CoupleGameService`) MUST call a single shared `CoupleAuthorizationService` before querying or emitting partner data:
1. Resolve active `CouplePair` (`status == ACTIVE`) for `requesterUserId`; throw `CoupleNotFoundException` (`404`) or `ForbiddenOperationException` (`403`) if unpaired.
2. Identify `partnerUserId` from the pair.
3. Verify `device_permissions` for `partnerUserId` (active device):
   - For location/history/geofence: require `location_sharing_enabled == true`. If `false`, return structured `SHARING_DISABLED` state (on dashboard/latest) or `403 SHARING_DISABLED` (on raw partner history).
   - For screen time/app usage/nighttime activity: require `screen_time_sharing_enabled == true`. If `false`, omit partner telemetry and return `telemetryStatus = SHARING_DISABLED` (or `403` on partner-only raw endpoints). If `hide_app_names_in_nighttime == true`, redact `lastRecordedAppLabel` and app package/label lists in nighttime views while keeping totals & `lastRecordedActivityAt`.

## 3. Nighttime & Daily Aggregation Rules

When `POST /api/v1/screen-time/sync` receives daily app usage payloads:
- Upsert `screen_time_records` by `(user_id, device_id, local_date)` and `app_usage_records` by `(user_id, device_id, local_date, package_name)`.
- Look up the user's `sleep_schedules` (if configured) and recompute `activity_summaries` for `(user_id, local_date)`:
  - Sum `nighttime_ms` across `app_usage_records` for `post_bedtime_usage_ms`.
  - Compute `last_recorded_activity_at` and `last_recorded_app_label` from the latest `last_used_at` occurring inside the nighttime window.
  - Set `telemetry_status` explicitly (`AVAILABLE`, `NO_RECORDED_USAGE`, `PERMISSION_REVOKED`, `OFFLINE_UNKNOWN`). Never store or compute any sleep-state boolean/enum.
- Update `devices.last_sync_at = NOW()` and emit partner notification/telemetry events via WebSocket if permitted.

## 4. Scheduled Jobs, Couple Nudges, Games & OTA Release Info

- `RetentionCleanupJob`: Daily at `03:00 UTC` — enforces 90-day granular (`location_records`, `app_usage_records`) and 365-day summary (`screen_time_records`, `activity_summaries`) retention (`FR-037`).
- **Interactive Couple Alerts (`NotificationController`)**: Partner-triggered `POST /api/v1/notifications/bedtime-nudge`, `POST /api/v1/notifications/wakeup-call`, and `POST /api/v1/notifications/love-ping` deliver high-priority FCM/WebSocket alerts with custom voice sound keys (replacing automated server-side `DailyActivityReportJob` / `BedtimeReminderJob` cron triggers for the personal 2-user release).
- **Couple Mini-Games (`CoupleGameController` / `CoupleGameService`)**: Synchronizes 15×15 Caro (`CARO_GAME_UPDATE`) and Decision Wheel (`DECISION_WHEEL_UPDATE`) state per active couple pair with immediate WebSocket broadcast.
- **App OTA Version (`AppVersionController` / `AppVersionService`)**: Exposes `GET /api/v1/app/version` (public) resolving the latest GitHub Release APK metadata with web fallback.
- `FcmPushService`: Persists `notifications` document first, then dispatches FCM asynchronously (`@Async`) when `fcm_token` is present and user preference is enabled, updating `delivery_status` (`SENT`, `SKIPPED`, `FAILED`) without failing the originating transaction.
