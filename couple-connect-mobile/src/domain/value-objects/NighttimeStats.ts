import { FactualNighttimeSummary } from '@/domain/entities/models';
import { TELEMETRY_STATUS_LABELS } from '@/shared/constants/telemetry';
import { formatAppDisplayName } from '@/shared/utils/appLabels';

export function formatDurationVi(ms: number | null | undefined): string {
  if (ms === null || ms === undefined || ms < 0) return '--';
  const totalMinutes = Math.floor(ms / 60_000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours <= 0) {
    return `${minutes} phút`;
  }
  return minutes > 0 ? `${hours}g ${minutes}p` : `${hours} giờ`;
}

export function formatTimeLocal(iso: string | null | undefined, timezone?: string): string {
  if (!iso) return '--:--';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '--:--';
  try {
    return new Intl.DateTimeFormat('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
      timeZone: timezone || undefined,
    }).format(date);
  } catch {
    const h = String(date.getHours()).padStart(2, '0');
    const m = String(date.getMinutes()).padStart(2, '0');
    return `${h}:${m}`;
  }
}

export function formatRelativeSync(iso: string | null | undefined): string {
  if (!iso) return 'Chưa có đồng bộ';
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return 'Không rõ thời gian';
  const diffMin = Math.max(0, Math.floor((Date.now() - ts) / 60_000));
  if (diffMin < 1) return 'Vừa cập nhật';
  if (diffMin < 60) return `${diffMin} phút trước`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour} giờ trước`;
  return `${Math.floor(diffHour / 24)} ngày trước`;
}

export function sanitizeInviteCode(raw: string): string {
  return raw.trim().replace(/[-\s]/g, '').toUpperCase();
}

export function describeNighttimeFactual(summary: FactualNighttimeSummary): string {
  if (summary.telemetryStatus !== 'AVAILABLE') {
    return TELEMETRY_STATUS_LABELS[summary.telemetryStatus];
  }
  const usageMs = summary.postBedtimeUsageMs ?? 0;
  if (usageMs <= 0) {
    return 'Không ghi nhận sử dụng thiết bị trong khung giờ đi ngủ dự kiến.';
  }
  const usage = formatDurationVi(usageMs);
  const appPart = summary.lastRecordedAppLabel
    ? ` (${formatAppDisplayName(summary.lastRecordedAppLabel)})`
    : '';
  if (summary.lastRecordedActivityAt) {
    const lastAt = formatTimeLocal(summary.lastRecordedActivityAt, summary.timezone);
    return `Ghi nhận ${usage} dùng máy sau giờ đi ngủ, tắt máy đi ngủ lúc ${lastAt}${appPart}.`;
  }
  return `Ghi nhận ${usage} sử dụng trong khung giờ ngủ dự kiến.`;
}

export function todayLocalDateIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

const VI_WEEKDAYS = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'] as const;

export function formatShortDateVi(
  localDateIso: string,
  todayIso = todayLocalDateIso(),
): { title: string; shortLabel: string } {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(localDateIso.trim());
  if (!match) {
    return { title: localDateIso, shortLabel: localDateIso };
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const shortLabel = `${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}`;

  if (localDateIso === todayIso) {
    return { title: `Hôm nay · ${shortLabel}`, shortLabel };
  }

  const targetUtc = Date.UTC(year, month - 1, day);
  const todayMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(todayIso.trim());
  if (todayMatch) {
    const todayUtc = Date.UTC(
      Number(todayMatch[1]),
      Number(todayMatch[2]) - 1,
      Number(todayMatch[3]),
    );
    if (todayUtc - targetUtc === 86_400_000) {
      return { title: `Hôm qua · ${shortLabel}`, shortLabel };
    }
  }

  const weekday = VI_WEEKDAYS[new Date(targetUtc).getUTCDay()];
  return { title: `${weekday} · ${shortLabel}`, shortLabel };
}

export function formatNightSpanVi(
  localDateIso: string,
  expectedBedtime?: string | null,
  expectedWakeTime?: string | null,
  todayIso = todayLocalDateIso(),
): { title: string; spanLabel: string; shortLabel: string } {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(localDateIso.trim());
  if (!match) {
    const fallback = formatShortDateVi(localDateIso, todayIso);
    return { title: fallback.title, spanLabel: fallback.title, shortLabel: fallback.shortLabel };
  }

  const crossMidnight =
    expectedBedtime && expectedWakeTime ? expectedBedtime > expectedWakeTime : true;
  if (!crossMidnight) {
    const sameDay = formatShortDateVi(localDateIso, todayIso);
    return { title: sameDay.title, spanLabel: sameDay.title, shortLabel: sameDay.shortLabel };
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const prevDate = new Date(Date.UTC(year, month - 1, day) - 86_400_000);
  const prevDD = String(prevDate.getUTCDate()).padStart(2, '0');
  const prevMM = String(prevDate.getUTCMonth() + 1).padStart(2, '0');
  const curDD = String(day).padStart(2, '0');
  const curMM = String(month).padStart(2, '0');

  const spanLabel = `Đêm ${prevDD}/${prevMM} → ${curDD}/${curMM}`;
  const shortLabel = `${prevDD}–${curDD}`;
  const title =
    localDateIso === todayIso ? `Đêm qua · ${prevDD}/${prevMM} → ${curDD}/${curMM}` : spanLabel;

  return { title, spanLabel, shortLabel };
}
