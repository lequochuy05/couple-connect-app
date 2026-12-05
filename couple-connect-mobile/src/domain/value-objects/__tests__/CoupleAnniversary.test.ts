import {
  calculateCoupleMilestone,
  formatPartnerBatteryLabel,
} from '@/domain/value-objects/CoupleAnniversary';

describe('CoupleAnniversary value objects', () => {
  it('computes love days together and upcoming anniversary countdown accurately', () => {
    const milestone = calculateCoupleMilestone('2025-11-20', '2026-12-05');
    expect(milestone).toEqual({
      startedAtIso: '2025-11-20',
      daysTogether: 381,
      daysUntilNextAnniversary: 350,
      nextAnniversaryNumber: 2,
      isAnniversaryToday: false,
      formattedStartDateVi: '20/11/2025',
    });
  });

  it('detects yearly anniversary on the exact matching date after year 1', () => {
    const exactAnniv = calculateCoupleMilestone('2024-12-05', '2026-12-05');
    expect(exactAnniv).toEqual({
      startedAtIso: '2024-12-05',
      daysTogether: 731,
      daysUntilNextAnniversary: 0,
      nextAnniversaryNumber: 2,
      isAnniversaryToday: true,
      formattedStartDateVi: '05/12/2024',
    });

    const firstDay = calculateCoupleMilestone('2026-12-05', '2026-12-05');
    expect(firstDay?.daysTogether).toBe(1);
    expect(firstDay?.isAnniversaryToday).toBe(false);
    expect(firstDay?.nextAnniversaryNumber).toBe(1);
    expect(firstDay?.daysUntilNextAnniversary).toBe(365);
  });

  it('returns null for invalid or future start dates', () => {
    expect(calculateCoupleMilestone(null, '2026-12-05')).toBeNull();
    expect(calculateCoupleMilestone('2026-02-30', '2026-12-05')).toBeNull();
    expect(calculateCoupleMilestone('2027-01-01', '2026-12-05')).toBeNull();
  });

  it('formats partner battery charging, normal, and low-battery warnings cleanly', () => {
    expect(
      formatPartnerBatteryLabel({
        batteryPercent: 85,
        batteryCharging: true,
        updatedAt: '2026-12-05T02:00:00Z',
      }),
    ).toEqual({
      label: '⚡ Đang sạc 85%',
      isLow: false,
      isCharging: true,
    });

    expect(
      formatPartnerBatteryLabel({
        batteryPercent: 14,
        batteryCharging: false,
        updatedAt: '2026-12-05T02:00:00Z',
      }),
    ).toEqual({
      label: '🪫 Pin yếu 14%',
      isLow: true,
      isCharging: false,
    });

    expect(
      formatPartnerBatteryLabel({
        batteryPercent: 64,
        batteryCharging: false,
        updatedAt: '2026-12-05T02:00:00Z',
      }),
    ).toEqual({
      label: '🔋 64% · Chưa sạc',
      isLow: false,
      isCharging: false,
    });

    expect(formatPartnerBatteryLabel(null)).toBeNull();
  });
});
