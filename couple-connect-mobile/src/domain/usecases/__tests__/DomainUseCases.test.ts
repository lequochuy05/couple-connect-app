import {
  ActivityUseCases,
  AuthUseCases,
  CoupleUseCases,
} from '@/domain/usecases/usecases';
import {
  describeNighttimeFactual,
  formatDurationVi,
  formatNightSpanVi,
  formatShortDateVi,
  sanitizeInviteCode,
} from '@/domain/value-objects/NighttimeStats';
import {
  ActivityRepository,
  AuthRepository,
  CoupleRepository,
} from '@/domain/repositories/repositories';
import { FactualNighttimeSummary } from '@/domain/entities/models';

describe('Domain Value Objects & UseCases', () => {
  it('sanitizes couple invite codes cleanly and rejects invalid short codes', async () => {
    expect(sanitizeInviteCode(' abcd-2345 ')).toBe('ABCD2345');

    const coupleRepo: CoupleRepository = {
      createInvitation: jest.fn(),
      listPendingInvitations: jest.fn(),
      acceptInvitation: jest.fn().mockResolvedValue({
        pairId: 'pair-1',
        status: 'ACTIVE',
        pairedAt: '2026-12-04T00:00:00Z',
        partner: {
          id: 'u2',
          email: 'partner@example.com',
          displayName: 'Linh',
          avatarKey: null,
          timezone: 'Asia/Ho_Chi_Minh',
        },
        selfPermissions: {
          locationSharingEnabled: true,
          screenTimeSharingEnabled: true,
          osLocationStatus: 'GRANTED',
          osUsageAccessStatus: 'GRANTED',
        },
        partnerPermissions: {
          locationSharingEnabled: true,
          screenTimeSharingEnabled: true,
          osLocationStatus: 'GRANTED',
          osUsageAccessStatus: 'GRANTED',
        },
      }),
      rejectInvitation: jest.fn(),
      getMyCouple: jest.fn(),
      updateAnniversary: jest.fn(),
      disconnect: jest.fn(),
    };

    const useCases = new CoupleUseCases(coupleRepo);
    expect(() => useCases.acceptInvitation('abc')).toThrow('Mã mời');
    await useCases.acceptInvitation('ab-cd 2345');
    expect(coupleRepo.acceptInvitation).toHaveBeenCalledWith('ABCD2345');
  });

  it('normalizes email and enforces 8-char minimum on password change', async () => {
    const authRepo: AuthRepository = {
      restoreSession: jest.fn(),
      register: jest.fn(),
      login: jest.fn(),
      logout: jest.fn(),
      getProfile: jest.fn(),
      updateProfile: jest.fn(),
      changePassword: jest.fn().mockResolvedValue(undefined),
      registerCurrentDevice: jest.fn(),
    };
    const auth = new AuthUseCases(authRepo);
    await auth.login('  Alice@Example.com ', 'secret123');
    expect(authRepo.login).toHaveBeenCalledWith({
      email: 'alice@example.com',
      password: 'secret123',
    });
    expect(() => auth.changePassword('oldpass123', 'short')).toThrow('ít nhất 8 ký tự');
  });

  it('clamps nighttime report days between 1 and 30 and emits strictly factual text without awake/asleep inference', async () => {
    const activityRepo: ActivityRepository = {
      getSleepSchedule: jest.fn(),
      upsertSleepSchedule: jest.fn(),
      getDailyActivity: jest.fn(),
      getNighttimeReport: jest.fn().mockResolvedValue({ selfDays: [], partnerDays: [] }),
    };
    const activity = new ActivityUseCases(activityRepo);
    await activity.getNighttimeReport('2026-12-04', 99);
    expect(activityRepo.getNighttimeReport).toHaveBeenCalledWith('2026-12-04', 30);

    const summary: FactualNighttimeSummary = {
      localDate: '2026-12-04',
      timezone: 'Asia/Ho_Chi_Minh',
      expectedBedtime: '23:00',
      expectedWakeTime: '07:00',
      postBedtimeUsageMs: 5_400_000,
      lastRecordedActivityAt: '2026-12-03T19:30:00Z',
      lastRecordedAppLabel: 'TikTok',
      telemetryStatus: 'AVAILABLE',
    };

    const text = describeNighttimeFactual(summary);
    expect(formatDurationVi(5_400_000)).toBe('1g 30p');
    expect(text).toContain('TikTok');
    expect(text.toLowerCase()).not.toContain('awake');
    expect(text.toLowerCase()).not.toContain('asleep');
    expect(text.toLowerCase()).not.toContain('đang thức');
    expect(text.toLowerCase()).not.toContain('đang ngủ say');

    expect(
      describeNighttimeFactual({
        ...summary,
        postBedtimeUsageMs: 0,
        lastRecordedActivityAt: null,
        lastRecordedAppLabel: null,
      }),
    ).toBe('Không ghi nhận sử dụng thiết bị trong khung giờ đi ngủ dự kiến.');

    expect(formatShortDateVi('2026-12-04', '2026-12-04')).toEqual({
      title: 'Hôm nay · 04/12',
      shortLabel: '04/12',
    });
    expect(formatShortDateVi('2026-12-03', '2026-12-04')).toEqual({
      title: 'Hôm qua · 03/12',
      shortLabel: '03/12',
    });
    expect(formatShortDateVi('2026-11-29', '2026-12-04')).toEqual({
      title: 'CN · 29/11',
      shortLabel: '29/11',
    });

    expect(formatNightSpanVi('2026-12-19', '23:30', '07:00', '2026-12-19')).toEqual({
      title: 'Đêm qua · 18/12 → 19/12',
      spanLabel: 'Đêm 18/12 → 19/12',
      shortLabel: '18–19',
    });
    expect(formatNightSpanVi('2026-12-17', '23:30', '07:00', '2026-12-19')).toEqual({
      title: 'Đêm 16/12 → 17/12',
      spanLabel: 'Đêm 16/12 → 17/12',
      shortLabel: '16–17',
    });
    expect(formatNightSpanVi('2026-12-01', '23:00', '07:00', '2026-12-19')).toEqual({
      title: 'Đêm 30/11 → 01/12',
      spanLabel: 'Đêm 30/11 → 01/12',
      shortLabel: '30–01',
    });
    expect(formatNightSpanVi('2026-12-19', '01:00', '07:00', '2026-12-19')).toEqual({
      title: 'Hôm nay · 19/12',
      spanLabel: 'Hôm nay · 19/12',
      shortLabel: '19/12',
    });
  });
});
