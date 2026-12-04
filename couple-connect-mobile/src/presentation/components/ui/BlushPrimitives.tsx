import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  Switch,
  Text,
  TextInput,
  TextInputProps,
  View,
} from 'react-native';
import { TELEMETRY_STATUS_LABELS, TelemetryStatus } from '@/shared/constants/telemetry';
import { BLUSH_COLORS } from '@/presentation/theme/colors';

export function Card({
  children,
  variant = 'surface',
  className = '',
}: {
  children: React.ReactNode;
  variant?: 'surface' | 'tint' | 'hero' | 'warning';
  className?: string;
}) {
  const variantClass =
    variant === 'hero'
      ? 'bg-hero'
      : variant === 'tint'
        ? 'border border-borderStrong bg-primary-tint'
        : variant === 'warning'
          ? 'border border-borderStrong bg-warning-bg'
          : 'border border-borderStrong bg-surface';
  return <View className={`rounded-[20px] p-5 ${variantClass} ${className}`}>{children}</View>;
}

export function SectionHeader({
  title,
  subtitle,
  rightAction,
}: {
  title: string;
  subtitle?: string;
  rightAction?: React.ReactNode;
}) {
  return (
    <View className="mb-3 flex-row items-center justify-between gap-3">
      <View className="flex-1">
        <Text className="text-lg font-semibold text-foreground">{title}</Text>
        {subtitle ? <Text className="mt-0.5 text-xs text-muted">{subtitle}</Text> : null}
      </View>
      {rightAction}
    </View>
  );
}

export function PrimaryButton({
  label,
  onPress,
  loading = false,
  disabled = false,
}: {
  label: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
}) {
  const isDisabled = disabled || loading;
  return (
    <Pressable
      onPress={onPress}
      disabled={isDisabled}
      className={`min-h-[48px] flex-row items-center justify-center rounded-2xl px-5 py-2.5 ${
        isDisabled ? 'bg-primary/60' : 'bg-primary active:bg-primary-hover'
      }`}
    >
      {loading ? <ActivityIndicator size="small" color="#ffffff" className="mr-2" /> : null}
      <Text className="text-center text-base font-semibold text-primary-foreground">{label}</Text>
    </Pressable>
  );
}

export function SecondaryButton({
  label,
  onPress,
  disabled = false,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      className="min-h-[46px] items-center justify-center rounded-2xl border border-borderStrong bg-primary-light px-4 py-2.5"
    >
      <Text className="text-center text-sm font-semibold text-primary-softText">{label}</Text>
    </Pressable>
  );
}

export function DangerButton({
  label,
  onPress,
  loading = false,
}: {
  label: string;
  onPress: () => void;
  loading?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={loading}
      className="min-h-[48px] flex-row items-center justify-center rounded-2xl border border-danger/30 bg-danger-bg px-4 py-2.5"
    >
      {loading ? <ActivityIndicator size="small" color={BLUSH_COLORS.danger} className="mr-2" /> : null}
      <Text className="text-center text-base font-semibold text-danger">{label}</Text>
    </Pressable>
  );
}

interface TextFieldProps extends TextInputProps {
  label: string;
  error?: string;
}

export function TextField({ label, error, ...inputProps }: TextFieldProps) {
  return (
    <View className="mb-3.5">
      <Text className="mb-1.5 text-sm font-medium text-foreground">{label}</Text>
      <TextInput
        placeholderTextColor={BLUSH_COLORS.muted}
        className={`min-h-[48px] rounded-2xl border bg-surface px-4 text-base text-foreground ${
          error ? 'border-danger' : 'border-borderStrong'
        }`}
        {...inputProps}
      />
      {error ? <Text className="mt-1 text-xs text-danger">{error}</Text> : null}
    </View>
  );
}

export function Badge({
  label,
  tone = 'blush',
}: {
  label: string;
  tone?: 'blush' | 'success' | 'warning' | 'danger' | 'neutral';
}) {
  const styles =
    tone === 'success'
      ? { bg: 'bg-success-bg', text: 'text-success' }
      : tone === 'warning'
        ? { bg: 'bg-warning-bg', text: 'text-warning' }
        : tone === 'danger'
          ? { bg: 'bg-danger-bg', text: 'text-danger' }
          : tone === 'neutral'
            ? { bg: 'bg-secondary', text: 'text-muted' }
            : { bg: 'bg-primary-light', text: 'text-primary-softText' };

  return (
    <View className={`self-start rounded-full px-3 py-1 ${styles.bg}`}>
      <Text className={`text-xs font-semibold ${styles.text}`}>{label}</Text>
    </View>
  );
}

export function TelemetryBadge({ status }: { status: TelemetryStatus }) {
  const tone =
    status === 'AVAILABLE'
      ? 'success'
      : status === 'PERMISSION_REVOKED'
        ? 'warning'
        : status === 'SHARING_DISABLED'
          ? 'danger'
          : 'neutral';
  return <Badge label={TELEMETRY_STATUS_LABELS[status]} tone={tone} />;
}

export function ToggleRow({
  title,
  description,
  value,
  onValueChange,
  disabled = false,
}: {
  title: string;
  description: string;
  value: boolean;
  onValueChange: (next: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <View className="flex-row items-center justify-between gap-3 py-3">
      <View className="flex-1">
        <Text className="text-base font-medium text-foreground">{title}</Text>
        <Text className="mt-0.5 text-xs leading-4 text-muted">{description}</Text>
      </View>
      <Switch
        value={value}
        onValueChange={onValueChange}
        disabled={disabled}
        trackColor={{ false: BLUSH_COLORS.switchTrackOff, true: BLUSH_COLORS.switchTrackOn }}
        thumbColor={value ? BLUSH_COLORS.primary : '#ffffff'}
      />
    </View>
  );
}

export function UsageBar({
  label,
  durationText,
  ratio,
  accent = 'primary',
}: {
  label: string;
  durationText: string;
  ratio: number;
  accent?: 'primary' | 'soft' | 'neutral';
}) {
  const clamped = Math.max(0.04, Math.min(1, Number.isFinite(ratio) ? ratio : 0));
  const fillClass =
    accent === 'soft' ? 'bg-primary-soft' : accent === 'neutral' ? 'bg-muted/50' : 'bg-primary';
  return (
    <View className="mb-3">
      <View className="mb-1 flex-row items-center justify-between">
        <Text className="flex-1 pr-2 text-sm font-medium text-foreground" numberOfLines={1}>
          {label}
        </Text>
        <Text className="text-xs font-semibold text-primary-softText">{durationText}</Text>
      </View>
      <View className="h-2.5 w-full overflow-hidden rounded-full bg-secondary">
        <View className={`h-2.5 rounded-full ${fillClass}`} style={{ width: `${Math.round(clamped * 100)}%` }} />
      </View>
    </View>
  );
}
