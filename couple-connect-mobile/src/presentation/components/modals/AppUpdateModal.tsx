import React from 'react';
import { Linking, Modal, Text, View } from 'react-native';
import { DownloadCloud, Sparkles } from 'lucide-react-native';
import { PrimaryButton, SecondaryButton } from '@/presentation/components/ui/BlushPrimitives';
import { useAppUpdateActions } from '@/presentation/hooks/useCoupleConnect';
import { useUpdateStore } from '@/presentation/stores/useUpdateStore';
import { BLUSH_COLORS } from '@/presentation/theme/colors';

function formatBytesMb(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 MB';
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function AppUpdateModal() {
  const modalVisible = useUpdateStore((s) => s.modalVisible);
  const lastCheck = useUpdateStore((s) => s.lastCheck);
  const downloadProgress = useUpdateStore((s) => s.downloadProgress);
  const statusMessage = useUpdateStore((s) => s.statusMessage);
  const dismissModal = useUpdateStore((s) => s.dismissModal);
  const { startApkUpdate, triggerInstallReadyApk } = useAppUpdateActions();

  if (!modalVisible || !lastCheck || !lastCheck.updateAvailable || !lastCheck.latest.apkUrl) {
    return null;
  }

  const { current, latest } = lastCheck;
  const isDownloading = downloadProgress.status === 'DOWNLOADING';
  const isReady = downloadProgress.status === 'READY';

  const handleOpenInBrowser = () => {
    if (latest.apkUrl) {
      Linking.openURL(latest.apkUrl).catch(() => {});
    }
  };

  return (
    <Modal
      visible
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={() => {
        if (!latest.mandatory && !isDownloading) {
          dismissModal();
        }
      }}
    >
      <View
        className="flex-1 items-center justify-center px-6"
        style={{ backgroundColor: 'rgba(59, 29, 46, 0.72)' }}
      >
        <View className="w-full max-w-[380px] rounded-[28px] border border-borderStrong bg-hero p-6">
          <View className="mb-4 flex-row items-center justify-between">
            <View className="h-12 w-12 items-center justify-center rounded-2xl bg-white/15">
              <DownloadCloud size={26} color={BLUSH_COLORS.heroAccent} />
            </View>
            <View className="flex-row items-center gap-1.5 rounded-full bg-white/15 px-3 py-1">
              <Sparkles size={14} color={BLUSH_COLORS.heroAccent} />
              <Text className="text-xs font-semibold text-white">
                v{current.versionName} → v{latest.latestVersionName}
              </Text>
            </View>
          </View>

          <Text className="text-xs font-semibold uppercase tracking-wider text-white/75">
            {latest.mandatory ? 'Bản cập nhật bắt buộc' : 'Đã có phiên bản APK mới'}
          </Text>
          <Text className="mt-1 text-xl font-bold text-white">
            Couple Connect v{latest.latestVersionName}
          </Text>

          {latest.releaseNotes ? (
            <View className="mt-3 rounded-2xl bg-white/10 p-4">
              <Text className="text-xs font-semibold uppercase tracking-wider text-white/70">
                Điểm mới trong bản này
              </Text>
              <Text className="mt-1.5 text-sm leading-5 text-white">
                {latest.releaseNotes}
              </Text>
            </View>
          ) : null}

          {isDownloading ? (
            <View className="mt-4 rounded-2xl bg-white/10 p-3.5">
              <View className="mb-1.5 flex-row items-center justify-between">
                <Text className="text-xs font-semibold text-white">
                  Đang tải bản APK mới...
                </Text>
                <Text className="text-xs font-bold text-white">
                  {downloadProgress.progressPercent}%
                </Text>
              </View>
              <View className="h-2.5 w-full overflow-hidden rounded-full bg-white/20">
                <View
                  className="h-2.5 rounded-full bg-primary-accent"
                  style={{
                    width: `${Math.max(4, downloadProgress.progressPercent)}%`,
                    backgroundColor: BLUSH_COLORS.heroAccent,
                  }}
                />
              </View>
              {downloadProgress.totalBytes > 0 ? (
                <Text className="mt-1 text-[11px] text-white/75">
                  {formatBytesMb(downloadProgress.downloadedBytes)} / {formatBytesMb(downloadProgress.totalBytes)}
                </Text>
              ) : null}
            </View>
          ) : null}

          {statusMessage ? (
            <Text className="mt-3 text-xs leading-5 text-white/90">{statusMessage}</Text>
          ) : null}

          {downloadProgress.status === 'FAILED' && downloadProgress.errorMessage ? (
            <Text className="mt-2 text-xs text-rose-200">{downloadProgress.errorMessage}</Text>
          ) : null}

          <View className="mt-5 gap-2.5">
            {isReady ? (
              <PrimaryButton label="Cài đặt bản APK đã tải" onPress={triggerInstallReadyApk} />
            ) : (
              <PrimaryButton
                label={isDownloading ? `Đang tải (${downloadProgress.progressPercent}%)` : 'Tải & Cài đặt ngay'}
                onPress={startApkUpdate}
                loading={isDownloading}
                disabled={isDownloading}
              />
            )}

            <SecondaryButton label="Mở link tải bằng trình duyệt" onPress={handleOpenInBrowser} />

            {!latest.mandatory && !isDownloading ? (
              <SecondaryButton label="Để sau" onPress={dismissModal} />
            ) : null}
          </View>
        </View>
      </View>
    </Modal>
  );
}
