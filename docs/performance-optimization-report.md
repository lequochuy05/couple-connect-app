# Báo cáo Tối ưu Hiệu năng (`couple-connect-app`)

- **Ngày thực hiện**: 2026-12-06
- **Phạm vi**: **Backend MongoDB + Services** (`couple-connect-backend/`) và **Mobile Location + Map + WebSocket + SQLite** (`couple-connect-mobile/`), tuân thủ `.specify/memory/constitution.md`, `ArchitectureLayerTest` (ArchUnit) và quy tắc phân lớp ESLint.
- **Trạng thái hợp đồng API/WebSocket**: Giữ nguyên 100%, không thay đổi payload hay endpoint breaking.

---

## 1. Điểm nghẽn đã chẩn đoán & Xử lý

### 1.1 Backend MongoDB + Services (`couple-connect-backend/`)

| Điểm nghẽn trước tối ưu | Tác động | Giải pháp đã áp dụng | File liên quan |
| --- | --- | --- | --- |
| **N+1 trong `LocationService.ingestBatch`** | Gửi `N` mẫu vị trí (tối đa 200 mẫu/batch) tạo `N` query `existsByUserIdAndClientRecordId(...)` + `N` lần `save(entity)` riêng lẻ (`2N` round-trip MongoDB). | Gom danh sách `clientRecordId`, truy vấn **1 lần duy nhất** bằng `findByUserIdAndClientRecordIdIn(...)`, lọc trùng trong RAM (kể cả trùng trong cùng batch) và ghi bằng **1 lần `saveAll(...)`**. Giảm `2N` round-trip xuống còn **2 round-trip**. | `LocationRecordRepository.java`, `LocationService.java` |
| **N+1 trong `ScreenTimeService.syncScreenTime`** | Mỗi ngày sync (`D` ngày × `A` app) gọi `touchLastSync` ở đầu mỗi vòng lặp ngày và gọi `findBy...AndPackageName` + `save(app)` riêng cho từng app (`~2*D*A` round-trip). | Tách `touchLastSync` ra khỏi vòng lặp ngày (chỉ cập nhật 1 lần cho mỗi `deviceId` riêng biệt); mỗi ngày tải toàn bộ `AppUsageRecordEntity` của `(userId, deviceId, localDate)` trong **1 query** (`findByUserIdAndDeviceIdAndLocalDate(...)`) rồi ghi hàng loạt bằng `saveAll(...)`. | `AppUsageRecordRepository.java`, `ScreenTimeService.java` |
| **Truy vấn lặp trên `CoupleDashboardService`** | `getDashboard` gọi độc lập `locationService.getLatestLocations`, `screenTimeService.getDailyScreenTime`, `activityService.getDailyActivity`, làm lặp lại việc query `UserEntity`, `CouplePairEntity`, `DeviceEntity` tới **3–4 lần/request**. | Bổ sung các overload nhận sẵn `pairOpt`, `selfUser`, `selfLastSync`, `partnerLastSync` để giải quyết thông tin chung **1 lần duy nhất** trong `CoupleDashboardService`. Chuyển `latestDeviceSync` sang `findFirstByUserIdAndActiveTrueOrderByLastSyncAtDesc(...)`. | `CoupleDashboardService.java`, `LocationService.java`, `ScreenTimeService.java`, `ActivityService.java`, `DeviceRepository.java` |
| **Đọc lặp quyền đối phương trong `ActivityService`** | Gọi riêng `canReadPartnerScreenTime` và `isPartnerHidingNighttimeAppNames` (2 query giống hệt nhau trên `device_permissions`). | Gộp thành **1 lần gọi** `authorizationService.getLatestPermissions(partnerId)` rồi đọc cả 2 cờ trên cùng document. | `ActivityService.java` |
| **Index MongoDB thiếu trường sort/lọc** | `idx_device_user_active` trên `devices` thiếu `lastSyncAt: -1`; `notifications` thiếu index cho job dọn rác `RetentionCleanupJob.deleteByReadTrueAndCreatedAtBefore(...)`. | Bổ sung `lastSyncAt: -1` và đổi tên thành `idx_device_user_active_sync` (`DeviceEntity.java`, kèm dọn index cũ `idx_device_user_active` trong `MongoConfig.java`) và thêm `idx_notif_read_created` (`{'read': 1, 'createdAt': 1}`) trên `NotificationEntity.java`. | `DeviceEntity.java`, `MongoConfig.java`, `NotificationEntity.java` |

