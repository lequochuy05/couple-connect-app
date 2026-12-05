import React, { useEffect, useRef } from 'react';
import { Animated, Pressable, Text, View } from 'react-native';
import { Heart, X } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNotificationMutations } from '@/presentation/hooks/useCoupleConnect';
import { useRealtimeStore } from '@/presentation/stores/useRealtimeStore';
import { BLUSH_COLORS } from '@/presentation/theme/colors';

export function LovePingBanner() {
  const activeLovePing = useRealtimeStore((s) => s.activeLovePing);
  const dismiss = useRealtimeStore((s) => s.dismissLovePingBanner);
  const { markAsRead } = useNotificationMutations();
  const insets = useSafeAreaInsets();
  const translateY = useRef(new Animated.Value(-80)).current;
  const opacity = useRef(new Animated.Value(0)).current;

  const pingId = activeLovePing?.id ?? null;

  useEffect(() => {
    if (!pingId) {
      translateY.setValue(-80);
      opacity.setValue(0);
      return;
    }

    Animated.parallel([
      Animated.spring(translateY, {
        toValue: 0,
        tension: 65,
        friction: 10,
        useNativeDriver: true,
      }),
      Animated.timing(opacity, {
        toValue: 1,
        duration: 220,
        useNativeDriver: true,
      }),
    ]).start();

    const timer = setTimeout(() => {
      dismiss();
    }, 4_500);

    return () => clearTimeout(timer);
  }, [dismiss, opacity, pingId, translateY]);

  if (!activeLovePing) {
    return null;
  }

  const handleClose = () => {
    const id = activeLovePing.id;
    dismiss();
    if (id) {
      markAsRead.mutate(id);
    }
  };

  return (
    <View
      pointerEvents="box-none"
      style={{
        position: 'absolute',
        left: 16,
        right: 16,
        top: Math.max(insets.top + 8, 18),
        zIndex: 60,
      }}
    >
      <Animated.View style={{ transform: [{ translateY }], opacity }}>
        <Pressable
          onPress={handleClose}
          className="flex-row items-center gap-3 rounded-3xl border border-borderStrong bg-surface px-4 py-3.5 shadow-lg"
          style={{
            elevation: 8,
            shadowColor: '#3b1d2e',
            shadowOpacity: 0.16,
            shadowRadius: 12,
            shadowOffset: { width: 0, height: 6 },
          }}
        >
          <View className="h-10 w-10 items-center justify-center rounded-full bg-primary-light">
            <Heart size={18} color={BLUSH_COLORS.primary} fill={BLUSH_COLORS.primary} />
          </View>
          <View className="flex-1 pr-1">
            <Text className="text-xs font-semibold text-primary" numberOfLines={1}>
              {activeLovePing.title}
            </Text>
            <Text className="mt-0.5 text-sm font-bold text-foreground" numberOfLines={2}>
              {activeLovePing.body}
            </Text>
          </View>
          <Pressable
            onPress={handleClose}
            accessibilityLabel="Đóng lời nhắn"
            className="h-8 w-8 items-center justify-center rounded-full bg-primary-tint"
          >
            <X size={15} color={BLUSH_COLORS.muted} />
          </Pressable>
        </Pressable>
      </Animated.View>
    </View>
  );
}
