import React, { useState } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { DownloadCloud, Lock, Shield, Sliders, UserCog } from 'lucide-react-native';
import { ResponsiveScreen } from '@/presentation/layouts/ResponsiveScreen';
import {
  Badge,
  Card,
  DangerButton,
  PrimaryButton,
  SecondaryButton,
  SectionHeader,
  TextField,
  ToggleRow,
} from '@/presentation/components/ui/BlushPrimitives';
import { LoadingState } from '@/presentation/components/states/StateViews';
import { BLUSH_COLORS } from '@/presentation/theme/colors';
import { getAppContainer } from '@/di/container';
import { useQueryClient } from '@tanstack/react-query';
import {
  queryKeys,
  useAppUpdateCheck,
  useAuthMutations,
  useCoupleQuery,
  useFontScaleSetting,
  useLocalOsPermissionsQuery,
  usePrivacyMutations,
  usePrivacySettingsQuery,
} from '@/presentation/hooks/useCoupleConnect';
import {
  FONT_SCALE_STEP,
  MAX_FONT_SCALE_PERCENT,
  MIN_FONT_SCALE_PERCENT,
} from '@/presentation/stores/useDisplayStore';
import { useSessionStore } from '@/presentation/stores/useSessionStore';
import { toUserMessage } from '@/shared/errors/AppError';

const FONT_SCALE_PRESETS = [85, 100, 115, 130, 150] as const;

