import { PartnerBatteryStatus } from '@/domain/entities/models';

export interface CoupleMilestone {
  startedAtIso: string;
  daysTogether: number;
  daysUntilNextAnniversary: number;
  nextAnniversaryNumber: number;
  isAnniversaryToday: boolean;
  formattedStartDateVi: string;
}

export interface PartnerBatteryPresentation {
  label: string;
  isLow: boolean;
  isCharging: boolean;
}

const MS_PER_DAY = 86_400_000;

export function parseLocalDateParts(
  dateIso: string | null | undefined,
): { year: number; month: number; day: number } | null {
  if (!dateIso || typeof dateIso !== 'string') {
    return null;
  }
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateIso.trim());
  const yStr = match?.[1];
  const mStr = match?.[2];
  const dStr = match?.[3];
  if (!yStr || !mStr || !dStr) {
    return null;
  }
  const year = Number.parseInt(yStr, 10);
  const month = Number.parseInt(mStr, 10);
  const day = Number.parseInt(dStr, 10);
  if (month < 1 || month > 12 || day < 1 || day > daysInMonth(year, month)) {
    return null;
  }
  return { year, month, day };
}

export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function formatIsoLocalDate(year: number, month: number, day: number): string {
  const clampedDay = Math.min(Math.max(day, 1), daysInMonth(year, month));
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(clampedDay).padStart(2, '0')}`;
}

export function currentLocalDateIso(now = new Date()): string {
  return formatIsoLocalDate(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

/**
 * Calculates cumulative days together (inclusive, day 1 on start date)
 * and days remaining until the next yearly anniversary.
 */
export function calculateCoupleMilestone(
  startedAtIso: string | null | undefined,
  todayIso: string = currentLocalDateIso(),
): CoupleMilestone | null {
  const start = parseLocalDateParts(startedAtIso);
  const today = parseLocalDateParts(todayIso);
  if (!start || !today) {
    return null;
  }

  const startUtc = Date.UTC(start.year, start.month - 1, start.day);
  const todayUtc = Date.UTC(today.year, today.month - 1, today.day);
  const rawDiffDays = Math.floor((todayUtc - startUtc) / MS_PER_DAY);
  if (rawDiffDays < 0) {
    return null;
  }

  const daysTogether = rawDiffDays + 1;

  const annivThisYearDay = Math.min(start.day, daysInMonth(today.year, start.month));
  const annivThisYearUtc = Date.UTC(today.year, start.month - 1, annivThisYearDay);

  let daysUntilNextAnniversary: number;
  let nextAnniversaryNumber: number;
  let isAnniversaryToday = false;

  if (annivThisYearUtc === todayUtc && today.year > start.year) {
    daysUntilNextAnniversary = 0;
    nextAnniversaryNumber = today.year - start.year;
    isAnniversaryToday = true;
  } else if (annivThisYearUtc > todayUtc) {
    daysUntilNextAnniversary = Math.round((annivThisYearUtc - todayUtc) / MS_PER_DAY);
    nextAnniversaryNumber = Math.max(1, today.year - start.year);
  } else {
    const nextYear = today.year + 1;
    const annivNextYearDay = Math.min(start.day, daysInMonth(nextYear, start.month));
    const annivNextYearUtc = Date.UTC(nextYear, start.month - 1, annivNextYearDay);
    daysUntilNextAnniversary = Math.round((annivNextYearUtc - todayUtc) / MS_PER_DAY);
    nextAnniversaryNumber = nextYear - start.year;
  }

  const formattedStartDateVi = `${String(start.day).padStart(2, '0')}/${String(start.month).padStart(2, '0')}/${start.year}`;

  return {
    startedAtIso: formatIsoLocalDate(start.year, start.month, start.day),
    daysTogether,
    daysUntilNextAnniversary,
    nextAnniversaryNumber,
    isAnniversaryToday,
    formattedStartDateVi,
  };
}

export function formatPartnerBatteryLabel(
  battery: PartnerBatteryStatus | null | undefined,
): PartnerBatteryPresentation | null {
  if (!battery || battery.batteryPercent == null || Number.isNaN(battery.batteryPercent)) {
    return null;
  }
  const pct = Math.max(0, Math.min(100, Math.round(battery.batteryPercent)));
  const isCharging = Boolean(battery.batteryCharging);
  const isLow = !isCharging && pct <= 20;

  if (isCharging) {
    return {
      label: `⚡ Đang sạc ${pct}%`,
      isLow: false,
      isCharging: true,
    };
  }
  if (isLow) {
    return {
      label: `🪫 Pin yếu ${pct}%`,
      isLow: true,
      isCharging: false,
    };
  }
  return {
    label: `🔋 ${pct}% · Chưa sạc`,
    isLow: false,
    isCharging: false,
  };
}