### 1.2 Mobile Location + Map + WebSocket + SQLite (`couple-connect-mobile/`)

| Điểm nghẽn trước tối ưu | Tác động | Giải pháp đã áp dụng | File liên quan |
| --- | --- | --- | --- |
| **Parse JSON lặp lại 5 lần trên mỗi WebSocket frame** | `socket.onmessage` gọi tuần tự 5 hàm `parse*Message`, mỗi hàm gọi lại `JSON.parse(event.data)` cho tới khi khớp event type. | Parse JSON **1 lần duy nhất** bằng `parseJsonEvent(event.data)`, dùng chung các pure mapper (`toLocationPoint`, `toNotificationItem`, `toBatteryStatus`, `toCaroGameState`, `toDecisionWheelState`) và điều phối qua `switch (parsed.type)`. | `src/infrastructure/realtime/RealtimeLocationClient.ts` |
| **Polling REST dày ngay cả khi WebSocket đang kết nối** | `useLatestLocationsQuery` poll mỗi 10s, `useCaroGameQuery` poll mỗi 4s, `useDecisionWheelQuery` poll mỗi 5s liên tục ngay cả khi WebSocket đang bật push realtime. | Đọc `useRealtimeStore((s) => s.isRealtimeConnected)` để tự giãn chu kỳ fallback khi WS đang xanh (Locations: `45s` thay vì `10s`; Caro: `20s` thay vì `4s`; Wheel: `25s` thay vì `5s`), và tự quay về tốc độ nhanh ngay khi mất WS. Giảm ~80% lượng HTTP polling thừa khi đang dùng realtime. | `src/presentation/hooks/useCoupleConnect.ts` |
| **Tiêm lại JS vào WebView bản đồ trùng payload & re-render thừa** | Mỗi lần parent re-render hoặc đổi reference mảng tạo JSON giống hệt vẫn gọi `injectJavaScript(window.updateCoupleMap(...))`. | Ghi nhớ `lastPushedJsonRef`, bỏ qua `injectJavaScript` nếu `serialized === lastPushedJsonRef.current` (reset khi `onLoadEnd`), đồng thời bọc `BlushTileMap` bằng `React.memo`. | `src/presentation/components/map/BlushTileMap.tsx` |
| **SQLite ghi từng dòng không có WAL & batch transaction** | Mở `couple_connect.db` với journal mode mặc định và lặp từng `INSERT` khi nhận batch vị trí nền. | Bật `PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL;` khi khởi tạo DB native và bổ sung `enqueueLocationsBatch(rows)` gói trong `BEGIN IMMEDIATE ... COMMIT` dùng chung cho `syncBackgroundTracking`. | `src/infrastructure/database/SqliteClient.ts`, `src/data/repositories/RepositoriesImpl.ts`, `src/infrastructure/database/__tests__/SqliteClient.test.ts` |

---

## 2. Kết quả kiểm chứng sau khi tối ưu

