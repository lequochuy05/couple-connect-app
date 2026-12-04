# Backend Architecture Specification: Couple Connect

**Feature**: `001-couple-connect-core` | **Service Root**: `couple-connect-backend/` | **Runtime**: Java 21 + Spring Boot 3.4.x

## 1. Strict Layered Package Responsibilities

| Package | Responsibility | Strictly Prohibited |
| --- | --- | --- |
| `controller/` | HTTP routing, `@Valid` request binding, `UserPrincipal` extraction, HTTP status mapping | Business logic, direct repository calls, returning JPA `@Entity` objects |
| `service/` | Business rules, `@Transactional` orchestration, `CoupleAuthorizationService` checks, domain event publishing | HTTP/Servlet types (`HttpServletRequest`, `ResponseEntity`) |
| `repository/` | Spring Data JPA interfaces & custom JPQL/native queries | Business validation or DTO construction |
| `entity/` | JPA entities extending `BaseAuditableEntity` (`createdAt`, `updatedAt`) | Serialization annotations for REST responses |
| `dto/request/` & `dto/response/` | Immutable Java `record` DTOs with Jakarta Bean Validation (`@NotBlank`, `@Email`, `@Min`, `@Max`) | JPA lifecycle hooks |
| `mapper/` | Explicit Entity <-> DTO mapping (MapStruct or pure mapper components) | Repository/DB queries inside mappers |
| `security/` | `JwtTokenProvider`, `JwtAuthenticationFilter`, `UserPrincipal`, `AuthRateLimitFilter` | Feature business logic |
| `exception/` | `@RestControllerAdvice GlobalExceptionHandler` emitting RFC 7807 `ProblemDetail` + domain exception hierarchy | Stack trace leakage in `prod` |
| `websocket/` | `WebSocketAuthChannelInterceptor` + `StompEventPublisher` | Unauthenticated topic broadcasts |
| `config/` | `SecurityConfig`, `OpenApiConfig`, `WebSocketConfig`, `FirebaseConfig`, `AsyncConfig`, `ClockConfig` | Hardcoded credentials |
| `common/` | `BaseAuditableEntity`, `HaversineUtil`, `TimezoneUtil`, `RetentionCleanupJob`, `NighttimeReminderJob` | Stateful singletons |

## 2. Couple Authorization & Permission Guard

All partner-facing reads (`CoupleDashboardService`, `LocationService`, `ScreenTimeService`, `ActivityService`, `StompEventPublisher`) MUST call a single shared `CoupleAuthorizationService` before querying or emitting partner data:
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
- Update `devices.last_sync_at = NOW()` and emit `PARTNER_SCREEN_TIME_SYNCED` via WebSocket if permitted.

## 4. Scheduled Jobs & FCM Dispatch

- `RetentionCleanupJob`: Daily at `03:00 UTC` — enforces 90-day granular and 365-day summary retention (`FR-037`).
- `DailyActivityReportJob`: Runs hourly; dispatches `DAILY_ACTIVITY_REPORT` notifications for couples whose local clock reaches `08:30` (respecting `notification_preferences.dailyReports`).
- `BedtimeReminderJob`: Runs every 5 minutes; dispatches `BEDTIME_REMINDER` notifications when a user's local time matches `expected_bedtime - reminder_minutes_before` (`bedtime_reminder_enabled == true`).
- `NotificationDispatchService`: Persists `notifications` row first, then dispatches FCM asynchronously (`@Async`) when `fcm_token` is present and user preference is enabled, updating `delivery_status` (`SENT`, `SKIPPED`, `FAILED`) without failing the originating transaction.
