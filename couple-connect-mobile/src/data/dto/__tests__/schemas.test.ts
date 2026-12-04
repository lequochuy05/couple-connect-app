import {
  geofenceSchema,
  inviteCodeSchema,
  loginSchema,
  registerSchema,
  sleepScheduleSchema,
} from '@/data/dto/schemas';

describe('Data Zod Schemas', () => {
  it('validates login and registration payloads', () => {
    expect(loginSchema.safeParse({ email: 'a@example.com', password: '123' }).success).toBe(true);
    expect(loginSchema.safeParse({ email: 'bad', password: '123' }).success).toBe(false);
    expect(
      registerSchema.safeParse({
        displayName: 'Linh',
        email: 'linh@example.com',
        password: 'Password123',
        timezone: 'Asia/Ho_Chi_Minh',
      }).success,
    ).toBe(true);
  });

  it('normalizes invite code and validates sleep schedule & geofence bounds', () => {
    const inv = inviteCodeSchema.parse({ inviteCode: 'ab12-cd34' });
    expect(inv.inviteCode).toBe('AB12CD34');

    expect(
      sleepScheduleSchema.safeParse({
        expectedBedtime: '23:00',
        expectedWakeTime: '07:00',
        timezone: 'Asia/Ho_Chi_Minh',
        bedtimeReminderEnabled: true,
        reminderMinutesBefore: 15,
      }).success,
    ).toBe(true);

    expect(
      sleepScheduleSchema.safeParse({
        expectedBedtime: '25:99',
        expectedWakeTime: '07:00',
        timezone: 'UTC',
        bedtimeReminderEnabled: true,
        reminderMinutesBefore: 15,
      }).success,
    ).toBe(false);

    expect(geofenceSchema.safeParse({ label: 'Home', radiusMeters: '150' }).success).toBe(true);
    expect(geofenceSchema.safeParse({ label: 'TooSmall', radiusMeters: '10' }).success).toBe(false);
  });
});