export function PrivacySettingsScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user, deviceId, partnerName } = useSessionStore();
  const { fontScalePercent, updateFontScalePercent } = useFontScaleSetting();
  const settingsQuery = usePrivacySettingsQuery();
  const osPermsQuery = useLocalOsPermissionsQuery();
  const coupleQuery = useCoupleQuery();
  const { updateSettings, deleteAccount } = usePrivacyMutations();
  const { logoutMutation } = useAuthMutations();

  const [deletePassword, setDeletePassword] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [updateCheckHint, setUpdateCheckHint] = useState<string | null>(null);
  const {
    installedVersion,
    lastCheck,
    isChecking: isCheckingUpdate,
    checkForUpdateNow,
    openUpdateModal,
  } = useAppUpdateCheck();

  const settings = settingsQuery.data;
  const activeDeviceId = settings?.deviceId ?? deviceId;

  const toggleField = async (
    patch: Partial<{
      locationSharingEnabled: boolean;
      screenTimeSharingEnabled: boolean;
      geofenceAlertsEnabled: boolean;
    }>,
  ) => {
    if (!activeDeviceId) return;
    setFeedback(null);
    try {
      await updateSettings.mutateAsync({ deviceId: activeDeviceId, ...patch });
    } catch (err) {
      setFeedback(toUserMessage(err));
    }
  };

  const handleDeleteAccount = () => {
    if (!deletePassword) {
      setFeedback('Nhập mật khẩu hiện tại trước khi xóa tài khoản.');
      return;
    }
    Alert.alert(
      'Xóa vĩnh viễn tài khoản?',
      'Toàn bộ dữ liệu vị trí, Screen Time, ghép đôi và thông báo của bạn sẽ bị xóa vĩnh viễn không thể khôi phục.',
      [
        { text: 'Hủy', style: 'cancel' },
        {
          text: 'Xóa vĩnh viễn',
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteAccount.mutateAsync(deletePassword);
              router.replace('/(auth)/login');
            } catch (err) {
              setFeedback(toUserMessage(err));
            }
          },
        },
      ],
    );
  };

  const handleLogout = async () => {
    await logoutMutation.mutateAsync();
    router.replace('/(auth)/login');
  };

  return (
    <ResponsiveScreen grouped>
      <View className="pt-4 pb-6 gap-4">
        <View className="flex-row items-center justify-between">
          <View>
            <Text className="text-xs font-medium text-muted">{user?.email}</Text>
            <Text className="text-[26px] leading-[32px] font-bold text-foreground">
              Cài đặt &amp; Riêng tư
            </Text>
          </View>
          <Shield size={22} color={BLUSH_COLORS.primary} />
        </View>

        {/* Account & Couple navigation */}
        <Card variant="tint">
          <SectionHeader
            title={user?.displayName ?? 'Tài khoản'}
            subtitle={
              coupleQuery.data
                ? `Đang ghép đôi với ${partnerName ?? coupleQuery.data.partner.displayName}`
                : 'Chưa kết nối với ai'
            }
            rightAction={<UserCog size={18} color={BLUSH_COLORS.primary} />}
          />
          <View className="gap-2">
            <SecondaryButton label="Quản lý ghép đôi" onPress={() => router.push('/(onboarding)/pair-couple')} />
            <SecondaryButton label="Hồ sơ & Đổi mật khẩu" onPress={() => router.push('/profile')} />
            <SecondaryButton label="Hộp thư thông báo & Tùy chọn" onPress={() => router.push('/notifications')} />
          </View>
        </Card>

        {/* Font size customization (85% - 150%) */}
        <Card>
          <SectionHeader
            title="Cỡ chữ hiển thị"
            subtitle="Điều chỉnh từ 85% đến 150% cho toàn ứng dụng"
            rightAction={<Badge label={`${fontScalePercent}%`} tone="blush" />}
          />

          <View className="mb-3 rounded-2xl bg-primary-tint p-3.5">
            <Text className="text-sm font-semibold text-foreground">
              Hôm nay hai bạn cách nhau 1,2 km
            </Text>
            <Text className="mt-0.5 text-xs text-muted">
              Xem trước cỡ chữ thực tế đang áp dụng ({fontScalePercent}%).
            </Text>
          </View>

          <View className="mb-3 flex-row items-center gap-3">
            <Pressable
              accessibilityLabel="Giảm cỡ chữ"
              disabled={fontScalePercent <= MIN_FONT_SCALE_PERCENT}
              onPress={() => updateFontScalePercent(fontScalePercent - FONT_SCALE_STEP)}
              className={`h-10 w-12 items-center justify-center rounded-xl border border-borderStrong ${
                fontScalePercent <= MIN_FONT_SCALE_PERCENT ? 'bg-secondary opacity-50' : 'bg-primary-light'
              }`}
            >
              <Text className="text-sm font-bold text-primary-softText">A-</Text>
            </Pressable>

            <View className="flex-1">
              <View className="h-2.5 w-full overflow-hidden rounded-full bg-secondary">
                <View
                  className="h-2.5 rounded-full bg-primary"
                  style={{
                    width: `${Math.round(
                      ((fontScalePercent - MIN_FONT_SCALE_PERCENT) /
                        (MAX_FONT_SCALE_PERCENT - MIN_FONT_SCALE_PERCENT)) *
                        100,
                    )}%`,
                  }}
                />
              </View>
              <View className="mt-1 flex-row justify-between">
                <Text className="text-[10px] text-muted">85%</Text>
                <Text className="text-[10px] text-muted">150%</Text>
              </View>
            </View>

            <Pressable
              accessibilityLabel="Tăng cỡ chữ"
              disabled={fontScalePercent >= MAX_FONT_SCALE_PERCENT}
              onPress={() => updateFontScalePercent(fontScalePercent + FONT_SCALE_STEP)}
              className={`h-10 w-12 items-center justify-center rounded-xl border border-borderStrong ${
                fontScalePercent >= MAX_FONT_SCALE_PERCENT ? 'bg-secondary opacity-50' : 'bg-primary-light'
              }`}
            >
              <Text className="text-base font-bold text-primary-softText">A+</Text>
            </Pressable>
          </View>

          <View className="flex-row gap-1.5">
            {FONT_SCALE_PRESETS.map((preset) => {
              const active = fontScalePercent === preset;
              return (
                <Pressable
                  key={preset}
                  onPress={() => updateFontScalePercent(preset)}
                  className={`flex-1 items-center rounded-xl border py-2 ${
                    active ? 'border-primary bg-primary' : 'border-borderStrong bg-surface'
                  }`}
                >
                  <Text className={`text-xs font-bold ${active ? 'text-white' : 'text-foreground'}`}>
                    {preset}%
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </Card>

        {/* Revocable sharing toggles */}
        {settingsQuery.isLoading ? (
          <LoadingState label="Đang tải quyền riêng tư..." />
        ) : settings ? (
          <Card>
            <SectionHeader
              title="Quyền chia sẻ độc lập"
              subtitle="Có thể tắt từng mục bất kỳ lúc nào — có hiệu lực ngay"
              rightAction={<Lock size={18} color={BLUSH_COLORS.primary} />}
            />
            <ToggleRow
              title="Chia sẻ vị trí GPS"
              description="Cho phép người yêu xem vị trí gần nhất & lịch sử theo ngày"
              value={settings.locationSharingEnabled}
              onValueChange={(v) => toggleField({ locationSharingEnabled: v })}
              disabled={updateSettings.isPending}
            />
            <View className="border-t border-border">
              <ToggleRow
                title="Chia sẻ Screen Time & ban đêm"
                description="Cho phép người yêu xem tổng thời lượng và app đã dùng"
                value={settings.screenTimeSharingEnabled}
                onValueChange={(v) => toggleField({ screenTimeSharingEnabled: v })}
                disabled={updateSettings.isPending}
              />
            </View>
            <View className="border-t border-border">
              <ToggleRow
                title="Cảnh báo vùng an toàn"
                description="Gửi thông báo khi đến/rời vùng an toàn đã thiết lập"
                value={settings.geofenceAlertsEnabled}
                onValueChange={(v) => toggleField({ geofenceAlertsEnabled: v })}
                disabled={updateSettings.isPending}
              />
            </View>
          </Card>
        ) : null}

        {/* OS Permissions */}
        <Card>
          <SectionHeader
            title="Quyền hệ thống Android"
            subtitle="Nếu tắt trong Android Settings, app sẽ báo trung thực trạng thái thiếu quyền"
            rightAction={<Sliders size={18} color={BLUSH_COLORS.primary} />}
          />
          <View className="mb-3 flex-row flex-wrap gap-2">
            <Badge
              label={`Usage Access: ${osPermsQuery.data?.usageAccessGranted ? 'Đã cấp' : 'Chưa cấp'}`}
              tone={osPermsQuery.data?.usageAccessGranted ? 'success' : 'warning'}
            />
            <Badge
              label={`Location BG: ${osPermsQuery.data?.locationBackgroundStatus ?? 'UNKNOWN'}`}
              tone={osPermsQuery.data?.locationBackgroundStatus === 'GRANTED' ? 'success' : 'neutral'}
            />
            <Badge
              label={`Miễn tiết kiệm pin: ${osPermsQuery.data?.batteryOptimizationExempt ? 'Có' : 'Chưa'}`}
              tone={osPermsQuery.data?.batteryOptimizationExempt ? 'success' : 'neutral'}
            />
          </View>
          <View className="gap-2">
            <SecondaryButton
              label="Cấp quyền GPS chạy nền (Luôn cho phép)"
              onPress={async () => {
                setFeedback(null);
                const container = getAppContainer();
                const granted = await container.privacyUseCases.requestBackgroundLocationPermission();
                if (!granted) {
                  setFeedback('Hãy chọn "Luôn cho phép" để app cập nhật vị trí kể cả khi tắt màn hình.');
                  return;
                }
                if (activeDeviceId) {
                  await container.privacyUseCases.updateSettings({
                    deviceId: activeDeviceId,
                    locationSharingEnabled: true,
                    osLocationForeground: 'GRANTED',
                    osLocationBackground: 'GRANTED',
                  });
                  await container.locationUseCases.syncBackgroundTracking(activeDeviceId, true);
                }
                queryClient.invalidateQueries({ queryKey: queryKeys.osPermissions });
                queryClient.invalidateQueries({ queryKey: queryKeys.privacy });
              }}
            />
            <SecondaryButton
              label="Mở cài đặt Usage Access"
              onPress={() => getAppContainer().privacyUseCases.openUsageAccessSettings()}
            />
            <SecondaryButton
              label="Tối ưu pin nền Android"
              onPress={() => getAppContainer().privacyUseCases.openBatteryOptimizationSettings()}
            />
          </View>
        </Card>

        {/* App version & self-update */}
        <Card>
          <SectionHeader
            title="Phiên bản & Cập nhật APK"
            subtitle={`Đang cài: v${installedVersion.versionName} (build ${installedVersion.versionCode})`}
            rightAction={
              lastCheck?.updateAvailable ? (
                <Badge label={`Có v${lastCheck.latest.latestVersionName}`} tone="blush" />
              ) : (
                <DownloadCloud size={18} color={BLUSH_COLORS.primary} />
              )
            }
          />
          {updateCheckHint ? (
            <Text className="mb-3 text-xs leading-5 text-primary-softText">{updateCheckHint}</Text>
          ) : null}
          <View className="gap-2">
            {lastCheck?.updateAvailable && lastCheck.latest.apkUrl ? (
              <PrimaryButton
                label={`Cập nhật lên v${lastCheck.latest.latestVersionName} ngay`}
                onPress={openUpdateModal}
              />
            ) : null}
            <SecondaryButton
              label={isCheckingUpdate ? 'Đang kiểm tra bản mới...' : 'Kiểm tra bản APK mới'}
              disabled={isCheckingUpdate}
              onPress={async () => {
                setUpdateCheckHint(null);
                const result = await checkForUpdateNow(true);
                if (!result) {
                  setUpdateCheckHint('Chưa kiểm tra được bản mới lúc này. Hãy thử lại sau ít phút.');
                } else if (!result.updateAvailable) {
                  setUpdateCheckHint(
                    result.latest.apkUrl
                      ? `Bạn đang dùng bản mới nhất (v${result.current.versionName}).`
                      : `Đang chạy v${result.current.versionName}. Chưa có bản phát hành mới hơn trên máy chủ.`,
                  );
                }
              }}
            />
          </View>
        </Card>

        {feedback ? (
          <View className="rounded-2xl bg-danger-bg px-4 py-3">
            <Text className="text-sm text-danger">{feedback}</Text>
          </View>
        ) : null}

        <PrimaryButton
          label="Đăng xuất"
          onPress={handleLogout}
          loading={logoutMutation.isPending}
        />

        {/* Permanent account deletion */}
        <Card>
          <Text className="mb-2 text-base font-bold text-danger">Xóa vĩnh viễn tài khoản</Text>
          <Text className="mb-3 text-xs leading-5 text-muted">
            Thao tác này sẽ ngắt kết nối đôi và xóa toàn bộ dữ liệu cá nhân của bạn trên MongoDB &amp; SQLite.
          </Text>
          <TextField
            label="Mật khẩu xác nhận"
            value={deletePassword}
            onChangeText={setDeletePassword}
            secureTextEntry
            placeholder="Nhập mật khẩu để xác nhận"
          />
          <DangerButton
            label="Xóa tài khoản vĩnh viễn"
            onPress={handleDeleteAccount}
            loading={deleteAccount.isPending}
          />
        </Card>
      </View>
    </ResponsiveScreen>
  );
}