| Thành phần | Lệnh đã chạy | Kết quả quan sát |
| --- | --- | --- |
| **Backend (`couple-connect-backend`)** | `MAVEN_SKIP_RC=true JAVA_HOME=/usr/lib/jvm/java-21-openjdk mvn test` | **19/19 tests run, 0 failures, 0 errors, 0 skipped** (`BUILD SUCCESS`, gồm `ArchitectureLayerTest` 4/4, `CoupleConnectEndToEndIntegrationTest`, `MongoSchemaAndIndexIntegrationTest`, `CoupleGameServiceTest`, `GeofenceServiceTest`, ...) |
| **Mobile (`couple-connect-mobile`)** | `npm run typecheck && npm run lint && npm test` | **`tsc --noEmit`: 0 lỗi**, **`eslint .`: 0 lỗi** (đạt mọi rule ranh giới tầng), **Jest: 16/16 suites passed, 49/49 tests passed** |
| **Android Native (`:screen-time`)** | `JAVA_HOME=/usr/lib/jvm/java-21-openjdk ANDROID_HOME=/home/qhuy/Android/Sdk ./gradlew :screen-time:testDebugUnitTest` | **`BUILD SUCCESSFUL`** (bao gồm `UsageEventsAggregatorTest` và `GameSoundHelperTest`) |

---

## 3. Rủi ro còn lại & Ngưỡng cần chú ý về sau

1. **Giới hạn mở rộng ngang (> 1 backend instance)**: Hiện WebSocket lưu session in-memory trong `RealtimeLocationSocketHandler`. Nếu tăng lên từ 2 instance backend trở lên, cần chuyển sang Redis Pub/Sub (đúng với revisit trigger đã ghi trong `specs/001-couple-connect-core/plan.md`).
2. **Lịch sử vị trí có mật độ rất dày trong một ngày**: `GET /api/v1/locations/history` hiện trả toàn bộ điểm trong ngày (`List<LocationPointResponse>`). Hiện tại đã giới hạn tối đa 1 ngày/query và có index `idx_loc_user_recorded`; nếu về sau 1 ngày ghi hàng chục nghìn điểm, nên cân nhắc downsampling hoặc phân trang cursor.
3. **`getHistory` / `getNotifications` giữ nguyên hợp đồng**: Không thay đổi schema trả về nên client v0.3.3 đang cài trên máy thật vẫn tương thích ngược hoàn toàn với backend mới.

---

## 4. Cách tự kiểm chứng hiệu năng trên thiết bị & môi trường thật

1. **Kiểm tra MongoDB dùng Index thật (`IXSCAN` thay vì `COLLSCAN`)**:
   - Kết nối tới MongoDB bằng `mongosh` và chạy:
     - `db.devices.find({ userId: UUID("..."), active: true }).sort({ lastSyncAt: -1 }).limit(1).explain("executionStats")` → xác nhận `stage: "IXSCAN"` dùng `idx_device_user_active_sync`.
     - `db.location_records.find({ userId: UUID("..."), clientRecordId: { $in: [...] } }).explain("executionStats")` → xác nhận dùng `uq_loc_user_client`.
     - `db.notifications.find({ read: true, createdAt: { $lt: new Date() } }).explain("executionStats")` → xác nhận dùng `idx_notif_read_created`.
2. **Kiểm tra giảm tải HTTP Polling & WebSocket trên máy Android**:
   - Mở màn hình Bản đồ hoặc Cờ Caro khi chấm xanh **Realtime đang bật / Đã kết nối** sáng: theo dõi log access backend (hoặc tab Network/Flipper/Logcat), request `GET /locations/latest` giảm từ mỗi `10s` xuống `45s`, `GET /games/caro` từ `4s` xuống `20s`, trong khi nước đi và vị trí mới vẫn nhảy tức thì qua WebSocket.
3. **Kiểm tra WebView Bản đồ & Pin 24h**:
   - Trên thiết bị Android thật bật USB Debugging, chạy app khoảng 4–24h ở chế độ bình thường rồi kiểm tra:
     - `adb shell dumpsys batterystats com.coupleconnect.app` (đối chiếu mục tiêu `< 5%` pin/24h trong `NFR-002`).
     - Bật `Profile GPU Rendering` / `Layout Inspector` trên Android để xác nhận màn `MapScreen` không giật khi nhận điểm GPS liên tiếp nhờ `BlushTileMap` bỏ qua injection trùng lặp.
