/**
 * Strictly factual telemetry statuses (Constitution Principle III).
 * Never add awake/asleep inference labels.
 */
export type TelemetryStatus =
  | 'AVAILABLE'
  | 'NO_RECORDED_USAGE'
  | 'PERMISSION_REVOKED'
  | 'SHARING_DISABLED'
  | 'OFFLINE_UNKNOWN';

export type OsPermissionStatus =
  | 'GRANTED'
  | 'DENIED'
  | 'REVOKED'
  | 'UNAVAILABLE'
  | 'UNKNOWN';

export const TELEMETRY_STATUS_LABELS: Record<TelemetryStatus, string> = {
  AVAILABLE: 'Có dữ liệu thống kê',
  NO_RECORDED_USAGE: 'Không ghi nhận hoạt động ứng dụng',
  PERMISSION_REVOKED: 'Chưa cấp quyền Usage Access',
  SHARING_DISABLED: 'Đối phương đang tắt chia sẻ',
  OFFLINE_UNKNOWN: 'Chưa đồng bộ (thiết bị ngoại tuyến)',
};

export const NIGHTTIME_DISCLAIMER =
  'Chỉ phản ánh thời lượng mở ứng dụng ghi nhận từ Android, không suy đoán trạng thái ngủ hay thức.';
