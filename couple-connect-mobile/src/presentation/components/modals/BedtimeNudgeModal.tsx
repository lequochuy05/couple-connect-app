import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Modal, Text, View } from 'react-native';
import { BellOff, Heart, MoonStar, Sun, Volume2 } from 'lucide-react-native';
import { PrimaryButton, SecondaryButton } from '@/presentation/components/ui/BlushPrimitives';
import { useNotificationMutations } from '@/presentation/hooks/useCoupleConnect';
import { useRealtimeStore } from '@/presentation/stores/useRealtimeStore';
import { BLUSH_COLORS } from '@/presentation/theme/colors';

export function BedtimeNudgeModal() {
  const activeAlert = useRealtimeStore((s) => s.activeBedtimeAlert);
  const dismiss = useRealtimeStore((s) => s.dismissBedtimeAlert);
  const { markAsRead, stopBedtimeAlarm } = useNotificationMutations();
  const [isRinging, setIsRinging] = useState(true);
  const shakeAnim = useRef(new Animated.Value(0)).current;
  const activeAlertId = activeAlert?.id ?? null;

  useEffect(() => {
    if (!activeAlertId) {
      stopBedtimeAlarm();
      return;
    }
    setIsRinging(true);
    return () => {
      stopBedtimeAlarm();
    };
  }, [activeAlertId, stopBedtimeAlarm]);

  useEffect(() => {
    if (!activeAlertId || !isRinging) {
      shakeAnim.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(shakeAnim, {
          toValue: 1,
          duration: 130,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(shakeAnim, {
          toValue: -1,
          duration: 130,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(shakeAnim, {
          toValue: 0,
          duration: 130,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [activeAlertId, isRinging, shakeAnim]);

  if (!activeAlert) {
    return null;
  }

  const isWakeUp = activeAlert.type === 'WAKEUP_CALL';
  const isLovePing = activeAlert.type === 'LOVE_PING';

  const handleStopSound = () => {
    setIsRinging(false);
    stopBedtimeAlarm();
  };

  const handleAcknowledge = () => {
    const id = activeAlert.id;
    setIsRinging(false);
    stopBedtimeAlarm();
    dismiss();
    markAsRead.mutate(id);
  };

  const badgeRotate = shakeAnim.interpolate({
    inputRange: [-1, 1],
    outputRange: ['-10deg', '10deg'],
  });
  const badgeScale = shakeAnim.interpolate({
    inputRange: [-1, 0, 1],
    outputRange: [1.06, 1, 1.06],
  });

  return (
    <Modal
      visible
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={handleAcknowledge}
    >
      <View
        className="flex-1 items-center justify-center px-6"
        style={{ backgroundColor: 'rgba(59, 29, 46, 0.72)' }}
      >
        <View className="w-full max-w-[380px] rounded-[28px] border border-borderStrong bg-hero p-6">
          <View className="mb-4 flex-row items-center justify-between">
            <Animated.View
              style={{ transform: [{ rotate: badgeRotate }, { scale: badgeScale }] }}
              className="h-12 w-12 items-center justify-center rounded-2xl bg-white/15"
            >
              {isWakeUp ? (
                <Sun size={26} color="#fde047" />
              ) : isLovePing ? (
                <Heart size={26} color={BLUSH_COLORS.heroAccent} fill={BLUSH_COLORS.heroAccent} />
              ) : (
                <MoonStar size={26} color={BLUSH_COLORS.heroAccent} />
              )}
            </Animated.View>
            <View className="flex-row items-center gap-2">
              <View className="flex-row items-center gap-1.5 rounded-full bg-white/15 px-3 py-1">
                {isRinging ? (
                  <Volume2 size={14} color={isWakeUp ? '#fde047' : BLUSH_COLORS.heroAccent} />
                ) : (
                  <BellOff size={14} color="rgba(255,255,255,0.75)" />
                )}
                <Text className="text-xs font-medium text-white">
                  {isRinging
                    ? isWakeUp
                      ? 'Đang gọi dậy & rung...'
                      : isLovePing
                        ? 'Đang phát voice & rung...'
                        : 'Đang reo chuông & rung...'
                    : 'Đã tắt tiếng'}
                </Text>
              </View>
              <Heart size={20} color={BLUSH_COLORS.heroAccent} fill={BLUSH_COLORS.heroAccent} />
            </View>
          </View>

          <Text className="text-xs font-semibold uppercase tracking-wider text-white/75">
            {isWakeUp
              ? 'Cuộc gọi đánh thức từ người thương'
              : isLovePing
                ? 'Nhắn iu 1 chạm từ người thương'
                : 'Lời nhắc từ người thương'}
          </Text>
          <Text className="mt-1 text-xl font-bold text-white">{activeAlert.title}</Text>
          <Text className="mt-3 rounded-2xl bg-white/10 p-4 text-base leading-6 text-white">
            {activeAlert.body}
          </Text>

          <View className="mt-5 gap-2.5">
            {isRinging ? (
              <SecondaryButton
                label={isLovePing ? 'Tắt tiếng' : 'Tắt chuông'}
                onPress={handleStopSound}
              />
            ) : null}
            <PrimaryButton
              label={
                isWakeUp
                  ? 'Okie, mình dậy liền ☀️'
                  : isLovePing
                    ? 'Okie, đã nghe iu 💕'
                    : 'Okie, đi ngủ liền 😴'
              }
              onPress={handleAcknowledge}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
}
