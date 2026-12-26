import '../global.css';
import '@/infrastructure/location/AdaptiveLocationTracker';
import React, { useMemo } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ErrorBoundary } from '@/presentation/components/ErrorBoundary';
import { AppUpdateModal } from '@/presentation/components/modals/AppUpdateModal';
import {
  useAppUpdateCheck,
  useAuthBootstrap,
  useFontScaleBootstrap,
  useOsPermissionSyncOnForeground,
} from '@/presentation/hooks/useCoupleConnect';
import { installGlobalFontScalePatch } from '@/presentation/theme/fontScalePatch';

installGlobalFontScalePatch();

function Bootstrapper() {
  useAuthBootstrap();
  useFontScaleBootstrap();
  useOsPermissionSyncOnForeground();
  useAppUpdateCheck();
  return null;
}

export default function RootLayout() {
  const queryClient = useMemo(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            retry: 1,
            staleTime: 30_000,
          },
        },
      }),
    [],
  );

  return (
    <SafeAreaProvider>
      <ErrorBoundary>
        <QueryClientProvider client={queryClient}>
          <Bootstrapper />
          <AppUpdateModal />
          <StatusBar style="dark" />
          <Stack screenOptions={{ headerShown: false }} />
        </QueryClientProvider>
      </ErrorBoundary>
    </SafeAreaProvider>
  );
}
