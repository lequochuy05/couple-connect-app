import React, { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ChevronLeft, Volume2, VolumeX } from 'lucide-react-native';
import { ResponsiveScreen } from '@/presentation/layouts/ResponsiveScreen';
import { EmptyState, LoadingState } from '@/presentation/components/states/StateViews';
import {
  useCoupleQuery,
  usePartnerRealtimeLocation,
} from '@/presentation/hooks/useCoupleConnect';
import { BLUSH_COLORS } from '@/presentation/theme/colors';
import { CaroBoardTheme } from '@/presentation/screens/games/CaroBoardCanvas';
import { CaroGameView } from '@/presentation/screens/games/CaroGameView';
import { DecisionWheelView } from '@/presentation/screens/games/DecisionWheelView';

type GameTab = 'caro' | 'wheel';

export function GamesScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ tab?: string }>();
  const initialTab: GameTab = params.tab === 'wheel' ? 'wheel' : 'caro';
  const [activeTab, setActiveTab] = useState<GameTab>(initialTab);
  const [caroTheme, setCaroTheme] = useState<CaroBoardTheme>('neon');
  const [soundEnabled, setSoundEnabled] = useState(true);

  useEffect(() => {
    if (params.tab === 'wheel' || params.tab === 'caro') {
      setActiveTab(params.tab);
    }
  }, [params.tab]);

  const coupleQuery = useCoupleQuery();
  const paired = coupleQuery.data?.status === 'ACTIVE';
  const { isRealtimeConnected } = usePartnerRealtimeLocation(paired);

  return (
    <ResponsiveScreen grouped>
      <View className="pt-3 pb-8">
        {/* Clean Header */}
        <View className="mb-3.5 flex-row items-center justify-between gap-2">
          <View className="flex-row items-center gap-3 flex-1 min-w-0">
            <Pressable
              onPress={() => router.back()}
              className="h-10 w-10 items-center justify-center rounded-full border border-borderStrong bg-surface active:bg-secondary"
            >
              <ChevronLeft size={20} color={BLUSH_COLORS.foreground} />
            </Pressable>
            <View className="flex-1 min-w-0">
              <Text
                className="text-lg font-bold text-foreground leading-tight"
                numberOfLines={1}
              >
                Trò chơi cặp đôi
              </Text>
              <View className="mt-0.5 flex-row items-center gap-1.5">
                <View
                  className={`h-2 w-2 rounded-full ${
                    isRealtimeConnected ? 'bg-[#10b981]' : 'bg-muted/50'
                  }`}
                />
                <Text className="text-xs font-medium text-muted">
                  {isRealtimeConnected ? 'Đã kết nối' : 'Đang kết nối'}
                </Text>
              </View>
            </View>
          </View>

          <View className="flex-row items-center gap-2">
            <Pressable
              onPress={() => setSoundEnabled((prev) => !prev)}
              className="h-10 w-10 items-center justify-center rounded-full border border-borderStrong bg-surface active:bg-secondary"
            >
              {soundEnabled ? (
                <Volume2 size={18} color={BLUSH_COLORS.primary} />
              ) : (
                <VolumeX size={18} color={BLUSH_COLORS.muted} />
              )}
            </Pressable>

            {activeTab === 'caro' ? (
              <Pressable
                onPress={() =>
                  setCaroTheme((prev) => (prev === 'neon' ? 'wood' : 'neon'))
                }
                className="h-10 w-10 items-center justify-center rounded-full border border-borderStrong bg-surface active:bg-secondary"
              >
                <Text className="text-base">🎨</Text>
              </Pressable>
            ) : (
              <View className="rounded-full border border-borderStrong bg-surface px-3 py-1.5">
                <Text className="text-xs font-semibold text-primary-softText">
                  🎡 May mắn
                </Text>
              </View>
            )}
          </View>
        </View>

        {/* Pill Segmented Switcher */}
        <View className="mb-3.5 flex-row rounded-full border border-borderStrong bg-surface p-1">
          <Pressable
            onPress={() => setActiveTab('caro')}
            className={`flex-1 rounded-full py-2 items-center ${
              activeTab === 'caro' ? 'bg-[#e12d68]' : 'bg-transparent'
            }`}
          >
            <Text
              className={`text-xs ${
                activeTab === 'caro'
                  ? 'font-bold text-white'
                  : 'font-semibold text-muted'
              }`}
            >
              Cờ caro
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setActiveTab('wheel')}
            className={`flex-1 rounded-full py-2 items-center ${
              activeTab === 'wheel' ? 'bg-[#e12d68]' : 'bg-transparent'
            }`}
          >
            <Text
              className={`text-xs ${
                activeTab === 'wheel'
                  ? 'font-bold text-white'
                  : 'font-semibold text-muted'
              }`}
            >
              Vòng quay
            </Text>
          </Pressable>
        </View>

        {coupleQuery.isLoading ? (
          <LoadingState label="Đang kiểm tra trạng thái cặp đôi..." />
        ) : !paired ? (
          <EmptyState
            title="Chưa ghép đôi"
            description="Hãy ghép đôi trước để cùng nhau chơi Cờ Caro và Vòng quay realtime trên hai máy."
            actionLabel="Ghép đôi ngay"
            onAction={() => router.push('/(onboarding)/pair-couple')}
          />
        ) : activeTab === 'caro' ? (
          <CaroGameView boardTheme={caroTheme} soundEnabled={soundEnabled} />
        ) : (
          <DecisionWheelView soundEnabled={soundEnabled} />
        )}
      </View>
    </ResponsiveScreen>
  );
}
