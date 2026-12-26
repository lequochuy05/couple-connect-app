import React from 'react';
import { Redirect, Tabs } from 'expo-router';
import { BarChart3, Heart, MapPin, MoonStar, Settings } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BLUSH_COLORS } from '@/presentation/theme/colors';
import { BedtimeNudgeModal } from '@/presentation/components/modals/BedtimeNudgeModal';
import { LovePingBanner } from '@/presentation/components/modals/LovePingBanner';
import {
  useAutoScreenTimeSync,
  useBackgroundLocationSync,
  useFirstLaunchLocationPrompt,
  useGeofenceOsSync,
  useNativeBackgroundSyncBridge,
  useRealtimeBridge,
} from '@/presentation/hooks/useCoupleConnect';
import { useSessionStore } from '@/presentation/stores/useSessionStore';

export default function TabsLayout() {
  const { isHydrated, isAuthenticated } = useSessionStore();
  const insets = useSafeAreaInsets();
  useFirstLaunchLocationPrompt();
  useNativeBackgroundSyncBridge();
  useBackgroundLocationSync();
  useGeofenceOsSync();
  useAutoScreenTimeSync();
  useRealtimeBridge();
  if (isHydrated && !isAuthenticated) {
    return <Redirect href="/(auth)/login" />;
  }

  const bottomPadding = Math.max(insets.bottom, 8);

  return (
    <>
      <BedtimeNudgeModal />
      <LovePingBanner />
      <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: BLUSH_COLORS.primary,
        tabBarInactiveTintColor: BLUSH_COLORS.muted,
        tabBarStyle: {
          backgroundColor: BLUSH_COLORS.surface,
          borderTopColor: BLUSH_COLORS.borderStrong,
          borderTopWidth: 1,
          height: 58 + bottomPadding,
          paddingBottom: bottomPadding,
          paddingTop: 6,
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '600',
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Trang chủ',
          tabBarIcon: ({ color, size }) => <Heart size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="map"
        options={{
          title: 'Bản đồ',
          tabBarIcon: ({ color, size }) => <MapPin size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="screen-time"
        options={{
          title: 'Screen Time',
          tabBarIcon: ({ color, size }) => <BarChart3 size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="nighttime"
        options={{
          title: 'Ban đêm',
          tabBarIcon: ({ color, size }) => <MoonStar size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: 'Cài đặt',
          tabBarIcon: ({ color, size }) => <Settings size={size} color={color} />,
        }}
      />
      </Tabs>
    </>
  );
}
