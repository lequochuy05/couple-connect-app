# Báo cáo Kiểm chứng Kiến trúc & Chất lượng (`couple-connect-app`)

- **Ngày kiểm chứng**: 2026-12-06
- **Phạm vi**: Đối chiếu toàn bộ Spec Kit (`.specify/memory/constitution.md`, `specs/001-couple-connect-core/*`) với mã nguồn thực tế (`couple-connect-backend/`, `couple-connect-mobile/`) và chạy bộ test baseline.
- **Nguyên tắc thực hiện**: Chỉ đọc, kiểm chứng, chạy test và lập báo cáo — **không chỉnh sửa** `specs/` hay code ứng dụng.

---

## 1. Tóm tắt tình trạng hiện tại

### 1.1 Mức độ khớp giữa Spec và Code
- **Phần lõi MVP (US1–US8)**: Các luồng cốt lõi (Đăng ký/Đăng nhập/Refresh JWT, Ghép đôi 1:1, Bật/tắt quyền Location & Screen Time độc lập, Tracking GPS + SQLite offline queue + Geofence, `UsageEvents` tách mốc nửa đêm & báo cáo ban đêm trung thực không suy đoán ngủ/thức, Dashboard cặp đôi, Thông báo) đã được triển khai **đúng tinh thần hiến chương (`constitution.md`)** và phân lớp sạch.
- **Độ lệch (Spec Drift)**: Ở mức **trung bình–cao** do dự án phát triển nhanh theo nhu cầu thực tế sau ngày 04/12/2026:
  - Nhiều tính năng mới hữu ích đã có trong code nhưng chưa cập nhật vào `spec.md` / `openapi.yaml` / `data-model.md` / `websocket-events.md` / `mobile-spec.md` (Cập nhật OTA APK, Nhắc nhẹ 1 chạm & Voice Alarm, Kỷ niệm ngày yêu & Pin đối phương, Mini-game Cờ Caro 15×15 & Vòng quay + Âm thanh native).
  - Giao thức WebSocket thực tế dùng **WebSocket thuần** (`/ws?token=...`) thay vì **STOMP** (`/user/queue/events`, `/topic/couples/{pairId}`) như mô tả trong `contracts/websocket-events.md`.
  - Một số tài liệu spec phụ (`constitution.md`, `backend-spec.md`, `testing-strategy.md`, `security-spec.md`) vẫn còn nhắc tới **PostgreSQL / JPA / Flyway** dù `spec.md` và `data-model.md` đã chuyển sang **MongoDB 7**.
  - Một vài hạng mục trong spec chưa triển khai hoặc đã hoãn cho bản 2 người dùng (`password-reset`, `privacy/export`, `DailyActivityReportJob`, `BedtimeReminderJob`, `.github/workflows/`).

### 1.2 Kết quả Test Baseline (Đã chạy trực tiếp)

| Thành phần | Lệnh đã chạy | Kết quả quan sát | Ghi chú |
| --- | --- | --- | --- |
| **Backend (`couple-connect-backend`)** | `MAVEN_SKIP_RC=true JAVA_HOME=/usr/lib/jvm/java-21-openjdk mvn test` | **19/19 tests run, 0 failures, 0 errors, 0 skipped** (`BUILD SUCCESS`) | Testcontainers MongoDB chạy thành công, gồm `ArchitectureLayerTest` (4/4), `CoupleConnectEndToEndIntegrationTest`, `MongoSchemaAndIndexIntegrationTest`, `CoupleGameServiceTest` (3/3), `AppVersionServiceTest` (4/4), `FcmPushServiceTest` (2/2), `GeofenceServiceTest` (1/1), `RealtimeLocationSocketHandlerTest` (1/1) |
| **Mobile (`couple-connect-mobile`)** | `npm run typecheck && npm run lint && npm test` | **`tsc --noEmit`: pass**, **`eslint .`: pass**, **Jest: 16/16 suites passed, 49/49 tests passed** | Toàn bộ rule chặn import sai tầng trong `eslint.config.js` đều đạt |
| **Android Native (`:screen-time`)** | `JAVA_HOME=/usr/lib/jvm/java-21-openjdk ANDROID_HOME=/home/qhuy/Android/Sdk ./gradlew :screen-time:testDebugUnitTest` | **`BUILD SUCCESSFUL`** (0 lỗi) | Bao gồm `UsageEventsAggregatorTest` và `GameSoundHelperTest` |

