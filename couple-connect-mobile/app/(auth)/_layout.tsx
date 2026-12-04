import React from 'react';
import { Redirect, Stack } from 'expo-router';
import { useSessionStore } from '@/presentation/stores/useSessionStore';

export default function AuthLayout() {
  const { isHydrated, isAuthenticated } = useSessionStore();
  if (isHydrated && isAuthenticated) {
    return <Redirect href="/(tabs)" />;
  }
  return <Stack screenOptions={{ headerShown: false }} />;
}
