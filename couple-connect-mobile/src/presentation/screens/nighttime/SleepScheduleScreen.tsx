import React, { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { ResponsiveScreen } from '@/presentation/layouts/ResponsiveScreen';
import {
  Card,
  PrimaryButton,
  SecondaryButton,
  TextField,
  ToggleRow,
} from '@/presentation/components/ui/BlushPrimitives';
import {
  useSleepScheduleMutation,
  useSleepScheduleQuery,
} from '@/presentation/hooks/useCoupleConnect';
import { toUserMessage } from '@/shared/errors/AppError';

export function SleepScheduleScreen() {
  const router = useRouter();
  const scheduleQuery = useSleepScheduleQuery();
  const mutation = useSleepScheduleMutation();

  const [bedtime, setBedtime] = useState('23:00');
  const [wakeTime, setWakeTime] = useState('07:00');
  const [timezone, setTimezone] = useState(
    Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Ho_Chi_Minh',
  );
  const [reminderEnabled, setReminderEnabled] = useState(true);
  const [reminderMinutes, setReminderMinutes] = useState('15');
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    if (scheduleQuery.data) {
      setBedtime(scheduleQuery.data.expectedBedtime);
      setWakeTime(scheduleQuery.data.expectedWakeTime);
      setTimezone(scheduleQuery.data.timezone);
      setReminderEnabled(scheduleQuery.data.bedtimeReminderEnabled);
      setReminderMinutes(String(scheduleQuery.data.reminderMinutesBefore));
    }
  }, [scheduleQuery.data]);

  const handleSave = async () => {
    setMessage(null);
    const hhmm = /^([01]\d|2[0-3]):[0-5]\d$/;
    if (!hhmm.test(bedtime.trim()) || !hhmm.test(wakeTime.trim())) {
      setMessage('Giờ cần đúng định dạng HH:mm (ví dụ: 23:00 và 07:00).');
      return;
    }
    try {
      await mutation.mutateAsync({
        expectedBedtime: bedtime.trim(),
        expectedWakeTime: wakeTime.trim(),
        timezone: timezone.trim() || 'Asia/Ho_Chi_Minh',
        bedtimeReminderEnabled: reminderEnabled,
        reminderMinutesBefore: Math.min(Math.max(Number.parseInt(reminderMinutes, 10) || 15, 5), 120),
      });
      setMessage('Đã lưu lịch giờ ngủ dự kiến.');
    } catch (err) {
      setMessage(toUserMessage(err));
    }
  };

  return (
    <ResponsiveScreen grouped>
      <View className="pt-5 pb-6 gap-4">
        <View className="flex-row items-center justify-between">
          <Text className="text-2xl font-bold text-foreground">Lịch trình ngủ dự kiến</Text>
          <SecondaryButton label="Quay lại" onPress={() => router.back()} />
        </View>

        <Card>
          <TextField
            label="Giờ đi ngủ dự kiến (HH:mm)"
            value={bedtime}
            onChangeText={setBedtime}
            placeholder="23:00"
          />
          <TextField
            label="Giờ thức dậy dự kiến (HH:mm)"
            value={wakeTime}
            onChangeText={setWakeTime}
            placeholder="07:00"
          />
          <TextField
            label="Múi giờ"
            value={timezone}
            onChangeText={setTimezone}
            placeholder="Asia/Ho_Chi_Minh"
            autoCapitalize="none"
          />
          <ToggleRow
            title="Nhắc trước giờ đi ngủ"
            description="Nhận thông báo nhắc nhẹ khi sắp đến giờ nghỉ ngơi"
            value={reminderEnabled}
            onValueChange={setReminderEnabled}
          />
          <TextField
            label="Số phút nhắc trước (5–120)"
            value={reminderMinutes}
            onChangeText={setReminderMinutes}
            keyboardType="numeric"
          />

          {message ? (
            <Text className="mb-3 text-sm font-medium text-primary-softText">{message}</Text>
          ) : null}

          <PrimaryButton label="Lưu lịch trình" onPress={handleSave} loading={mutation.isPending} />
        </Card>
      </View>
    </ResponsiveScreen>
  );
}