---

## 2. Chi tiết các điểm lệch giữa Spec và Code

### 2.1 Nhóm A — Có trong Code nhưng chưa có hoặc khác trong Spec

| Hạng mục | Thực tế trong Code (Đường dẫn) | Trạng thái trong Spec | Phân loại |
| --- | --- | --- | --- |
| **1. Mini-game Cờ Caro 15×15 & Vòng quay cặp đôi + Âm thanh native** | Backend: `couple-connect-backend/src/main/java/com/coupleconnect/controller/CoupleGameController.java` (`/api/v1/games/caro`, `/caro/move`, `/caro/reset`, `/wheel`, `/wheel/spin`), `service/CoupleGameService.java`, `entity/CaroGameEntity.java`, `entity/DecisionWheelEntity.java`, `repository/CaroGameRepository.java`, `repository/DecisionWheelRepository.java`, `test/.../CoupleGameServiceTest.java`.<br>Mobile: `couple-connect-mobile/app/games.tsx`, `src/presentation/screens/games/{GamesScreen.tsx,CaroGameView.tsx,CaroBoardCanvas.tsx,DecisionWheelView.tsx}`, `src/domain/value-objects/CoupleGames.ts`, `src/infrastructure/audio/GameSoundAdapter.ts`, `modules/screen-time/android/src/main/java/expo/modules/screentime/GameSoundHelper.kt`, `GameSoundHelperTest.kt`. | Chưa có trong `spec.md`, `data-model.md`, `openapi.yaml`, `websocket-events.md`, `mobile-spec.md`. | `[NÊN CẬP NHẬT SPEC — giữ code vì hữu ích]` |
| **2. Nhắc nhẹ 1 chạm (Love Ping), Nhắc đi ngủ / Gọi dậy & Voice Alarm native** | Backend: `couple-connect-backend/src/main/java/com/coupleconnect/controller/NotificationController.java` (`POST /api/v1/notifications/bedtime-nudge`, `wakeup-call`, `love-ping`), `dto/request/{BedtimeNudgeRequest.java,LovePingRequest.java}`.<br>Mobile: `src/domain/value-objects/LovePingPresets.ts`, `src/presentation/components/modals/BedtimeNudgeModal.tsx`, `modules/screen-time/android/src/main/java/expo/modules/screentime/{BedtimeAlarmHelper.kt,AlarmAlertActivity.kt,AlarmStopReceiver.kt,PartnerAlertForegroundService.kt,CoupleConnectFirebaseMessagingService.kt}`, 12 file `.m4a` trong `android/app/src/main/res/raw/`. | Chưa có trong `openapi.yaml`, `spec.md`, `mobile-spec.md`. | `[NÊN CẬP NHẬT SPEC — giữ code vì hữu ích]` |
| **3. Kiểm tra phiên bản & Tự cập nhật APK (OTA)** | Backend: `couple-connect-backend/src/main/java/com/coupleconnect/controller/AppVersionController.java` (`GET /api/v1/app/version`), `service/AppVersionService.java`.<br>Mobile: `src/domain/value-objects/AppVersion.ts`, `src/presentation/components/modals/AppUpdateModal.tsx`, `src/infrastructure/updates/ApkUpdateNativeAdapter.ts`, `modules/screen-time/android/src/main/java/expo/modules/screentime/ApkUpdateHelper.kt`, quyền `REQUEST_INSTALL_PACKAGES` trong `app.config.ts`. | Chưa có trong `openapi.yaml`, `spec.md`, `mobile-spec.md`. | `[NÊN CẬP NHẬT SPEC — giữ code vì hữu ích]` |
| **4. Ngày kỷ niệm yêu & Telemetry Pin đối phương** | Backend: `PUT /api/v1/couples/me/anniversary` (`CoupleController.java`), `PUT /api/v1/devices/telemetry` (`DeviceController.java`), `PARTNER_BATTERY_UPDATE` (`RealtimeLocationSocketHandler.java`).<br>Mobile: `src/domain/value-objects/CoupleAnniversary.ts`, `src/presentation/components/modals/AnniversaryPickerModal.tsx`, `getBatteryStatus()` trong `ScreenTimeModule.kt`. | Chưa có trong `openapi.yaml`, `data-model.md`, `websocket-events.md`. | `[NÊN CẬP NHẬT SPEC — giữ code vì hữu ích]` |
| **5. Đổi mật khẩu khi đang đăng nhập & Màn hình sửa hồ sơ `/profile`** | Backend: `PUT /api/v1/users/me/password` (`UserController.java`, `ChangePasswordRequest.java`).<br>Mobile: `couple-connect-mobile/app/profile.tsx`, `src/presentation/screens/settings/ProfileEditScreen.tsx`. | Có nhắc ngắn trong `spec.md` (Clarifications 2026-12-04) nhưng thiếu trong `openapi.yaml` và bảng route của `mobile-spec.md`. | `[NÊN CẬP NHẬT SPEC — giữ code vì hữu ích]` |
| **6. Giao thức WebSocket thực tế (Raw WebSocket vs STOMP)** | Backend: `websocket/WebSocketConfig.java`, `websocket/RealtimeLocationSocketHandler.java` dùng WebSocket thuần `/ws?token=...`, heartbeat `PING`/`PONG`, đẩy 5 loại event (`PARTNER_LOCATION_UPDATE`, `PARTNER_NOTIFICATION`, `PARTNER_BATTERY_UPDATE`, `CARO_GAME_UPDATE`, `DECISION_WHEEL_UPDATE`).<br>Mobile: `src/infrastructure/realtime/RealtimeLocationClient.ts` & `PartnerAlertForegroundService.kt`. | `contracts/websocket-events.md` & `plan.md` mô tả STOMP (`/user/queue/events`, `/topic/couples/{pairId}`, envelope `{ eventId, eventType, occurredAt, payload }`). | `[NÊN CẬP NHẬT SPEC — giữ code vì hữu ích]` |
| **7. Thư mục IDE `.idea/` nằm trong thư mục route `app/`** | `couple-connect-mobile/app/.idea/` (`app.iml`, `workspace.xml`, `misc.xml`, ...). | Không thuộc cấu trúc Expo Router (`mobile-spec.md`). | `[DƯ THỪA / CẦN XEM LẠI]` |

