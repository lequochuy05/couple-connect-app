import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { BellRing, CalendarClock, MoonStar } from 'lucide-react-native';
import { ResponsiveScreen } from '@/presentation/layouts/ResponsiveScreen';
import {
  Badge,
  Card,
  PrimaryButton,
  SecondaryButton,
  SectionHeader,
  TelemetryBadge,
  TextField,
} from '@/presentation/components/ui/BlushPrimitives';
import { ErrorState, LoadingState } from '@/presentation/components/states/StateViews';
import { BLUSH_COLORS } from '@/presentation/theme/colors';
import {
  useDailyActivityQuery,
  useNighttimeReportQuery,
  useNotificationMutations,
  useSleepScheduleQuery,
} from '@/presentation/hooks/useCoupleConnect';
import {
  describeNighttimeFactual,
  formatDurationVi,
  formatNightSpanVi,
  formatTimeLocal,
  todayLocalDateIso,
} from '@/domain/value-objects/NighttimeStats';
import { formatAppDisplayName } from '@/shared/utils/appLabels';
import { NIGHTTIME_DISCLAIMER, TELEMETRY_STATUS_LABELS } from '@/shared/constants/telemetry';
import { useSessionStore } from '@/presentation/stores/useSessionStore';
import { toUserMessage } from '@/shared/errors/AppError';

const NUDGE_PRESETS = [
  'Ngủ sớm đi nha 🌙',
  'Khuya rồi, tắt máy nghỉ ngơi nào 😴',
  'Ngủ ngoan, mai gặp nhé 💕',
] as const;

const WAKEUP_PRESETS = [
  'Dậy thôi nào, trễ giờ rồi ☀️',
  'Báo thức người thương ơi, dậy đi nào ⏰',
  'Chào buổi sáng, mở mắt ra nhé 💕',
] as const;

