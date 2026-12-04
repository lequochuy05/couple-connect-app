import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { BarChart3, Clock, ShieldAlert } from 'lucide-react-native';
import { ResponsiveScreen } from '@/presentation/layouts/ResponsiveScreen';
import {
  Card,
  PrimaryButton,
  SectionHeader,
  TelemetryBadge,
  UsageBar,
} from '@/presentation/components/ui/BlushPrimitives';
import { ErrorState, LoadingState, PermissionRequiredState } from '@/presentation/components/states/StateViews';
import { BLUSH_COLORS } from '@/presentation/theme/colors';
import { getAppContainer } from '@/di/container';
import {
  useDailyScreenTimeQuery,
  useLocalOsPermissionsQuery,
  usePeriodScreenTimeQuery,
  useScreenTimeSyncMutation,
} from '@/presentation/hooks/useCoupleConnect';
import {
  formatDurationVi,
  formatRelativeSync,
  formatShortDateVi,
  todayLocalDateIso,
} from '@/domain/value-objects/NighttimeStats';
import { useSessionStore } from '@/presentation/stores/useSessionStore';
import { toUserMessage } from '@/shared/errors/AppError';
import { formatAppDisplayName } from '@/shared/utils/appLabels';

export function ScreenTimeScreen() {
  const { user, partnerName } = useSessionStore();
  const [periodTab, setPeriodTab] = useState<'DAILY' | 'WEEKLY' | 'MONTHLY'>('DAILY');
  const [syncNotice, setSyncNotice] = useState<string | null>(null);

  const dailyQuery = useDailyScreenTimeQuery(todayLocalDateIso());
  const periodQuery = usePeriodScreenTimeQuery(periodTab === 'MONTHLY' ? 'MONTHLY' : 'WEEKLY');
  const osPermsQuery = useLocalOsPermissionsQuery();
  const syncMutation = useScreenTimeSyncMutation();

  const handleSyncNow = async () => {
    setSyncNotice(null);
    try {
      const ack = await syncMutation.mutateAsync();
      setSyncNotice(`Đã đồng bộ ${ack.acceptedCount} ngày thống kê UsageEvents lên máy chủ.`);
    } catch (err) {
      setSyncNotice(toUserMessage(err));
    }
  };

  const daily = dailyQuery.data;
  const usageAccessMissing = osPermsQuery.data ? !osPermsQuery.data.usageAccessGranted : false;

  return (
    <ResponsiveScreen grouped>
      <View className="pt-4 pb-6 gap-4">
        <View className="flex-row items-center justify-between gap-2">
          <View className="flex-1 pr-2">
            <Text className="text-xs font-medium text-muted">UsageEvents &amp; UsageStatsManager</Text>
            <Text className="text-[24px] leading-[30px] font-bold text-foreground">Screen Time</Text>
          </View>
          <BarChart3 size={22} color={BLUSH_COLORS.primary} />
        </View>

        {usageAccessMissing ? (
          <PermissionRequiredState
            title="Cần quyền Usage Access"
            description="Cấp quyền Sử dụng dữ liệu ứng dụng (Usage Access) để Android thống kê thời lượng mở app chính xác — tuyệt đối không dùng AccessibilityService."
            actionLabel="Mở cài đặt Usage Access"
            onOpenSettings={() => getAppContainer().privacyUseCases.openUsageAccessSettings()}
          />
        ) : null}

        <Card variant="tint">
          <View className="flex-row items-center justify-between mb-3">
            <View className="flex-1 pr-2">
              <Text className="text-sm font-semibold text-foreground">Đồng bộ thống kê trên máy này</Text>
              <Text className="text-xs text-muted">
                Tự động cập nhật khi mở app, mỗi 5 phút và khi chạy nền — hoặc bấm đồng bộ ngay
              </Text>
            </View>
            <Clock size={18} color={BLUSH_COLORS.primary} />
          </View>
          <PrimaryButton
            label="Thu thập & đồng bộ ngay"
            onPress={handleSyncNow}
            loading={syncMutation.isPending}
          />
          {syncNotice ? (
            <Text className="mt-2.5 text-xs font-medium text-primary-softText">{syncNotice}</Text>
          ) : null}
        </Card>

        {/* Segmented tabs */}
        <View className="flex-row rounded-2xl border border-borderStrong bg-surface p-1">
          {(
            [
              { key: 'DAILY', label: 'Hôm nay' },
              { key: 'WEEKLY', label: '7 ngày' },
              { key: 'MONTHLY', label: '30 ngày' },
            ] as const
          ).map((tab) => {
            const active = periodTab === tab.key;
            return (
              <Pressable
                key={tab.key}
                onPress={() => setPeriodTab(tab.key)}
                className={`flex-1 items-center rounded-xl py-2.5 ${
                  active ? 'bg-primary-light' : 'bg-transparent'
                }`}
              >
                <Text
                  className={`text-sm font-semibold ${
                    active ? 'text-primary-softText' : 'text-muted'
                  }`}
                >
                  {tab.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {periodTab === 'DAILY' ? (
          dailyQuery.isLoading ? (
            <LoadingState />
          ) : dailyQuery.isError ? (
            <ErrorState message={toUserMessage(dailyQuery.error)} onRetry={() => dailyQuery.refetch()} />
          ) : daily ? (
            <View className="gap-4">
              <Card>
                <SectionHeader
                  title="Tổng thời gian dùng máy"
                  subtitle={`Cập nhật ${formatRelativeSync(daily.partner.lastSyncAt)}`}
                />
                <View className="mb-3 flex-row gap-2">
                  <TelemetryBadge status={daily.partner.telemetryStatus} />
                </View>
                <UsageBar
                  label={`Của bạn (${user?.displayName ?? 'Bạn'})`}
                  durationText={formatDurationVi(daily.self.totalForegroundMs)}
                  ratio={
                    (daily.self.totalForegroundMs ?? 0) /
                    Math.max(daily.self.totalForegroundMs ?? 0, daily.partner.totalForegroundMs ?? 0, 3_600_000)
                  }
                  accent="soft"
                />
                <UsageBar
                  label={partnerName ?? 'Người yêu'}
                  durationText={formatDurationVi(daily.partner.totalForegroundMs)}
                  ratio={
                    (daily.partner.totalForegroundMs ?? 0) /
                    Math.max(daily.self.totalForegroundMs ?? 0, daily.partner.totalForegroundMs ?? 0, 3_600_000)
                  }
                  accent="primary"
                />
              </Card>

              {(
                [
                  {
                    key: 'partner',
                    title: `Ứng dụng của ${partnerName ?? 'Người yêu'}`,
                    emptyText: 'Chưa có danh sách app hôm nay hoặc đối phương đang tắt chia sẻ.',
                    accent: 'primary' as const,
                    summary: daily.partner,
                  },
                  {
                    key: 'self',
                    title: 'Ứng dụng của tôi',
                    emptyText: 'Chưa có danh sách app hôm nay. Hãy cấp Usage Access hoặc bấm đồng bộ.',
                    accent: 'soft' as const,
                    summary: daily.self,
                  },
                ]
              ).map((section) => {
                const dedupedApps = section.summary.topApps.filter((app, index, arr) => {
                  const display = formatAppDisplayName(app.appLabel, app.packageName);
                  return (
                    arr.findIndex(
                      (candidate) =>
                        candidate.packageName === app.packageName ||
                        formatAppDisplayName(candidate.appLabel, candidate.packageName) === display,
                    ) === index
                  );
                });
                const maxAppMs = Math.max(dedupedApps[0]?.foregroundMs ?? 1, 1);
                return (
                  <Card key={section.key}>
                    <SectionHeader
                      title={section.title}
                      subtitle="Sắp xếp theo thời lượng foreground"
                    />
                    {section.summary.telemetryStatus !== 'AVAILABLE' ? (
                      <View className="flex-row items-center gap-2 rounded-2xl bg-secondary p-3.5">
                        <ShieldAlert size={16} color={BLUSH_COLORS.muted} />
                        <Text className="flex-1 text-xs text-muted">{section.emptyText}</Text>
                      </View>
                    ) : dedupedApps.length === 0 ? (
                      <Text className="text-sm text-muted">Không ghi nhận ứng dụng nào trong ngày.</Text>
                    ) : (
                      dedupedApps.map((app) => (
                        <UsageBar
                          key={`${section.key}-${app.packageName}`}
                          label={formatAppDisplayName(app.appLabel, app.packageName)}
                          durationText={formatDurationVi(app.foregroundMs)}
                          ratio={app.foregroundMs / maxAppMs}
                          accent={section.accent}
                        />
                      ))
                    )}
                  </Card>
                );
              })}
            </View>
          ) : null
        ) : periodQuery.isLoading ? (
          <LoadingState />
        ) : periodQuery.isError ? (
          <ErrorState message={toUserMessage(periodQuery.error)} onRetry={() => periodQuery.refetch()} />
        ) : (
          <Card>
            <SectionHeader
              title={periodTab === 'WEEKLY' ? 'Xu hướng 7 ngày qua' : 'Xu hướng 30 ngày qua'}
              subtitle={`So sánh bạn & ${partnerName ?? 'Người yêu'}`}
            />
            {(periodQuery.data?.selfDailySeries ?? []).slice(-7).map((selfDay, idx) => {
              const partnerDay = periodQuery.data?.partnerDailySeries.find(
                (p) => p.localDate === selfDay.localDate,
              );
              return (
                <View key={`${selfDay.localDate}-${idx}`} className="mb-3 border-b border-border pb-3 last:border-b-0">
                  <Text className="mb-1.5 text-xs font-semibold text-primary-softText">
                    {formatShortDateVi(selfDay.localDate).title}
                  </Text>
                  <UsageBar
                    label="Bạn"
                    durationText={formatDurationVi(selfDay.totalForegroundMs)}
                    ratio={(selfDay.totalForegroundMs ?? 0) / 28_800_000}
                    accent="soft"
                  />
                  {partnerDay ? (
                    <UsageBar
                      label={partnerName ?? 'Người yêu'}
                      durationText={formatDurationVi(partnerDay.totalForegroundMs)}
                      ratio={(partnerDay.totalForegroundMs ?? 0) / 28_800_000}
                      accent="primary"
                    />
                  ) : null}
                </View>
              );
            })}
          </Card>
        )}
      </View>
    </ResponsiveScreen>
  );
}