---

### 2.2 Nhóm B — Có trong Spec nhưng chưa làm hoặc khác hợp đồng

| Hạng mục | Mô tả trong Spec | Thực tế trong Code (Đường dẫn) | Phân loại |
| --- | --- | --- | --- |
| **1. Quên mật khẩu qua email (`FR-005`)** | `openapi.yaml` (`/api/v1/auth/password-reset/request`, `/confirm`) và `mobile-spec.md` (`app/(auth)/forgot-password.tsx`). | `AuthController.java` chưa có endpoint reset; `app/(auth)/forgot-password.tsx` không tồn tại. Tuy nhiên `PasswordResetTokenEntity.java`, `PasswordResetTokenRepository.java` và rule `permitAll` trong `SecurityConfig.java` vẫn còn. | `[NÊN CẬP NHẬT SPEC — giữ code vì hữu ích]` (đã hoãn trong Clarifications của `spec.md`; cần dọn `PasswordResetToken*` nếu không dùng: `[DƯ THỪA / CẦN XEM LẠI]`) |
| **2. Xuất dữ liệu cá nhân JSON (`FR-035`)** | `openapi.yaml` (`GET /api/v1/privacy/export`) & `spec.md` (`FR-035`). | Đã hoãn theo Clarifications 2026-12-04 của `spec.md`; chưa có trong `PrivacyController.java` và `PrivacySettingsScreen.tsx`. | `[NÊN CẬP NHẬT SPEC — giữ code vì hữu ích]` |
| **3. Cron job tự động `DailyActivityReportJob` & `BedtimeReminderJob`** | `backend-spec.md` mục 4 quy định chạy `DailyActivityReportJob` (08:30 giờ địa phương) và `BedtimeReminderJob` (mỗi 5 phút). | Trong `couple-connect-backend/src/main/java/com/coupleconnect/common/` chỉ có `RetentionCleanupJob.java`. Nhắc đi ngủ hiện thực hiện thủ công qua `/api/v1/notifications/bedtime-nudge`. | `[CẦN SỬA CODE — lệch hợp đồng/bug]` (nếu vẫn muốn nhắc tự động theo lịch) hoặc `[NÊN CẬP NHẬT SPEC — giữ code vì hữu ích]` (nếu chốt dùng nhắc 2 người chủ động) |
| **4. Màn hình onboarding riêng & vị trí route `sleep-schedule`** | `mobile-spec.md` liệt kê `app/(onboarding)/permissions-consent.tsx` và `app/(onboarding)/sleep-schedule.tsx`. | Thực tế dùng `couple-connect-mobile/app/sleep-schedule.tsx` (ngoài `(onboarding)`), còn phần quyền nằm trong `PrivacySettingsScreen.tsx` & `DashboardScreen.tsx`. | `[NÊN CẬP NHẬT SPEC — giữ code vì hữu ích]` |
| **5. Tài liệu Spec còn sót tham chiếu PostgreSQL / JPA / Flyway** | `constitution.md` (`Flyway-managed PostgreSQL`), `backend-spec.md` (`JPA`, `JPQL`), `security-spec.md` (`PostgreSQL`), `testing-strategy.md` (`postgres:16`, `Flyway V1–V6`), `plan.md` mục Trade-offs (`refresh_tokens`). | Code chạy **MongoDB 7** (`Spring Data MongoDB`, `@Document`), đã chuyển trong `spec.md` và `data-model.md`. | `[NÊN CẬP NHẬT SPEC — giữ code vì hữu ích]` |
| **6. Thiếu pipeline CI/CD `.github/workflows/`** | `constitution.md` (CI/CD Quality Gate) và `plan.md` yêu cầu `.github/workflows/`. | Thư mục `.github/workflows/` chưa tồn tại trong repo. | `[CẦN SỬA CODE — lệch hợp đồng/bug]` |

