import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Pressable,
  Text,
  TextInput,
  View,
} from 'react-native';
import Svg, { G, Path, Text as SvgText } from 'react-native-svg';
import { X } from 'lucide-react-native';
import { ErrorState, LoadingState } from '@/presentation/components/states/StateViews';
import {
  useDecisionWheelMutations,
  useDecisionWheelQuery,
  useGameSound,
} from '@/presentation/hooks/useCoupleConnect';
import { useSessionStore } from '@/presentation/stores/useSessionStore';
import {
  computeWheelStopAngleDegrees,
  computeWheelTickDelaysMs,
  WHEEL_PRESET_TEMPLATES,
  WHEEL_SLICE_COLORS,
} from '@/domain/value-objects/CoupleGames';
import { BLUSH_COLORS } from '@/presentation/theme/colors';
import { toUserMessage } from '@/shared/errors/AppError';

const WHEEL_SIZE = 256;
const VIEWBOX_SIZE = 260;
const WHEEL_CENTER = VIEWBOX_SIZE / 2;
const WHEEL_RADIUS = 122;

function buildSlicePath(startDeg: number, endDeg: number): string {
  const startRad = ((startDeg - 90) * Math.PI) / 180;
  const endRad = ((endDeg - 90) * Math.PI) / 180;
  const x1 = WHEEL_CENTER + WHEEL_RADIUS * Math.cos(startRad);
  const y1 = WHEEL_CENTER + WHEEL_RADIUS * Math.sin(startRad);
  const x2 = WHEEL_CENTER + WHEEL_RADIUS * Math.cos(endRad);
  const y2 = WHEEL_CENTER + WHEEL_RADIUS * Math.sin(endRad);
  const largeArc = endDeg - startDeg > 180 ? 1 : 0;
  return `M ${WHEEL_CENTER} ${WHEEL_CENTER} L ${x1} ${y1} A ${WHEEL_RADIUS} ${WHEEL_RADIUS} 0 ${largeArc} 1 ${x2} ${y2} Z`;
}

