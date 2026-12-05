import React, { useMemo, useState } from 'react';
import { Linking, Pressable, ScrollView, Text, View } from 'react-native';
import { ExternalLink, MapPin, Navigation, ShieldCheck, Trash2 } from 'lucide-react-native';
import { ResponsiveScreen } from '@/presentation/layouts/ResponsiveScreen';
import {
  Badge,
  Card,
  PrimaryButton,
  SecondaryButton,
  SectionHeader,
  TelemetryBadge,
  TextField,
} from '@/presentation/components/ui/BlushPrimitives';
import { BlushTileMap } from '@/presentation/components/map/BlushTileMap';
import { LoadingState } from '@/presentation/components/states/StateViews';
import { BLUSH_COLORS } from '@/presentation/theme/colors';
import { getAppContainer } from '@/di/container';
import {
  queryKeys,
  useGeofencesQuery,
  useLatestLocationsQuery,
  useLiveLocationTracking,
  useLocalOsPermissionsQuery,
  useLocationHistoryQuery,
  useLocationMutations,
  usePartnerRealtimeLocation,
} from '@/presentation/hooks/useCoupleConnect';
import { useResponsiveLayout } from '@/presentation/hooks/useResponsiveLayout';
import { useQueryClient } from '@tanstack/react-query';
import {
  formatRelativeSync,
  formatShortDateVi,
  formatTimeLocal,
  todayLocalDateIso,
} from '@/domain/value-objects/NighttimeStats';
import { formatPartnerBatteryLabel } from '@/domain/value-objects/CoupleAnniversary';
import {
  calculateDistanceMeters,
  classifyMotionState,
  formatDistanceLabel,
} from '@/shared/utils/geo';
import { toUserMessage } from '@/shared/errors/AppError';
import { useSessionStore } from '@/presentation/stores/useSessionStore';

const PLACE_PRESETS = ['Nhà', 'Trường', 'Công ty', 'Quán quen'] as const;
const RADIUS_PRESETS = [100, 150, 300, 500] as const;

function buildRecentDateOptions(): Array<{ iso: string; dayTitle: string; shortDate: string }> {
  const todayIso = todayLocalDateIso();
  const base = new Date();
  const list: Array<{ iso: string; dayTitle: string; shortDate: string }> = [];
  for (let i = 0; i < 7; i += 1) {
    const d = new Date(base.getFullYear(), base.getMonth(), base.getDate() - i);
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const formatted = formatShortDateVi(iso, todayIso);
    const prefix = formatted.title.split(' · ')[0] ?? formatted.shortLabel;
    list.push({ iso, dayTitle: prefix, shortDate: formatted.shortLabel });
  }
  return list;
}

