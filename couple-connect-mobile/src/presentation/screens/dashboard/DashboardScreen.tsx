import React, { useState } from 'react';
import { Pressable, RefreshControl, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Bell, Heart, MapPin, MoonStar, Smartphone } from 'lucide-react-native';
import { ResponsiveScreen } from '@/presentation/layouts/ResponsiveScreen';
import {
  Badge,
  Card,
  PrimaryButton,
  SecondaryButton,
  SectionHeader,
  TelemetryBadge,
  UsageBar,
} from '@/presentation/components/ui/BlushPrimitives';
import { ErrorState, LoadingState } from '@/presentation/components/states/StateViews';
import { BLUSH_COLORS } from '@/presentation/theme/colors';
import {
  useCoupleQuery,
  useDashboardQuery,
  useNotificationMutations,
} from '@/presentation/hooks/useCoupleConnect';
import { useSessionStore } from '@/presentation/stores/useSessionStore';
import {
  describeNighttimeFactual,
  formatDurationVi,
  formatRelativeSync,
} from '@/domain/value-objects/NighttimeStats';
import { formatDistanceLabel } from '@/shared/utils/geo';
import { formatAppDisplayName } from '@/shared/utils/appLabels';
import { NIGHTTIME_DISCLAIMER } from '@/shared/constants/telemetry';
import { toUserMessage } from '@/shared/errors/AppError';