export function DecisionWheelView({ soundEnabled }: { soundEnabled: boolean }) {
  const { user, partnerName } = useSessionStore();
  const wheelQuery = useDecisionWheelQuery();
  const { updateWheel, spinWheel } = useDecisionWheelMutations();
  const playGameSound = useGameSound();

  const spinAnim = useRef(new Animated.Value(0)).current;
  const currentAngleRef = useRef(0);
  const seenSpinIdRef = useRef<string | null | undefined>(undefined);
  const soundEnabledRef = useRef(soundEnabled);
  const tickTimersRef = useRef<ReturnType<typeof setTimeout>[]>([]);

  const [isAnimating, setIsAnimating] = useState(false);
  const [newOptionText, setNewOptionText] = useState('');
  const [draftTitle, setDraftTitle] = useState('');

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

  const clearTickTimers = () => {
    for (const timer of tickTimersRef.current) {
      clearTimeout(timer);
    }
    tickTimersRef.current = [];
  };

  useEffect(() => {
    return () => {
      clearTickTimers();
    };
  }, []);

  const wheel = wheelQuery.data;

  useEffect(() => {
    if (wheel?.title !== undefined) {
      setDraftTitle(wheel.title);
    }
  }, [wheel?.title]);

  useEffect(() => {
    if (!wheel) {
      return;
    }

    if (seenSpinIdRef.current === undefined) {
      seenSpinIdRef.current = wheel.lastSpinId;
      if (
        wheel.lastSpinId &&
        wheel.lastWinningIndex !== null &&
        wheel.options.length >= 2
      ) {
        const sliceAngle = 360 / wheel.options.length;
        const centerOffset = (wheel.lastWinningIndex + 0.5) * sliceAngle;
        const initialAngle = (360 - (centerOffset % 360)) % 360;
        currentAngleRef.current = initialAngle;
        spinAnim.setValue(initialAngle);
      }
      return;
    }

    if (
      wheel.lastSpinId &&
      wheel.lastSpinId !== seenSpinIdRef.current &&
      wheel.lastWinningIndex !== null &&
      wheel.options.length >= 2
    ) {
      seenSpinIdRef.current = wheel.lastSpinId;
      const startAngle = currentAngleRef.current;
      const targetAngle = computeWheelStopAngleDegrees(
        wheel.lastWinningIndex,
        wheel.options.length,
        startAngle,
      );
      clearTickTimers();
      const tickDelays = computeWheelTickDelaysMs(
        startAngle,
        targetAngle,
        wheel.options.length,
        3600,
      );
      tickTimersRef.current = tickDelays.map((delayMs) =>
        setTimeout(() => {
          if (soundEnabledRef.current) {
            playGameSound('wheel_tick');
          }
        }, delayMs),
      );

      setIsAnimating(true);
      Animated.timing(spinAnim, {
        toValue: targetAngle,
        duration: 3600,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start(({ finished }) => {
        clearTickTimers();
        if (finished) {
          currentAngleRef.current = targetAngle;
          if (soundEnabledRef.current) {
            playGameSound('wheel_win');
          }
        }
        setIsAnimating(false);
      });
    }
  }, [wheel, spinAnim, playGameSound]);

  if (wheelQuery.isLoading) {
    return <LoadingState label="Đang tải vòng quay cặp đôi..." />;
  }

  if (wheelQuery.isError || !wheel) {
    return (
      <ErrorState
        message={toUserMessage(wheelQuery.error)}
        onRetry={() => wheelQuery.refetch()}
      />
    );
  }

  const options = wheel.options;
  const sliceAngle = 360 / Math.max(options.length, 2);
  const rotateInterpolate = spinAnim.interpolate({
    inputRange: [0, 360],
    outputRange: ['0deg', '360deg'],
  });

  const canSpin = !isAnimating && !spinWheel.isPending && options.length >= 2;

  const handleSpin = () => {
    if (!canSpin) {
      return;
    }
    spinWheel.mutate();
  };

  const handleAddOption = () => {
    const trimmed = newOptionText.trim();
    if (!trimmed || options.length >= 12 || isAnimating) {
      return;
    }
    setNewOptionText('');
    updateWheel.mutate({
      title: draftTitle.trim() || wheel.title,
      options: [...options, trimmed],
    });
  };

  const handleRemoveOption = (index: number) => {
    if (options.length <= 2 || isAnimating) {
      return;
    }
    updateWheel.mutate({
      title: draftTitle.trim() || wheel.title,
      options: options.filter((_, idx) => idx !== index),
    });
  };

  const handleSaveTitle = () => {
    const nextTitle = draftTitle.trim();
    if (!nextTitle || isAnimating) {
      return;
    }
    updateWheel.mutate({ title: nextTitle, options });
  };

  const actionError = spinWheel.isError
    ? toUserMessage(spinWheel.error)
    : updateWheel.isError
      ? toUserMessage(updateWheel.error)
      : null;

  const spunByLabel = wheel.lastSpunByUserId
    ? wheel.lastSpunByUserId === user?.id
      ? 'Bạn vừa quay'
      : `${partnerName ?? 'Người yêu'} vừa quay`
    : 'Kết quả gần nhất';

  return (
    <View className="gap-3.5">
      {/* Wheel Arena Card */}
      <View className="rounded-[24px] border border-borderStrong bg-surface p-4">
        <View className="mb-2 flex-row items-start justify-between gap-2">
          <View className="flex-1 min-w-0">
            <Text
              className="text-base font-bold text-foreground"
              numberOfLines={1}
            >
              {wheel.title || 'Vòng quay cặp đôi'}
            </Text>
            <Text className="mt-0.5 text-xs text-muted">
              Quay là cả hai máy cùng thấy kết quả realtime
            </Text>
          </View>
          <View className="rounded-full bg-primary-tint px-2.5 py-1">
            <Text className="text-xs font-semibold text-primary-softText">
              {options.length} mục
            </Text>
          </View>
        </View>

        {/* Wheel + Pointer + Center Hub */}
        <View className="my-3 items-center justify-center">
          <View
            style={{
              width: 0,
              height: 0,
              borderLeftWidth: 11,
              borderRightWidth: 11,
              borderTopWidth: 18,
              borderLeftColor: 'transparent',
              borderRightColor: 'transparent',
              borderTopColor: '#e12d68',
              marginBottom: -8,
              zIndex: 10,
            }}
          />

          <View className="items-center justify-center rounded-full border-4 border-[#fce7f3] bg-[#fdf2f8] p-1.5">
            <Animated.View
              style={{
                width: WHEEL_SIZE,
                height: WHEEL_SIZE,
                transform: [{ rotate: rotateInterpolate }],
              }}
            >
              <Svg
                width={WHEEL_SIZE}
                height={WHEEL_SIZE}
                viewBox={`0 0 ${VIEWBOX_SIZE} ${VIEWBOX_SIZE}`}
              >
                <G>
                  {options.map((opt, idx) => {
                    const startDeg = idx * sliceAngle;
                    const endDeg = (idx + 1) * sliceAngle;
                    const midDeg = startDeg + sliceAngle / 2;
                    const midRad = ((midDeg - 90) * Math.PI) / 180;
                    const tx = WHEEL_CENTER + WHEEL_RADIUS * 0.62 * Math.cos(midRad);
                    const ty = WHEEL_CENTER + WHEEL_RADIUS * 0.62 * Math.sin(midRad);
                    const textRotate = midDeg > 180 ? midDeg + 90 : midDeg - 90;
                    const shortLabel =
                      opt.length > 13 ? `${opt.slice(0, 12)}…` : opt;
                    const fillColor =
                      WHEEL_SLICE_COLORS[idx % WHEEL_SLICE_COLORS.length];

                    return (
                      <G key={`${idx}-${opt}`}>
                        <Path
                          d={buildSlicePath(startDeg, endDeg)}
                          fill={fillColor}
                          stroke="#ffffff"
                          strokeWidth={2}
                        />
                        <SvgText
                          x={tx}
                          y={ty}
                          fill="#ffffff"
                          fontSize={11}
                          fontWeight="bold"
                          textAnchor="middle"
                          alignmentBaseline="middle"
                          transform={`rotate(${textRotate}, ${tx}, ${ty})`}
                        >
                          {shortLabel}
                        </SvgText>
                      </G>
                    );
                  })}
                </G>
              </Svg>
            </Animated.View>

            {/* Clickable Center QUAY Hub */}
            <Pressable
              disabled={!canSpin}
              onPress={handleSpin}
              className="absolute h-12 w-12 items-center justify-center rounded-full border-[3px] border-[#e12d68] bg-surface"
            >
              <Text className="text-[11px] font-extrabold text-[#e12d68]">
                QUAY
              </Text>
            </Pressable>
          </View>
        </View>

        {/* Primary Spin Button */}
        <Pressable
          disabled={!canSpin}
          onPress={handleSpin}
          className={`mt-2 h-11 w-full items-center justify-center rounded-2xl px-4 ${
            canSpin ? 'bg-[#e12d68] active:bg-[#be185d]' : 'bg-[#f3a6be]'
          }`}
        >
          <Text className="text-sm font-bold text-white">
            {isAnimating || spinWheel.isPending
              ? 'Đang quay vòng...'
              : 'Quay ngay 🎡'}
          </Text>
        </Pressable>

        {/* Result Box */}
        {wheel.lastWinningOption ? (
          <View className="mt-3 items-center rounded-2xl border border-borderStrong bg-primary-tint px-3.5 py-2.5">
            <Text className="text-[11px] font-medium text-muted">
              {isAnimating ? 'Đang chọn kết quả...' : spunByLabel}
            </Text>
            <Text className="mt-0.5 text-base font-extrabold text-[#e12d68] text-center">
              {isAnimating ? '✨ ... ✨' : wheel.lastWinningOption}
            </Text>
          </View>
        ) : null}

        {actionError ? (
          <Text className="mt-2 text-center text-xs font-semibold text-danger">
            {actionError}
          </Text>
        ) : null}
      </View>

      {/* Preset Templates Card */}
      <View className="rounded-[22px] border border-borderStrong bg-surface p-3.5">
        <Text className="mb-2 text-xs font-bold text-foreground">Mẫu nhanh</Text>
        <View className="flex-row flex-wrap gap-2">
          {WHEEL_PRESET_TEMPLATES.map((tpl) => (
            <Pressable
              key={tpl.id}
              disabled={updateWheel.isPending || isAnimating}
              onPress={() =>
                updateWheel.mutate({
                  title: tpl.title,
                  options: [...tpl.options],
                })
              }
              className="rounded-full border border-borderStrong bg-primary-tint px-3.5 py-1.5 active:bg-primary-light"
            >
              <Text className="text-xs font-semibold text-primary-softText">
                {tpl.label}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>

      {/* Custom Options Card */}
      <View className="rounded-[22px] border border-borderStrong bg-surface p-3.5 gap-3">
        <View className="flex-row items-center justify-between">
          <Text className="text-xs font-bold text-foreground">
            Tuỳ chỉnh lựa chọn
          </Text>
          <Text className="text-[11px] text-muted">2–12 mục</Text>
        </View>

        <View className="flex-row items-center gap-2">
          <TextInput
            value={draftTitle}
            onChangeText={setDraftTitle}
            placeholder="Tiêu đề vòng quay..."
            placeholderTextColor={BLUSH_COLORS.muted}
            className="h-10 flex-1 rounded-xl border border-borderStrong bg-background px-3 text-xs text-foreground"
          />
          <Pressable
            disabled={updateWheel.isPending || !draftTitle.trim() || isAnimating}
            onPress={handleSaveTitle}
            className="h-10 items-center justify-center rounded-xl border border-borderStrong bg-primary-light px-3.5"
          >
            <Text className="text-xs font-bold text-primary-softText">Lưu</Text>
          </Pressable>
        </View>

        <View className="flex-row items-center gap-2">
          <TextInput
            value={newOptionText}
            onChangeText={setNewOptionText}
            placeholder="Thêm lựa chọn mới..."
            placeholderTextColor={BLUSH_COLORS.muted}
            onSubmitEditing={handleAddOption}
            className="h-10 flex-1 rounded-xl border border-borderStrong bg-background px-3 text-xs text-foreground"
          />
          <Pressable
            disabled={
              updateWheel.isPending ||
              !newOptionText.trim() ||
              options.length >= 12 ||
              isAnimating
            }
            onPress={handleAddOption}
            className="h-10 items-center justify-center rounded-xl border border-borderStrong bg-primary-light px-3.5"
          >
            <Text className="text-xs font-bold text-primary-softText">Thêm</Text>
          </Pressable>
        </View>

        <View className="flex-row flex-wrap gap-1.5">
          {options.map((opt, idx) => (
            <View
              key={`${idx}-${opt}`}
              className="flex-row items-center gap-1.5 rounded-full border border-borderStrong bg-secondary px-3 py-1"
            >
              <Text className="text-xs font-medium text-foreground">{opt}</Text>
              {options.length > 2 ? (
                <Pressable
                  hitSlop={6}
                  disabled={updateWheel.isPending || isAnimating}
                  onPress={() => handleRemoveOption(idx)}
                >
                  <X size={14} color={BLUSH_COLORS.muted} />
                </Pressable>
              ) : null}
            </View>
          ))}
        </View>
      </View>
    </View>
  );
}