export function MapScreen() {
  const { partnerName, deviceId } = useSessionStore();
  const queryClient = useQueryClient();
  const { mapHeight } = useResponsiveLayout();
  const [selectedDate, setSelectedDate] = useState(todayLocalDateIso());
  const [historyTarget, setHistoryTarget] = useState<'PARTNER' | 'SELF'>('PARTNER');
  const [fenceTarget, setFenceTarget] = useState<'SELF' | 'PARTNER'>('SELF');
  const [fenceLabel, setFenceLabel] = useState('');
  const [fenceRadius, setFenceRadius] = useState('150');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const dateOptions = useMemo(() => buildRecentDateOptions(), []);

  const latestQuery = useLatestLocationsQuery();
  const historyQuery = useLocationHistoryQuery(historyTarget, selectedDate);
  const geofencesQuery = useGeofencesQuery();
  const osPermsQuery = useLocalOsPermissionsQuery();
  const { captureAndSync, createGeofence, deleteGeofence } = useLocationMutations();
  const { liveSelfLocation, isTracking } = useLiveLocationTracking(true);
  const { isRealtimeConnected } = usePartnerRealtimeLocation(true);

  const bgLocationGranted = osPermsQuery.data?.locationBackgroundStatus === 'GRANTED';

  const handleEnableBackgroundTracking = async () => {
    setStatusMsg(null);
    try {
      const container = getAppContainer();
      const granted = await container.privacyUseCases.requestBackgroundLocationPermission();
      if (!granted) {
        setStatusMsg('Hãy chọn "Luôn cho phép" (Allow all the time) trong quyền Vị trí để cập nhật khi tắt màn hình.');
        return;
      }
      if (deviceId) {
        await container.privacyUseCases.updateSettings({
          deviceId,
          locationSharingEnabled: true,
          osLocationForeground: 'GRANTED',
          osLocationBackground: 'GRANTED',
        });
        await container.locationUseCases.syncBackgroundTracking(deviceId, true);
      }
      queryClient.invalidateQueries({ queryKey: queryKeys.osPermissions });
      queryClient.invalidateQueries({ queryKey: queryKeys.privacy });
      setStatusMsg('Đã bật cập nhật vị trí chạy nền ngay cả khi tắt màn hình.');
    } catch (err) {
      setStatusMsg(toUserMessage(err));
    }
  };

  const latest = latestQuery.data;
  const selfLoc = liveSelfLocation ?? latest?.selfLocation;
  const partnerLoc = latest?.partnerLocation;
  const focusLoc = partnerLoc ?? selfLoc;
  const selfMotion = classifyMotionState(selfLoc?.speedMps ?? null);
  const partnerBatteryUi = formatPartnerBatteryLabel(latest?.partnerBattery);

  const handleCaptureLocation = async () => {
    setStatusMsg(null);
    try {
      const ack = await captureAndSync.mutateAsync();
      setStatusMsg(`Đã đồng bộ ${ack.acceptedCount} tọa độ mới lên máy chủ.`);
    } catch (err) {
      setStatusMsg(toUserMessage(err));
    }
  };

  const handleCreateGeofence = async () => {
    setStatusMsg(null);
    const chosenLoc = fenceTarget === 'PARTNER' ? partnerLoc : selfLoc;
    if (!chosenLoc) {
      setStatusMsg(
        fenceTarget === 'PARTNER'
          ? `Chưa có vị trí gần đây của ${partnerName ?? 'người yêu'} để tạo vùng.`
          : 'Hãy bấm "Cập nhật vị trí ngay" để lấy tọa độ tạo vùng an toàn.',
      );
      return;
    }
    if (!fenceLabel.trim()) {
      setStatusMsg('Nhập tên vùng an toàn (vd: Nhà, Trường, Công ty).');
      return;
    }
    try {
      await createGeofence.mutateAsync({
        label: fenceLabel,
        latitude: chosenLoc.latitude,
        longitude: chosenLoc.longitude,
        radiusMeters: Number.parseFloat(fenceRadius) || 150,
        notifyOnEnter: true,
        notifyOnExit: true,
      });
      setFenceLabel('');
      setStatusMsg(
        fenceTarget === 'PARTNER'
          ? `Đã thêm vùng an toàn tại vị trí của ${partnerName ?? 'người yêu'}.`
          : 'Đã thêm vùng an toàn tại vị trí của bạn.',
      );
    } catch (err) {
      setStatusMsg(toUserMessage(err));
    }
  };

  return (
    <ResponsiveScreen grouped>
      <View className="pt-4 pb-6 gap-4">
        <View className="flex-row items-center justify-between gap-2">
          <View className="flex-1 pr-2">
            <Text className="text-xs font-medium text-muted">GPS thích ứng tiết kiệm pin</Text>
            <Text className="text-[26px] leading-[32px] font-bold text-foreground">Bản đồ đôi</Text>
          </View>
          {latest?.distanceMeters !== null && latest?.distanceMeters !== undefined ? (
            <Badge label={formatDistanceLabel(latest.distanceMeters)} tone="blush" />
          ) : null}
        </View>

        {latestQuery.isLoading ? (
          <LoadingState label="Đang tải vị trí..." />
        ) : (
          <Card className="p-0 overflow-hidden">
            <View style={{ height: mapHeight }} className="w-full bg-primary-tint">
              {focusLoc ? (
                <BlushTileMap
                  selfLocation={selfLoc}
                  partnerLocation={partnerLoc}
                  partnerName={partnerName}
                  selfSpeedMps={selfLoc?.speedMps ?? null}
                  partnerSpeedMps={partnerLoc?.speedMps ?? null}
                  geofences={geofencesQuery.data ?? []}
                  height={mapHeight}
                />
              ) : (
                <View className="flex-1 items-center justify-center p-6">
                  <MapPin size={32} color={BLUSH_COLORS.primary} />
                  <Text className="mt-2 text-center text-sm text-muted">
                    Chưa có tọa độ GPS nào. Bấm nút bên dưới để cập nhật vị trí của bạn.
                  </Text>
                </View>
              )}
            </View>
            <View className="p-4">
              <View className="mb-3 flex-row flex-wrap items-center justify-between gap-2">
                <Text className="text-sm font-semibold text-foreground">
                  {partnerName ?? 'Người yêu'}
                </Text>
                <View className="flex-row flex-wrap items-center gap-1.5">
                  {isRealtimeConnected ? <Badge label="Realtime" tone="success" /> : null}
                  {isTracking ? <Badge label="Theo dõi trực tiếp" tone="blush" /> : null}
                  {partnerBatteryUi ? (
                    <Badge
                      label={partnerBatteryUi.label}
                      tone={
                        partnerBatteryUi.isLow
                          ? 'danger'
                          : partnerBatteryUi.isCharging
                            ? 'success'
                            : 'neutral'
                      }
                    />
                  ) : null}
                  {latest ? <TelemetryBadge status={latest.partnerStatus} /> : null}
                </View>
              </View>
              <Text className="mb-2 text-xs text-muted">
                {partnerLoc
                  ? `Cập nhật gần nhất: ${formatRelativeSync(partnerLoc.recordedAt)} (sai số ±${Math.round(partnerLoc.accuracyMeters)}m)`
                  : 'Khi Android ở chế độ tiết kiệm pin hoặc ngoại tuyến, vị trí được đồng bộ theo đợt.'}
              </Text>
              {selfLoc ? (
                <Text className="mb-3 text-xs text-primary-softText">
                  Vị trí của bạn: {formatRelativeSync(selfLoc.recordedAt)} (sai số ±{Math.round(selfLoc.accuracyMeters)}m)
                  {selfMotion.label ? ` · ${selfMotion.label}` : ''}
                </Text>
              ) : null}
              <View className="gap-2">
                <PrimaryButton
                  label="Cập nhật vị trí ngay"
                  onPress={handleCaptureLocation}
                  loading={captureAndSync.isPending}
                />
                {!bgLocationGranted ? (
                  <SecondaryButton
                    label="Bật cập nhật khi tắt màn hình"
                    onPress={handleEnableBackgroundTracking}
                  />
                ) : null}
              </View>
              {statusMsg ? (
                <Text className="mt-2 text-xs font-medium text-primary-softText">{statusMsg}</Text>
              ) : null}
            </View>
          </Card>
        )}

        {/* History by date */}
        <Card>
          <SectionHeader
            title="Lịch sử di chuyển"
            subtitle="Chọn người & ngày muốn xem lại"
            rightAction={<Navigation size={18} color={BLUSH_COLORS.primary} />}
          />

          {/* Segmented Pill Control */}
          <View className="mb-3 flex-row rounded-2xl border border-borderStrong bg-primary-tint p-1">
            {(
              [
                { key: 'PARTNER', label: partnerName ?? 'Người yêu' },
                { key: 'SELF', label: 'Của bạn' },
              ] as const
            ).map((tab) => {
              const active = historyTarget === tab.key;
              return (
                <Pressable
                  key={tab.key}
                  onPress={() => setHistoryTarget(tab.key)}
                  className={`flex-1 items-center rounded-xl py-2.5 ${
                    active ? 'bg-primary' : 'bg-transparent'
                  }`}
                >
                  <Text
                    className={`text-sm font-semibold ${
                      active ? 'text-white' : 'text-primary-softText'
                    }`}
                    numberOfLines={1}
                  >
                    {tab.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {/* 7-Day Date Strip */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerClassName="gap-2 pb-3"
          >
            {dateOptions.map((opt) => {
              const active = selectedDate === opt.iso;
              return (
                <Pressable
                  key={opt.iso}
                  onPress={() => setSelectedDate(opt.iso)}
                  className={`min-w-[66px] items-center rounded-2xl border px-3 py-2 ${
                    active
                      ? 'border-primary bg-primary'
                      : 'border-borderStrong bg-surface'
                  }`}
                >
                  <Text
                    className={`text-[11px] font-semibold ${
                      active ? 'text-white/90' : 'text-muted'
                    }`}
                  >
                    {opt.dayTitle}
                  </Text>
                  <Text
                    className={`mt-0.5 text-xs font-bold ${
                      active ? 'text-white' : 'text-foreground'
                    }`}
                  >
                    {opt.shortDate}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          {historyQuery.isError ? (
            <Text className="text-xs text-muted">{toUserMessage(historyQuery.error)}</Text>
          ) : (() => {
            const points = historyQuery.data?.points ?? [];
            let totalMeters = 0;
            for (let i = 1; i < points.length; i += 1) {
              const prev = points[i - 1];
              const curr = points[i];
              if (prev && curr) {
                totalMeters += calculateDistanceMeters(
                  prev.latitude,
                  prev.longitude,
                  curr.latitude,
                  curr.longitude,
                );
              }
            }
            const recentCheckpoints = [...points].reverse().slice(0, 4);

            return (
              <View>
                {/* 2-Column Stat Bar */}
                <View className="flex-row gap-2.5">
                  <View className="flex-1 rounded-2xl bg-primary-tint px-3.5 py-2.5">
                    <Text className="text-[11px] font-medium text-muted">Điểm ghi nhận</Text>
                    <Text className="mt-0.5 text-lg font-bold text-primary">
                      {points.length} điểm
                    </Text>
                  </View>
                  <View className="flex-1 rounded-2xl bg-primary-tint px-3.5 py-2.5">
                    <Text className="text-[11px] font-medium text-muted">Quãng đường</Text>
                    <Text className="mt-0.5 text-lg font-bold text-foreground">
                      {points.length >= 2 ? formatDistanceLabel(totalMeters) : '--'}
                    </Text>
                  </View>
                </View>

                {/* Latest Checkpoints Timeline */}
                {recentCheckpoints.length > 0 ? (
                  <View className="mt-3 pt-1">
                    {recentCheckpoints.map((pt, idx) => {
                      const isLast = idx === recentCheckpoints.length - 1;
                      return (
                        <View
                          key={`${pt.recordedAt}-${idx}`}
                          className="flex-row items-start gap-3"
                        >
                          <View className="items-center pt-1.5">
                            <View className="h-2.5 w-2.5 rounded-full bg-primary" />
                            {!isLast ? (
                              <View className="my-1 h-7 w-[1.5px] bg-borderStrong" />
                            ) : null}
                          </View>
                          <View className="flex-1 flex-row items-center justify-between pb-3">
                            <View className="flex-1 pr-2">
                              <Text className="text-xs font-bold text-foreground">
                                {formatTimeLocal(pt.recordedAt)}{' '}
                                <Text className="font-normal text-muted">
                                  · ±{Math.round(pt.accuracyMeters)}m
                                </Text>
                              </Text>
                              <Text className="mt-0.5 text-[11px] text-muted" numberOfLines={1}>
                                {pt.latitude.toFixed(5)}, {pt.longitude.toFixed(5)}
                              </Text>
                            </View>
                            <Pressable
                              onPress={() =>
                                Linking.openURL(
                                  `https://www.google.com/maps/search/?api=1&query=${pt.latitude},${pt.longitude}`,
                                )
                              }
                              className="flex-row items-center gap-1 rounded-full border border-borderStrong bg-surface px-2.5 py-1"
                            >
                              <ExternalLink size={11} color={BLUSH_COLORS.primary} />
                              <Text className="text-[11px] font-semibold text-primary">Maps</Text>
                            </Pressable>
                          </View>
                        </View>
                      );
                    })}
                  </View>
                ) : (
                  <Text className="mt-3 text-xs text-muted">
                    Chưa có tọa độ nào được lưu trong ngày này.
                  </Text>
                )}
              </View>
            );
          })()}
        </Card>

        {/* Geofences */}
        <Card variant="tint">
          <SectionHeader
            title="Vùng an toàn"
            subtitle="Nhận thông báo khi người yêu đến hoặc rời điểm quen"
            rightAction={<ShieldCheck size={18} color={BLUSH_COLORS.primary} />}
          />

          {/* Quick Place Presets */}
          <View className="mb-2.5 flex-row flex-wrap gap-2">
            {PLACE_PRESETS.map((preset) => {
              const selected = fenceLabel.trim() === preset;
              return (
                <Pressable
                  key={preset}
                  onPress={() => setFenceLabel(preset)}
                  className={`rounded-full border px-3.5 py-1.5 ${
                    selected
                      ? 'border-primary bg-primary'
                      : 'border-borderStrong bg-surface'
                  }`}
                >
                  <Text
                    className={`text-xs font-semibold ${
                      selected ? 'text-white' : 'text-foreground'
                    }`}
                  >
                    {preset}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <TextField
            label="Tên địa điểm"
            value={fenceLabel}
            onChangeText={setFenceLabel}
            placeholder="Hoặc nhập tên riêng (vd: Ký túc xá)"
          />

          {/* Radius Selector Chips */}
          <Text className="mb-1.5 text-sm font-medium text-foreground">Bán kính vùng an toàn</Text>
          <View className="mb-4 flex-row gap-2">
            {RADIUS_PRESETS.map((radius) => {
              const active = Number.parseInt(fenceRadius, 10) === radius;
              return (
                <Pressable
                  key={radius}
                  onPress={() => setFenceRadius(String(radius))}
                  className={`flex-1 items-center rounded-2xl border py-2.5 ${
                    active
                      ? 'border-primary bg-primary'
                      : 'border-borderStrong bg-surface'
                  }`}
                >
                  <Text
                    className={`text-xs font-bold ${
                      active ? 'text-white' : 'text-foreground'
                    }`}
                  >
                    {radius}m
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {/* Target Location Selector */}
          <View className="mb-3 flex-row rounded-2xl border border-borderStrong bg-surface p-1">
            {(
              [
                { key: 'SELF', label: 'Vị trí của bạn' },
                { key: 'PARTNER', label: `Vị trí ${partnerName ?? 'người yêu'}` },
              ] as const
            ).map((opt) => {
              const active = fenceTarget === opt.key;
              return (
                <Pressable
                  key={opt.key}
                  onPress={() => setFenceTarget(opt.key)}
                  className={`flex-1 items-center rounded-xl py-2 ${
                    active ? 'bg-primary' : 'bg-transparent'
                  }`}
                >
                  <Text
                    className={`text-xs font-semibold ${
                      active ? 'text-white' : 'text-foreground'
                    }`}
                  >
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <PrimaryButton
            label={
              fenceTarget === 'PARTNER'
                ? `Tạo vùng tại chỗ ${partnerName ?? 'người yêu'}`
                : 'Tạo vùng tại vị trí hiện tại'
            }
            onPress={handleCreateGeofence}
            loading={createGeofence.isPending}
          />

          <View className="mt-4 gap-2">
            {(geofencesQuery.data ?? []).map((fence) => (
              <View
                key={fence.id}
                className="flex-row items-center justify-between gap-3 rounded-2xl border border-borderStrong bg-surface px-3.5 py-3"
              >
                <View className="h-9 w-9 items-center justify-center rounded-full bg-primary-light">
                  <ShieldCheck size={17} color={BLUSH_COLORS.primary} />
                </View>
                <View className="flex-1 pr-1">
                  <Text className="text-sm font-semibold text-foreground" numberOfLines={1}>
                    {fence.label}
                  </Text>
                  <Text className="text-xs text-muted">
                    Bán kính {Math.round(fence.radiusMeters)}m · Báo đến &amp; rời
                  </Text>
                </View>
                <Pressable
                  accessibilityLabel={`Xóa vùng ${fence.label}`}
                  onPress={() => deleteGeofence.mutate(fence.id)}
                  className="h-9 w-9 items-center justify-center rounded-full bg-danger-bg"
                >
                  <Trash2 size={16} color={BLUSH_COLORS.danger} />
                </Pressable>
              </View>
            ))}
            {(geofencesQuery.data ?? []).length === 0 ? (
              <View className="flex-row items-center gap-2 pt-1">
                <MapPin size={14} color={BLUSH_COLORS.muted} />
                <Text className="text-xs text-muted">
                  Chưa có vùng an toàn nào. Chọn tên phía trên để tạo nhanh.
                </Text>
              </View>
            ) : null}
          </View>
        </Card>
      </View>
    </ResponsiveScreen>
  );
}