export function NighttimeScreen() {
  const router = useRouter();
  const { partnerName } = useSessionStore();
  const dailyActivity = useDailyActivityQuery(todayLocalDateIso());
  const nighttimeReport = useNighttimeReportQuery(7);
  const sleepSchedule = useSleepScheduleQuery();
  const { sendBedtimeNudge, sendWakeUpCall } = useNotificationMutations();
  const [alarmMode, setAlarmMode] = useState<'BEDTIME' | 'WAKEUP'>('BEDTIME');
  const [nudgeMessage, setNudgeMessage] = useState<string>(NUDGE_PRESETS[0]);
  const [nudgeFeedback, setNudgeFeedback] = useState<string | null>(null);

  const partnerToday = dailyActivity.data?.partner;
  const activePresets = alarmMode === 'WAKEUP' ? WAKEUP_PRESETS : NUDGE_PRESETS;
  const isSending = alarmMode === 'WAKEUP' ? sendWakeUpCall.isPending : sendBedtimeNudge.isPending;

  const handleModeChange = (nextMode: 'BEDTIME' | 'WAKEUP') => {
    setAlarmMode(nextMode);
    setNudgeFeedback(null);
    setNudgeMessage(nextMode === 'WAKEUP' ? WAKEUP_PRESETS[0] : NUDGE_PRESETS[0]);
  };

  const handleSendNudge = async () => {
    setNudgeFeedback(null);
    try {
      if (alarmMode === 'WAKEUP') {
        await sendWakeUpCall.mutateAsync(nudgeMessage);
        setNudgeFeedback(`Đã gửi chuông gọi dậy tới ${partnerName ?? 'người yêu'}!`);
      } else {
        await sendBedtimeNudge.mutateAsync(nudgeMessage);
        setNudgeFeedback(`Đã gửi lời nhắc đi ngủ tới ${partnerName ?? 'người yêu'}!`);
      }
    } catch (err) {
      setNudgeFeedback(toUserMessage(err));
    }
  };

  return (
    <ResponsiveScreen grouped>
      <View className="pt-4 pb-6 gap-4">
        <View className="flex-row items-center justify-between gap-2">
          <View className="flex-1 pr-2">
            <Text className="text-xs font-medium text-muted">Thống kê thực tế theo lịch trình ngủ</Text>
            <Text className="text-[24px] leading-[30px] font-bold text-foreground">
              Hoạt động ban đêm
            </Text>
          </View>
          <MoonStar size={22} color={BLUSH_COLORS.primary} />
        </View>

        <Card variant="tint">
          <SectionHeader
            title={
              alarmMode === 'WAKEUP'
                ? `Gọi ${partnerName ?? 'người yêu'} dậy ☀️`
                : `Nhắc ${partnerName ?? 'người yêu'} đi ngủ 🌙`
            }
            subtitle={
              alarmMode === 'WAKEUP'
                ? 'Phát chuông gọi dậy (thuc_day) & rung mạnh trên máy đối phương'
                : 'Phát chuông đi ngủ (di_ngu) & rung mạnh trên máy đối phương'
            }
            rightAction={<BellRing size={18} color={BLUSH_COLORS.primary} />}
          />
          <View className="mb-3 flex-row gap-2">
            <Pressable
              onPress={() => handleModeChange('BEDTIME')}
              className={`flex-1 items-center rounded-2xl border py-2 ${
                alarmMode === 'BEDTIME'
                  ? 'border-primary bg-primary'
                  : 'border-borderStrong bg-surface'
              }`}
            >
              <Text
                className={`text-xs font-semibold ${
                  alarmMode === 'BEDTIME' ? 'text-white' : 'text-foreground'
                }`}
              >
                🌙 Nhắc đi ngủ
              </Text>
            </Pressable>
            <Pressable
              onPress={() => handleModeChange('WAKEUP')}
              className={`flex-1 items-center rounded-2xl border py-2 ${
                alarmMode === 'WAKEUP'
                  ? 'border-primary bg-primary'
                  : 'border-borderStrong bg-surface'
              }`}
            >
              <Text
                className={`text-xs font-semibold ${
                  alarmMode === 'WAKEUP' ? 'text-white' : 'text-foreground'
                }`}
              >
                ☀️ Gọi dậy
              </Text>
            </Pressable>
          </View>
          <View className="mb-3 flex-row flex-wrap gap-2">
            {activePresets.map((preset) => {
              const selected = nudgeMessage === preset;
              return (
                <Pressable
                  key={preset}
                  onPress={() => setNudgeMessage(preset)}
                  className={`rounded-full border px-3 py-1.5 ${
                    selected ? 'border-primary bg-primary' : 'border-borderStrong bg-surface'
                  }`}
                >
                  <Text className={`text-xs font-semibold ${selected ? 'text-white' : 'text-foreground'}`}>
                    {preset}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <TextField
            label="Lời nhắn gửi kèm"
            value={nudgeMessage}
            onChangeText={setNudgeMessage}
            placeholder={
              alarmMode === 'WAKEUP' ? 'Nhập lời gọi dậy...' : 'Nhập lời nhắc nhở...'
            }
            maxLength={200}
          />
          <PrimaryButton
            label={
              alarmMode === 'WAKEUP'
                ? `Gọi ${partnerName ?? 'người yêu'} dậy ngay ☀️`
                : `Gửi lời nhắc tới ${partnerName ?? 'người yêu'}`
            }
            onPress={handleSendNudge}
            loading={isSending}
          />
          {nudgeFeedback ? (
            <Text className="mt-2.5 text-xs font-semibold text-primary-softText">{nudgeFeedback}</Text>
          ) : null}
        </Card>

        <Card variant="tint">
          <SectionHeader
            title="Giờ đi ngủ dự kiến của bạn"
            subtitle="Làm mốc tính thời lượng mở máy ban đêm"
            rightAction={<CalendarClock size={18} color={BLUSH_COLORS.primary} />}
          />
          {sleepSchedule.data ? (
            <View className="mb-3 flex-row gap-2">
              <Badge label={`Đi ngủ: ${sleepSchedule.data.expectedBedtime}`} tone="blush" />
              <Badge label={`Thức dậy: ${sleepSchedule.data.expectedWakeTime}`} tone="neutral" />
            </View>
          ) : null}
          <SecondaryButton
            label="Chỉnh giờ ngủ dự kiến"
            onPress={() => router.push('/sleep-schedule')}
          />
        </Card>

        {dailyActivity.isLoading ? (
          <LoadingState label="Đang tải báo cáo ban đêm..." />
        ) : dailyActivity.isError ? (
          <ErrorState
            message={toUserMessage(dailyActivity.error)}
            onRetry={() => dailyActivity.refetch()}
          />
        ) : partnerToday ? (
          <Card variant="hero">
            <View className="flex-row flex-wrap items-center justify-between gap-2">
              <Text className="flex-1 pr-2 text-xs font-semibold uppercase tracking-wider text-white/80" numberOfLines={1}>
                Báo cáo sáng nay · {partnerName ?? 'Người yêu'}
              </Text>
              <TelemetryBadge status={partnerToday.telemetryStatus} />
            </View>

            <View className="mt-4 gap-2">
              <Text className="text-2xl font-bold text-white">
                {partnerToday.telemetryStatus === 'AVAILABLE'
                  ? formatDurationVi(partnerToday.postBedtimeUsageMs ?? 0)
                  : 'Không có thống kê'}
              </Text>
              <Text className="text-sm leading-5 text-white/90">
                {describeNighttimeFactual(partnerToday)}
              </Text>
              <View className="mt-2 flex-row flex-wrap gap-3 border-t border-white/15 pt-3">
                <Text className="text-xs text-white/75">
                  {formatNightSpanVi(
                    partnerToday.localDate,
                    partnerToday.expectedBedtime,
                    partnerToday.expectedWakeTime,
                  ).spanLabel}
                </Text>
                <Text className="text-xs text-white/75">
                  Mốc dự kiến: {partnerToday.expectedBedtime ?? '--:--'} →{' '}
                  {partnerToday.expectedWakeTime ?? '--:--'}
                </Text>
                <Text className="text-xs text-white/90 font-semibold">
                  {partnerToday.telemetryStatus !== 'AVAILABLE'
                    ? 'Chưa có dữ liệu'
                    : partnerToday.lastRecordedActivityAt && (partnerToday.postBedtimeUsageMs ?? 0) > 0
                      ? `Giờ tắt máy đi ngủ: ${formatTimeLocal(partnerToday.lastRecordedActivityAt, partnerToday.timezone)}${partnerToday.lastRecordedAppLabel ? ` (${formatAppDisplayName(partnerToday.lastRecordedAppLabel)})` : ''}`
                      : `Giờ tắt máy đi ngủ: Đúng giờ (trước ${partnerToday.expectedBedtime ?? '23:00'})`}
                </Text>
              </View>
            </View>
          </Card>
        ) : null}

        <Card>
          <Text className="text-xs leading-5 text-muted">{NIGHTTIME_DISCLAIMER}</Text>
        </Card>

        <Card>
          <SectionHeader
            title={`Lịch sử 7 đêm gần đây (${partnerName ?? 'Người yêu'})`}
            subtitle="Thống kê xuyên đêm (từ giờ đi ngủ đến giờ thức dậy)"
          />
          {nighttimeReport.isLoading ? (
            <LoadingState />
          ) : (nighttimeReport.data?.partnerDays ?? []).length === 0 ? (
            <Text className="text-sm text-muted">Chưa có dữ liệu chia sẻ từ đối phương trong 7 ngày qua.</Text>
          ) : (
            (() => {
              const partnerDays = nighttimeReport.data?.partnerDays ?? [];
              const chronologicalDays = [...partnerDays].sort((a, b) =>
                a.localDate.localeCompare(b.localDate),
              );
              const maxUsageMs = Math.max(
                3_600_000,
                ...partnerDays.map((d) =>
                  d.telemetryStatus === 'AVAILABLE' ? (d.postBedtimeUsageMs ?? 0) : 0,
                ),
              );

              return (
                <View>
                  {/* 7-Night Mini Bar Chart */}
                  <View className="mb-4 flex-row items-end justify-between rounded-2xl bg-primary-tint px-3 py-3.5">
                    {chronologicalDays.map((day) => {
                      const available = day.telemetryStatus === 'AVAILABLE';
                      const ms = available ? (day.postBedtimeUsageMs ?? 0) : 0;
                      const mins = Math.floor(ms / 60_000);
                      const barHeight = available
                        ? Math.max(6, Math.round((ms / maxUsageMs) * 56))
                        : 4;
                      const barColor = !available
                        ? '#e5d4de'
                        : ms === 0
                          ? '#86efac'
                          : BLUSH_COLORS.primary;
                      const { shortLabel } = formatNightSpanVi(
                        day.localDate,
                        day.expectedBedtime,
                        day.expectedWakeTime,
                      );

                      return (
                        <View key={`bar-${day.localDate}`} className="flex-1 items-center">
                          <Text className="mb-1 text-[10px] font-semibold text-muted">
                            {available ? `${mins}p` : '–'}
                          </Text>
                          <View className="h-[60px] justify-end">
                            <View
                              style={{
                                width: 14,
                                height: barHeight,
                                borderRadius: 7,
                                backgroundColor: barColor,
                              }}
                            />
                          </View>
                          <Text className="mt-1.5 text-[10px] font-medium text-foreground">
                            {shortLabel}
                          </Text>
                        </View>
                      );
                    })}
                  </View>

                  {/* Compact Scannable Rows */}
                  {partnerDays.map((day, index) => {
                    const isLast = index === partnerDays.length - 1;
                    const { title } = formatNightSpanVi(
                      day.localDate,
                      day.expectedBedtime,
                      day.expectedWakeTime,
                    );
                    const available = day.telemetryStatus === 'AVAILABLE';
                    const ms = day.postBedtimeUsageMs ?? 0;
                    const lastTime = formatTimeLocal(day.lastRecordedActivityAt, day.timezone);
                    const appName = day.lastRecordedAppLabel
                      ? formatAppDisplayName(day.lastRecordedAppLabel)
                      : null;

                    return (
                      <View
                        key={day.localDate}
                        className={`flex-row items-center justify-between gap-3 py-3 ${
                          isLast ? '' : 'border-b border-border'
                        }`}
                      >
                        <View className="flex-1 pr-2">
                          <Text className="text-sm font-semibold text-foreground">{title}</Text>
                          {available ? (
                            <Text className="mt-0.5 text-xs text-muted" numberOfLines={1}>
                              {day.lastRecordedActivityAt && ms > 0
                                ? `Tắt máy đi ngủ lúc ${lastTime}${appName ? ` · ${appName}` : ''}`
                                : `Tắt máy đúng giờ${day.expectedBedtime ? ` (trước ${day.expectedBedtime})` : ''}`}
                            </Text>
                          ) : null}
                        </View>

                        {available ? (
                          <View
                            className={`rounded-full px-3 py-1 ${
                              ms === 0 ? 'bg-success-bg' : 'bg-primary-light'
                            }`}
                          >
                            <Text
                              className={`text-xs font-bold ${
                                ms === 0 ? 'text-success' : 'text-primary'
                              }`}
                            >
                              {formatDurationVi(ms)}
                            </Text>
                          </View>
                        ) : (
                          <Text className="text-xs font-medium text-muted">
                            {day.telemetryStatus === 'NO_RECORDED_USAGE'
                              ? 'Chưa có dữ liệu'
                              : TELEMETRY_STATUS_LABELS[day.telemetryStatus]}
                          </Text>
                        )}
                      </View>
                    );
                  })}
                </View>
              );
            })()
          )}
        </Card>
      </View>
    </ResponsiveScreen>
  );
}