---

### 2.3 Nhóm C — Kiểm tra tuân thủ Kiến trúc & `constitution.md`

| Nguyên tắc (`constitution.md`) | Kết quả kiểm chứng | Chi tiết & Bằng chứng | Phân loại |
| --- | --- | --- | --- |
| **I. Specification-Driven Governance** | **Chưa đạt đầy đủ** | Nhiều tính năng mới (games, love-ping, OTA updater, pin, anniversary) được code trước khi cập nhật `spec.md` / `openapi.yaml` / `tasks.md`. | `[NÊN CẬP NHẬT SPEC — giữ code vì hữu ích]` |
| **II. Strict Layered Architecture** | **Đạt về ranh giới phụ thuộc** | - Backend: `ArchitectureLayerTest` (ArchUnit) pass 4/4; controller không gọi repository hay trả về `@Entity`; mọi service đọc dữ liệu đối phương đều tiêm `CoupleAuthorizationService`.<br>- Mobile: `eslint.config.js` (`no-restricted-imports`) pass 0 lỗi; `domain/` thuần TypeScript.<br>- Điểm nhỏ: hai thư mục `couple-connect-mobile/src/data/datasources/` và `couple-connect-mobile/src/data/mappers/` đang **rỗng** (`RepositoriesImpl.ts` gọi thẳng `CoupleConnectApiClient` / `SqliteClient`). | `[DƯ THỪA / CẦN XEM LẠI]` |
| **III. Explicit Consent & Ethical Telemetry** | **Đạt** | Có ghép đôi 1:1 xác nhận 2 chiều, toggle chia sẻ Vị trí và Screen Time tách biệt, **không** dùng `AccessibilityService`, báo cáo ban đêm (`NighttimeScreen.tsx`, `NighttimeStats.ts`) chỉ hiển thị thời lượng sử dụng sau giờ dự kiến và lần hoạt động cuối — không suy đoán "đang thức/ngủ". | Đạt chuẩn |
| **IV. Android Native & Battery Stewardship** | **Đạt** | Kotlin module (`UsageEventsAggregator.kt`, `PartnerAlertForegroundService.kt`, `BedtimeAlarmHelper.kt`, `GameSoundHelper.kt`), SQLite offline queue (`SqliteClient.ts`), `minSdkVersion 26`, `targetSdkVersion 35` (`app.config.ts`). | Đạt chuẩn |
| **V. Security & Code Quality** | **Đạt** | `BCryptPasswordEncoder(12)`, `AuthRateLimitFilter`, `JwtAuthenticationFilter`, `HttpStatusEntryPoint(HttpStatus.UNAUTHORIZED)` (`SecurityConfig.java`), `GlobalExceptionHandler` chuẩn RFC 7807 `ProblemDetail`. | Đạt chuẩn |
| **VI. Verification & Testing** | **Đạt mức unit/integration; còn thiếu slice test** | Backend 19/19 pass, Mobile 16/16 suites (49/49 tests) pass, Android `:screen-time:testDebugUnitTest` pass. Tuy nhiên theo `testing-strategy.md`, chưa có các file `@WebMvcTest` riêng cho từng controller, chưa có UI component test bằng React Native Testing Library cho các màn hình chính, và chưa có checklist nghiệm thu thiết bị thật lưu trong repo. | `[CẦN SỬA CODE — lệch hợp đồng/bug]` (bổ sung test còn thiếu ở giai đoạn sau) |

