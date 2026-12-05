import React, { useEffect, useState } from 'react';
import { Modal, Pressable, Text, View } from 'react-native';
import { CalendarHeart, ChevronDown, ChevronUp, X } from 'lucide-react-native';
import {
  calculateCoupleMilestone,
  currentLocalDateIso,
  daysInMonth,
  formatIsoLocalDate,
  parseLocalDateParts,
} from '@/domain/value-objects/CoupleAnniversary';
import { PrimaryButton, SecondaryButton } from '@/presentation/components/ui/BlushPrimitives';
import { BLUSH_COLORS } from '@/presentation/theme/colors';

function StepperColumn({
  label,
  valueText,
  onIncrement,
  onDecrement,
}: {
  label: string;
  valueText: string;
  onIncrement: () => void;
  onDecrement: () => void;
}) {
  return (
    <View className="flex-1 items-center rounded-2xl border border-borderStrong bg-primary-tint py-2.5">
      <Text className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-muted">
        {label}
      </Text>
      <Pressable
        onPress={onIncrement}
        accessibilityLabel={`Tăng ${label}`}
        className="h-9 w-12 items-center justify-center rounded-xl active:bg-primary-light"
      >
        <ChevronUp size={20} color={BLUSH_COLORS.primary} />
      </Pressable>
      <Text className="my-1 text-xl font-bold text-foreground">{valueText}</Text>
      <Pressable
        onPress={onDecrement}
        accessibilityLabel={`Giảm ${label}`}
        className="h-9 w-12 items-center justify-center rounded-xl active:bg-primary-light"
      >
        <ChevronDown size={20} color={BLUSH_COLORS.primary} />
      </Pressable>
    </View>
  );
}

export function AnniversaryPickerModal({
  visible,
  initialDateIso,
  isSaving,
  errorMessage,
  onClose,
  onSave,
}: {
  visible: boolean;
  initialDateIso?: string | null;
  isSaving: boolean;
  errorMessage?: string | null;
  onClose: () => void;
  onSave: (isoDate: string) => Promise<void> | void;
}) {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [day, setDay] = useState(now.getDate());
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    setLocalError(null);
    const parsed = parseLocalDateParts(initialDateIso) ?? parseLocalDateParts(currentLocalDateIso());
    if (parsed) {
      setYear(parsed.year);
      setMonth(parsed.month);
      setDay(parsed.day);
    }
  }, [initialDateIso, visible]);

  if (!visible) {
    return null;
  }

  const maxDay = daysInMonth(year, month);
  const safeDay = Math.min(day, maxDay);
  const candidateIso = formatIsoLocalDate(year, month, safeDay);
  const todayIso = currentLocalDateIso();
  const isFutureDate = candidateIso > todayIso;
  const preview = calculateCoupleMilestone(candidateIso, todayIso);

  const stepDay = (delta: number) => {
    const next = safeDay + delta;
    if (next < 1) {
      setDay(maxDay);
    } else if (next > maxDay) {
      setDay(1);
    } else {
      setDay(next);
    }
  };

  const stepMonth = (delta: number) => {
    const next = ((month - 1 + delta + 12) % 12) + 1;
    setMonth(next);
    setDay((prev) => Math.min(prev, daysInMonth(year, next)));
  };

  const stepYear = (delta: number) => {
    const currentYear = new Date().getFullYear();
    const next = Math.min(currentYear, Math.max(1980, year + delta));
    setYear(next);
    setDay((prev) => Math.min(prev, daysInMonth(next, month)));
  };

  const handleSavePress = () => {
    if (isFutureDate) {
      setLocalError('Ngày bắt đầu yêu không thể lớn hơn hôm nay.');
      return;
    }
    setLocalError(null);
    onSave(candidateIso);
  };

  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <View
        className="flex-1 items-center justify-center px-5"
        style={{ backgroundColor: 'rgba(59, 29, 46, 0.58)' }}
      >
        <View className="w-full max-w-[380px] rounded-[28px] border border-borderStrong bg-surface p-5">
          <View className="mb-3 flex-row items-center justify-between gap-2">
            <View className="flex-row items-center gap-2">
              <View className="h-9 w-9 items-center justify-center rounded-full bg-primary-light">
                <CalendarHeart size={18} color={BLUSH_COLORS.primary} />
              </View>
              <Text className="text-lg font-bold text-foreground">Ngày bắt đầu yêu</Text>
            </View>
            <Pressable
              onPress={onClose}
              accessibilityLabel="Đóng hộp thoại ngày kỷ niệm"
              className="h-9 w-9 items-center justify-center rounded-full bg-primary-tint"
            >
              <X size={17} color={BLUSH_COLORS.muted} />
            </Pressable>
          </View>

          <Text className="mb-4 text-xs leading-5 text-muted">
            Cả hai bạn đều thấy chung bộ đếm ngày bên nhau và đếm ngược ngày kỷ niệm hàng năm.
          </Text>

          <View className="mb-4 flex-row gap-2.5">
            <StepperColumn
              label="Ngày"
              valueText={String(safeDay).padStart(2, '0')}
              onIncrement={() => stepDay(1)}
              onDecrement={() => stepDay(-1)}
            />
            <StepperColumn
              label="Tháng"
              valueText={String(month).padStart(2, '0')}
              onIncrement={() => stepMonth(1)}
              onDecrement={() => stepMonth(-1)}
            />
            <StepperColumn
              label="Năm"
              valueText={String(year)}
              onIncrement={() => stepYear(1)}
              onDecrement={() => stepYear(-1)}
            />
          </View>

          <View className="mb-4 rounded-2xl border border-border bg-primary-tint px-4 py-3">
            {isFutureDate ? (
              <Text className="text-center text-xs font-semibold text-danger">
                Ngày chọn đang ở tương lai ({candidateIso}).
              </Text>
            ) : preview ? (
              <Text className="text-center text-xs font-semibold text-primary-softText">
                Bên nhau {preview.daysTogether} ngày 💕 · Còn {preview.daysUntilNextAnniversary} ngày tới kỷ niệm {preview.nextAnniversaryNumber} năm
              </Text>
            ) : null}
          </View>

          {localError || errorMessage ? (
            <Text className="mb-3 text-center text-xs font-medium text-danger">
              {localError ?? errorMessage}
            </Text>
          ) : null}

          <View className="gap-2">
            <PrimaryButton
              label="Lưu ngày kỷ niệm"
              onPress={handleSavePress}
              loading={isSaving}
              disabled={isFutureDate}
            />
            <SecondaryButton label="Hủy" onPress={onClose} disabled={isSaving} />
          </View>
        </View>
      </View>
    </Modal>
  );
}