export function DashboardScreen() {
  const router = useRouter();
  const { user, partnerName } = useSessionStore();
  const coupleQuery = useCoupleQuery();
  const dashboardQuery = useDashboardQuery();
  const { sendBedtimeNudge, sendWakeUpCall } = useNotificationMutations();
  const [nudgeSentMsg, setNudgeSentMsg] = useState<string | null>(null);

  const data = dashboardQuery.data;

  return (
    <ResponsiveScreen
      grouped
      refreshControl={
        <RefreshControl
          refreshing={dashboardQuery.isRefetching || coupleQuery.isRefetching}
          onRefresh={() => {
            coupleQuery.refetch();
            dashboardQuery.refetch();
          }}
          tintColor={BLUSH_COLORS.primary}
        />
      }
    >
      <View className="pt-4 pb-6">
        <View className="mb-4 flex-row items-center justify-between gap-2">
          <View className="flex-1 pr-2">
            <Text className="text-xs font-medium text-muted">Xin chào, {user?.displayName ?? 'bạn'}</Text>
            <Text className="text-[24px] leading-[30px] font-bold text-foreground">
              Tổng quan cặp đôi
            </Text>
          </View>
          <SecondaryButton
            label="Thông báo"
            onPress={() => router.push('/notifications')}
          />
        </View>

        {dashboardQuery.isLoading ? (
          <LoadingState label="Đang đồng bộ trạng thái cặp đôi..." />
        ) : dashboardQuery.isError ? (
          <ErrorState
            message={toUserMessage(dashboardQuery.error)}
            onRetry={() => dashboardQuery.refetch()}
          />
        ) : data ? (
          <View className="gap-4">
            {/* Hero Couple Card (Plum Rose #3b1d2e + Pastel Pink #f472b6) */}
            <Card variant="hero">
              <View className="flex-row flex-wrap items-center justify-between gap-2">
                <View className="flex-1 flex-row items-center gap-2 pr-2">
                  <Heart size={18} color={BLUSH_COLORS.heroAccent} fill={BLUSH_COLORS.heroAccent} />
                  <Text
                    className="flex-1 text-xs font-semibold uppercase tracking-wider text-white/80"
                    numberOfLines={1}
                  >
                    {data.paired ? `Đang kết nối · ${partnerName ?? 'Người yêu'}` : 'Chưa ghép đôi'}
                  </Text>
                </View>
                <Badge
                  label={formatRelativeSync(data.partnerLastSyncAt)}
                  tone="blush"
                />
              </View>

              {data.paired ? (
                <View className="mt-4">
                  <Text className="text-sm text-white/75">Khoảng cách ước tính giữa hai máy</Text>
                  <Text className="mt-1 text-3xl font-bold text-white">
                    {data.locations.distanceMeters !== null
                      ? formatDistanceLabel(data.locations.distanceMeters)
                      : 'Chưa đủ GPS'}
                  </Text>
                  <View className="mt-4 flex-row items-center justify-between border-t border-white/15 pt-3">
                    <View className="flex-row items-center gap-1.5">
                      <MapPin size={14} color={BLUSH_COLORS.heroAccent} />
                      <Text className="text-xs text-white/80">
                        {data.locations.partnerLocation
                          ? `Cập nhật vị trí: ${formatRelativeSync(data.locations.partnerLocation.recordedAt)}`
                          : 'Người yêu chưa chia sẻ GPS'}
                      </Text>
                    </View>
                  </View>
                </View>
              ) : (
                <View className="mt-4">
                  <Text className="text-base leading-6 text-white/90">
                    Tạo mã mời 8 ký tự hoặc nhập mã của người yêu để bắt đầu chia sẻ vị trí và thời gian dùng máy.
                  </Text>
                  <View className="mt-4">
                    <PrimaryButton
                      label="Ghép đôi ngay"
                      onPress={() => router.push('/(onboarding)/pair-couple')}
                    />
                  </View>
                </View>
              )}
            </Card>

            {/* Screen Time Today Card */}
            <Card>
              <SectionHeader
                title="Thời lượng sử dụng hôm nay"
                subtitle="So sánh tự nguyện theo múi giờ địa phương"
                rightAction={<Smartphone size={18} color={BLUSH_COLORS.primary} />}
              />
              <View className="mb-3 flex-row flex-wrap gap-2">
                <TelemetryBadge status={data.screenTimeToday.partner.telemetryStatus} />
              </View>
              <UsageBar
                label={`Của bạn (${user?.displayName ?? 'Bạn'})`}
                durationText={formatDurationVi(data.screenTimeToday.self.totalForegroundMs)}
                ratio={
                  Math.max(
                    data.screenTimeToday.self.totalForegroundMs ?? 0,
                    data.screenTimeToday.partner.totalForegroundMs ?? 0,
                    1,
                  ) > 0
                    ? (data.screenTimeToday.self.totalForegroundMs ?? 0) /
                      Math.max(
                        data.screenTimeToday.self.totalForegroundMs ?? 0,
                        data.screenTimeToday.partner.totalForegroundMs ?? 0,
                        3_600_000,
                      )
                    : 0
                }
                accent="soft"
              />
              <UsageBar
                label={partnerName ?? 'Người yêu'}
                durationText={formatDurationVi(data.screenTimeToday.partner.totalForegroundMs)}
                ratio={
                  (data.screenTimeToday.partner.totalForegroundMs ?? 0) /
                  Math.max(
                    data.screenTimeToday.self.totalForegroundMs ?? 0,
                    data.screenTimeToday.partner.totalForegroundMs ?? 0,
                    3_600_000,
                  )
                }
                accent="primary"
              />

              {data.screenTimeToday.partner.topApps.length > 0 ? (
                <View className="mt-2 rounded-2xl bg-primary-tint p-3.5">
                  <Text className="mb-2 text-xs font-semibold uppercase tracking-wider text-primary-softText">
                    Ứng dụng dùng nhiều nhất ({partnerName ?? 'Người yêu'})
                  </Text>
                  {data.screenTimeToday.partner.topApps
                    .filter(
                      (app, idx, arr) =>
                        arr.findIndex((item) => item.packageName === app.packageName) === idx,
                    )
                    .slice(0, 3)
                    .map((app) => (
                    <View key={app.packageName} className="mb-1.5 flex-row items-center justify-between gap-3">
                      <Text className="flex-1 text-sm font-medium text-foreground" numberOfLines={1}>
                        {formatAppDisplayName(app.appLabel, app.packageName)}
                      </Text>
                      <Text className="text-sm font-semibold text-primary-softText">
                        {formatDurationVi(app.foregroundMs)}
                      </Text>
                    </View>
                  ))}
                </View>
              ) : null}
            </Card>

            {/* Factual Nighttime Card */}
            <Card variant="tint">
              <SectionHeader
                title="Hoạt động thiết bị ban đêm"
                subtitle="Báo cáo dữ liệu thực tế từ UsageEvents"
                rightAction={<MoonStar size={18} color={BLUSH_COLORS.primary} />}
              />
              <TelemetryBadge status={data.nighttimeLatest.partner.telemetryStatus} />
              <Text className="mt-3 text-base leading-6 text-foreground">
                {describeNighttimeFactual(data.nighttimeLatest.partner)}
              </Text>
              <Text className="mt-2 text-xs leading-4 text-muted">{NIGHTTIME_DISCLAIMER}</Text>
              <View className="mt-3 gap-2">
                {data.paired ? (
                  <>
                    <PrimaryButton
                      label={`Nhắc ${partnerName ?? 'người yêu'} đi ngủ 🌙`}
                      loading={sendBedtimeNudge.isPending}
                      onPress={async () => {
                        setNudgeSentMsg(null);
                        try {
                          await sendBedtimeNudge.mutateAsync('Khuya rồi, tắt điện thoại đi ngủ sớm nha 🌙');
                          setNudgeSentMsg(`Đã gửi lời nhắc đi ngủ tới ${partnerName ?? 'người yêu'}!`);
                        } catch (err) {
                          setNudgeSentMsg(toUserMessage(err));
                        }
                      }}
                    />
                    <SecondaryButton
                      label={
                        sendWakeUpCall.isPending
                          ? 'Đang gửi chuông gọi dậy...'
                          : `Gọi ${partnerName ?? 'người yêu'} dậy ☀️`
                      }
                      disabled={sendWakeUpCall.isPending}
                      onPress={async () => {
                        setNudgeSentMsg(null);
                        try {
                          await sendWakeUpCall.mutateAsync('Dậy thôi nào, trễ giờ rồi ☀️');
                          setNudgeSentMsg(`Đã gửi chuông gọi dậy tới ${partnerName ?? 'người yêu'}!`);
                        } catch (err) {
                          setNudgeSentMsg(toUserMessage(err));
                        }
                      }}
                    />
                  </>
                ) : null}
                <SecondaryButton
                  label="Xem báo cáo 7 đêm & giờ ngủ dự kiến"
                  onPress={() => router.push('/(tabs)/nighttime')}
                />
                {nudgeSentMsg ? (
                  <Text className="text-xs font-semibold text-primary-softText">{nudgeSentMsg}</Text>
                ) : null}
              </View>
            </Card>

            {/* Recent Activities */}
            <Card>
              <SectionHeader
                title="Hoạt động gần đây"
                rightAction={
                  <Pressable
                    onPress={() => router.push('/notifications')}
                    className="flex-row items-center gap-1 rounded-full bg-primary-tint px-2.5 py-1"
                  >
                    <Bell size={13} color={BLUSH_COLORS.primary} />
                    <Text className="text-xs font-semibold text-primary">Xem tất cả</Text>
                  </Pressable>
                }
              />
              {data.recentActivities.length === 0 ? (
                <Text className="text-sm text-muted">
                  Chưa có thông báo mới. Mọi thay đổi quyền chia sẻ hoặc vùng an toàn sẽ xuất hiện tại đây.
                </Text>
              ) : (
                (() => {
                  const collapsed: Array<{
                    item: (typeof data.recentActivities)[number];
                    count: number;
                  }> = [];
                  for (const item of data.recentActivities) {
                    const existing = collapsed.find(
                      (entry) => entry.item.title === item.title && entry.item.body === item.body,
                    );
                    if (existing) {
                      existing.count += 1;
                    } else {
                      collapsed.push({ item, count: 1 });
                    }
                  }

                  return collapsed.slice(0, 4).map(({ item, count }, idx, arr) => {
                    const isLast = idx === arr.length - 1;
                    return (
                      <Pressable
                        key={item.id}
                        onPress={() => router.push('/notifications')}
                        className={`flex-row items-start gap-3 py-3 ${
                          isLast ? '' : 'border-b border-border'
                        }`}
                      >
                        <View className="mt-1.5 h-2.5 w-2.5 rounded-full bg-primary" />
                        <View className="flex-1">
                          <View className="flex-row items-center justify-between gap-2">
                            <View className="flex-1 flex-row items-center gap-1.5 pr-2">
                              <Text className="text-sm font-semibold text-foreground" numberOfLines={1}>
                                {item.title}
                              </Text>
                              {count > 1 ? (
                                <View className="rounded-full bg-primary-light px-1.5 py-0.5">
                                  <Text className="text-[10px] font-bold text-primary-softText">
                                    ×{count}
                                  </Text>
                                </View>
                              ) : null}
                            </View>
                            <Text className="text-[11px] text-muted">
                              {formatRelativeSync(item.createdAt)}
                            </Text>
                          </View>
                          <Text className="mt-0.5 text-xs leading-4 text-muted">{item.body}</Text>
                        </View>
                      </Pressable>
                    );
                  });
                })()
              )}
            </Card>
          </View>
        ) : null}
      </View>
    </ResponsiveScreen>
  );
}
