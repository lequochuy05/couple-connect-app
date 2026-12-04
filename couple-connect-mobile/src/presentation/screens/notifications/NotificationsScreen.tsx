import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Bell } from 'lucide-react-native';
import { ResponsiveScreen } from '@/presentation/layouts/ResponsiveScreen';
import {
  Badge,
  Card,
  SecondaryButton,
  SectionHeader,
  ToggleRow,
} from '@/presentation/components/ui/BlushPrimitives';
import { ErrorState, LoadingState } from '@/presentation/components/states/StateViews';
import { BLUSH_COLORS } from '@/presentation/theme/colors';
import {
  useNotificationMutations,
  useNotificationPreferencesQuery,
  useNotificationsQuery,
} from '@/presentation/hooks/useCoupleConnect';
import { formatRelativeSync } from '@/domain/value-objects/NighttimeStats';
import { toUserMessage } from '@/shared/errors/AppError';

export function NotificationsScreen() {
  const router = useRouter();
  const notificationsQuery = useNotificationsQuery();
  const prefsQuery = useNotificationPreferencesQuery();
  const { markAsRead, updatePreferences } = useNotificationMutations();

  const prefs = prefsQuery.data;

  const togglePref = (key: keyof NonNullable<typeof prefs>, val: boolean) => {
    if (!prefs) return;
    updatePreferences.mutate({ ...prefs, [key]: val });
  };

  return (
    <ResponsiveScreen grouped>
      <View className="pt-5 pb-6 gap-4">
        <View className="flex-row items-center justify-between">
          <View className="flex-row items-center gap-2">
            <Bell size={20} color={BLUSH_COLORS.primary} />
            <Text className="text-2xl font-bold text-foreground">Thông báo</Text>
          </View>
          <SecondaryButton label="Đóng" onPress={() => router.back()} />
        </View>

        {notificationsQuery.isLoading ? (
          <LoadingState label="Đang tải hộp thư..." />
        ) : notificationsQuery.isError ? (
          <ErrorState
            message={toUserMessage(notificationsQuery.error)}
            onRetry={() => notificationsQuery.refetch()}
          />
        ) : (
          <Card>
            <SectionHeader
              title="Hộp thư hoạt động"
              subtitle={`Chưa đọc: ${notificationsQuery.data?.unreadCount ?? 0}`}
            />
            {(notificationsQuery.data?.items ?? []).length === 0 ? (
              <Text className="text-sm text-muted">Chưa có thông báo nào.</Text>
            ) : (
              (notificationsQuery.data?.items ?? []).map((item) => (
                <Pressable
                  key={item.id}
                  onPress={() => {
                    if (!item.read) markAsRead.mutate(item.id);
                  }}
                  className={`mb-2.5 rounded-2xl border p-3.5 ${
                    item.read
                      ? 'border-border bg-surface'
                      : 'border-borderStrong bg-primary-tint'
                  }`}
                >
                  <View className="flex-row items-center justify-between gap-2">
                    <Text className="flex-1 text-sm font-semibold text-foreground">{item.title}</Text>
                    {!item.read ? <Badge label="Mới" tone="blush" /> : null}
                  </View>
                  <Text className="mt-1 text-xs leading-4 text-muted">{item.body}</Text>
                  <Text className="mt-1.5 text-[11px] text-muted">
                    {formatRelativeSync(item.createdAt)}
                  </Text>
                </Pressable>
              ))
            )}
          </Card>
        )}

        {prefs ? (
          <Card>
            <SectionHeader title="Tùy chọn nhận thông báo" />
            <ToggleRow
              title="Sự kiện ghép đôi"
              description="Lời mời, chấp nhận hoặc ngắt kết nối"
              value={prefs.coupleEvents}
              onValueChange={(v) => togglePref('coupleEvents', v)}
            />
            <ToggleRow
              title="Cảnh báo vùng an toàn"
              description="Khi đối phương đến hoặc rời vùng an toàn"
              value={prefs.geofenceAlerts}
              onValueChange={(v) => togglePref('geofenceAlerts', v)}
            />
            <ToggleRow
              title="Thay đổi quyền chia sẻ"
              description="Thông báo minh bạch khi bật/tắt chia sẻ"
              value={prefs.permissionChanges}
              onValueChange={(v) => togglePref('permissionChanges', v)}
            />
            <ToggleRow
              title="Nhắc giờ đi ngủ"
              description="Nhắc nhẹ theo giờ dự kiến đã cài đặt"
              value={prefs.bedtimeReminders}
              onValueChange={(v) => togglePref('bedtimeReminders', v)}
            />
          </Card>
        ) : null}
      </View>
    </ResponsiveScreen>
  );
}
