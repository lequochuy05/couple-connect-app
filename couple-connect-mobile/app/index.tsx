import React from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { Redirect } from 'expo-router';
import { BLUSH_COLORS } from '@/presentation/theme/colors';
import { useSessionStore } from '@/presentation/stores/useSessionStore';

export default function IndexRoute() {
  const { isHydrated, isAuthenticated } = useSessionStore();

  if (!isHydrated) {
    return (
      <View className="flex-1 items-center justify-center bg-background px-6">
        <ActivityIndicator size="large" color={BLUSH_COLORS.primary} />
        <Text className="mt-4 text-base font-medium text-foreground">Couple Connect</Text>
        <Text className="mt-1 text-xs text-muted">Đang khôi phục phiên đăng nhập...</Text>
      </View>
    );
  }

  return <Redirect href={isAuthenticated ? '/(tabs)' : '/(auth)/login'} />;
}
