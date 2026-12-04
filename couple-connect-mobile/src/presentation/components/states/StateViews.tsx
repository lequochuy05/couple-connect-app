import React from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { BLUSH_COLORS } from '@/presentation/theme/colors';

export function LoadingState({ label = 'Đang tải dữ liệu...' }: { label?: string }) {
  return (
    <View className="items-center justify-center rounded-[20px] border border-borderStrong bg-surface p-6">
      <ActivityIndicator size="small" color={BLUSH_COLORS.primary} />
      <Text className="mt-3 text-base text-muted">{label}</Text>
    </View>
  );
}

export function EmptyState({
  title,
  description,
  actionLabel,
  onAction,
}: {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <View className="items-center rounded-[20px] border border-borderStrong bg-surface p-6">
      <Text className="text-lg font-semibold text-foreground text-center">{title}</Text>
      <Text className="mt-2 text-base text-muted text-center">{description}</Text>
      {actionLabel && onAction ? (
        <Pressable
          onPress={onAction}
          className="mt-5 min-h-[48px] items-center justify-center rounded-2xl bg-primary px-6"
        >
          <Text className="text-base font-semibold text-primary-foreground">{actionLabel}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function PermissionRequiredState({
  title,
  description,
  actionLabel,
  onOpenSettings,
}: {
  title: string;
  description: string;
  actionLabel: string;
  onOpenSettings: () => void;
}) {
  return (
    <View className="items-center rounded-[20px] border border-borderStrong bg-warning-bg p-6">
      <Text className="text-lg font-semibold text-warning text-center">{title}</Text>
      <Text className="mt-2 text-base text-foreground text-center">{description}</Text>
      <Pressable
        onPress={onOpenSettings}
        className="mt-5 min-h-[48px] items-center justify-center rounded-2xl bg-primary px-6"
      >
        <Text className="text-base font-semibold text-primary-foreground">{actionLabel}</Text>
      </Pressable>
    </View>
  );
}

export function SharingDisabledState({ partnerName = 'Đối phương' }: { partnerName?: string }) {
  return (
    <View className="items-center rounded-[20px] border border-borderStrong bg-surface p-6">
      <Text className="text-lg font-semibold text-foreground text-center">
        Đã tắt chia sẻ
      </Text>
      <Text className="mt-2 text-base text-muted text-center">
        {partnerName} hiện đang tắt quyền chia sẻ mục này trong Cài đặt riêng tư.
      </Text>
    </View>
  );
}

export function ErrorState({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <View className="items-center rounded-[20px] border border-borderStrong bg-danger-bg p-6">
      <Text className="text-lg font-semibold text-danger text-center">Không thể tải dữ liệu</Text>
      <Text className="mt-2 text-base text-foreground text-center">{message}</Text>
      {onRetry ? (
        <Pressable
          onPress={onRetry}
          className="mt-5 min-h-[48px] items-center justify-center rounded-2xl bg-primary px-6"
        >
          <Text className="text-base font-semibold text-primary-foreground">Thử lại</Text>
        </Pressable>
      ) : null}
    </View>
  );
}