---

## 3. Đề xuất thứ tự ưu tiên trước khi đồng bộ Spec & tối ưu hiệu năng

1. **Ưu tiên 1 — Dọn vệ sinh cấu trúc an toàn (Rủi ro bằng 0)**:
   - Xoá thư mục `couple-connect-mobile/app/.idea/` để tránh Expo Router quét nhầm file IDE.
   - Quyết định giữ hay xoá hai thư mục rỗng `src/data/datasources/`, `src/data/mappers/` và các class chưa dùng `PasswordResetTokenEntity` / `PasswordResetTokenRepository` (hoặc ghi chú rõ trong spec).
2. **Ưu tiên 2 — Đồng bộ Spec Kit (`specs/001-couple-connect-core/` & `.specify/memory/constitution.md`)**:
   - Dùng `/speckit-constitution` (hoặc cập nhật có kiểm soát) để thay các đoạn sót PostgreSQL/JPA/Flyway bằng **MongoDB 7 + Spring Data MongoDB**.
   - Cập nhật `spec.md`, `data-model.md`, `contracts/openapi.yaml`, `contracts/websocket-events.md`, `mobile-spec.md`, `backend-spec.md` bổ sung đầy đủ:
     - Module Games (`Caro 15×15`, `Decision Wheel`, `GameSoundHelper`).
     - Love Ping / Bedtime Nudge / Wakeup Call & Voice Alarm.
     - OTA App Version Updater (`/api/v1/app/version`).
     - Anniversary, Battery Telemetry, `PUT /api/v1/users/me/password`, `/profile`, `/sleep-schedule`.
     - Chuẩn hoá `contracts/websocket-events.md` theo mô hình Raw WebSocket `/ws?token=...` hiện tại.
   - Chạy `/speckit-analyze` để xác nhận 0 mâu thuẫn giữa `spec.md`, `plan.md`, và `tasks.md`.
3. **Ưu tiên 3 — Chốt các hạng mục còn mở & Chất lượng dài hạn**:
   - Quyết định có cần làm `DailyActivityReportJob` / `BedtimeReminderJob` chạy nền trên server hay giữ nhắc thủ công.
   - Thêm `.github/workflows/ci.yml` chạy tự động `mvn test`, `npm run typecheck && npm run lint && npm test`, và `./gradlew :screen-time:testDebugUnitTest`.
   - Bổ sung `@WebMvcTest` / RNTL component tests theo `testing-strategy.md` trước khi tối ưu hiệu năng (index/query/payload).
