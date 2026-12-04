import { z } from 'zod';

export const loginSchema = z.object({
  email: z.string().trim().email('Email không hợp lệ'),
  password: z.string().min(1, 'Vui lòng nhập mật khẩu'),
});

export const registerSchema = z.object({
  displayName: z.string().trim().min(2, 'Tên hiển thị tối thiểu 2 ký tự').max(80, 'Tối đa 80 ký tự'),
  email: z.string().trim().email('Email không hợp lệ').max(255),
  password: z.string().min(8, 'Mật khẩu tối thiểu 8 ký tự').max(128),
  timezone: z.string().trim().min(1, 'Múi giờ không hợp lệ').max(64),
});

export const profileSchema = z.object({
  displayName: z.string().trim().min(2, 'Tên hiển thị tối thiểu 2 ký tự').max(80),
  timezone: z.string().trim().min(1).max(64),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Nhập mật khẩu hiện tại'),
  newPassword: z.string().min(8, 'Mật khẩu mới tối thiểu 8 ký tự').max(128),
});

export const inviteCodeSchema = z.object({
  inviteCode: z
    .string()
    .trim()
    .transform((v) => v.replace(/[-\s]/g, '').toUpperCase())
    .pipe(z.string().min(6, 'Mã mời từ 6 đến 16 ký tự').max(16, 'Mã mời tối đa 16 ký tự')),
});

export const geofenceSchema = z.object({
  label: z.string().trim().min(1, 'Nhập tên địa điểm').max(60, 'Tối đa 60 ký tự'),
  radiusMeters: z.coerce
    .number({ invalid_type_error: 'Bán kính phải là số' })
    .min(50, 'Tối thiểu 50 mét')
    .max(10000, 'Tối đa 10.000 mét'),
});

const HH_MM_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

export const sleepScheduleSchema = z.object({
  expectedBedtime: z.string().regex(HH_MM_REGEX, 'Định dạng giờ dạng HH:mm (vd: 23:00)'),
  expectedWakeTime: z.string().regex(HH_MM_REGEX, 'Định dạng giờ dạng HH:mm (vd: 07:00)'),
  timezone: z.string().trim().min(1).max(64),
  bedtimeReminderEnabled: z.boolean(),
  reminderMinutesBefore: z.coerce.number().min(5, 'Từ 5 đến 120 phút').max(120, 'Từ 5 đến 120 phút'),
});

export const deleteAccountSchema = z.object({
  currentPassword: z.string().min(1, 'Vui lòng nhập mật khẩu xác nhận'),
});

export type LoginFormValues = z.infer<typeof loginSchema>;
export type RegisterFormValues = z.infer<typeof registerSchema>;
export type ProfileFormValues = z.infer<typeof profileSchema>;
export type ChangePasswordFormValues = z.infer<typeof changePasswordSchema>;
export type InviteCodeFormValues = z.infer<typeof inviteCodeSchema>;
export type GeofenceFormValues = z.infer<typeof geofenceSchema>;
export type SleepScheduleFormValues = z.infer<typeof sleepScheduleSchema>;
export type DeleteAccountFormValues = z.infer<typeof deleteAccountSchema>;
