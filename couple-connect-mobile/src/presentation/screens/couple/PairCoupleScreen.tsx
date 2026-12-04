import React, { useState } from 'react';
import { Alert, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { HeartHandshake, Sparkles } from 'lucide-react-native';
import { ResponsiveScreen } from '@/presentation/layouts/ResponsiveScreen';
import {
  Badge,
  Card,
  DangerButton,
  PrimaryButton,
  SecondaryButton,
  SectionHeader,
  TextField,
} from '@/presentation/components/ui/BlushPrimitives';
import { LoadingState } from '@/presentation/components/states/StateViews';
import { BLUSH_COLORS } from '@/presentation/theme/colors';
import {
  useCoupleMutations,
  useCoupleQuery,
  useInvitationsQuery,
} from '@/presentation/hooks/useCoupleConnect';
import { sanitizeInviteCode } from '@/domain/value-objects/NighttimeStats';
import { toUserMessage } from '@/shared/errors/AppError';

export function PairCoupleScreen() {
  const router = useRouter();
  const coupleQuery = useCoupleQuery();
  const invitationsQuery = useInvitationsQuery();
  const { createInvitation, acceptInvitation, rejectInvitation, disconnectCouple } =
    useCoupleMutations();

  const [targetEmail, setTargetEmail] = useState('');
  const [inviteCodeInput, setInviteCodeInput] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleCreateCode = async () => {
    setErrorMsg(null);
    setFeedback(null);
    try {
      const created = await createInvitation.mutateAsync(targetEmail.trim() || undefined);
      setFeedback(`Đã tạo mã mời ${created.inviteCode} (hiệu lực 24 giờ). Gửi mã này cho người yêu nhé!`);
      setTargetEmail('');
    } catch (err) {
      setErrorMsg(toUserMessage(err));
    }
  };

  const handleAccept = async (rawCode: string) => {
    setErrorMsg(null);
    setFeedback(null);
    try {
      await acceptInvitation.mutateAsync(sanitizeInviteCode(rawCode));
      router.replace('/(tabs)');
    } catch (err) {
      setErrorMsg(toUserMessage(err));
    }
  };

  const handleDisconnect = () => {
    Alert.alert(
      'Ngắt kết nối đôi?',
      'Cả hai sẽ ngay lập tức ngừng thấy vị trí và thống kê điện thoại của nhau. Dữ liệu cache trên máy sẽ được xóa.',
      [
        { text: 'Giữ kết nối', style: 'cancel' },
        {
          text: 'Ngắt kết nối',
          style: 'destructive',
          onPress: async () => {
            try {
              await disconnectCouple.mutateAsync();
            } catch (err) {
              setErrorMsg(toUserMessage(err));
            }
          },
        },
      ],
    );
  };

  const activePair = coupleQuery.data;
  const pendingInvitations = invitationsQuery.data ?? [];

  return (
    <ResponsiveScreen grouped>
      <View className="pt-5 pb-6">
        <View className="mb-4 flex-row items-center justify-between">
          <View>
            <Text className="text-xs font-semibold uppercase tracking-wider text-primary-softText">
              Kết nối 1:1 tự nguyện
            </Text>
            <Text className="mt-1 text-2xl font-bold text-foreground">Ghép đôi</Text>
          </View>
          <SecondaryButton label="Về Trang chủ" onPress={() => router.replace('/(tabs)')} />
        </View>

        {coupleQuery.isLoading ? (
          <LoadingState />
        ) : activePair ? (
          <Card variant="hero">
            <View className="flex-row items-center gap-3">
              <View className="h-12 w-12 items-center justify-center rounded-2xl bg-white/15">
                <HeartHandshake size={24} color={BLUSH_COLORS.heroAccent} />
              </View>
              <View className="flex-1">
                <Text className="text-xs text-white/75">Đang ghép đôi cùng</Text>
                <Text className="text-xl font-bold text-white">{activePair.partner.displayName}</Text>
                <Text className="text-xs text-white/75">{activePair.partner.email}</Text>
              </View>
            </View>
            <View className="mt-4 flex-row flex-wrap gap-2">
              <Badge
                label={
                  activePair.selfPermissions.locationSharingEnabled
                    ? 'Vị trí: Đang chia sẻ'
                    : 'Vị trí: Đang tắt'
                }
                tone={activePair.selfPermissions.locationSharingEnabled ? 'success' : 'neutral'}
              />
              <Badge
                label={
                  activePair.selfPermissions.screenTimeSharingEnabled
                    ? 'Screen Time: Đang chia sẻ'
                    : 'Screen Time: Đang tắt'
                }
                tone={activePair.selfPermissions.screenTimeSharingEnabled ? 'success' : 'neutral'}
              />
            </View>
            <View className="mt-5">
              <DangerButton
                label="Ngắt kết nối cặp đôi"
                onPress={handleDisconnect}
                loading={disconnectCouple.isPending}
              />
            </View>
          </Card>
        ) : (
          <View className="gap-4">
            <Card variant="tint">
              <SectionHeader
                title="1. Tạo mã mời cho người yêu"
                subtitle="Mỗi mã 8 ký tự chỉ dùng 1 lần, tự hết hạn sau 24 giờ."
                rightAction={<Sparkles size={20} color={BLUSH_COLORS.primary} />}
              />
              <TextField
                label="Email người yêu (không bắt buộc)"
                value={targetEmail}
                onChangeText={setTargetEmail}
                placeholder="nguoiyeu@example.com"
                autoCapitalize="none"
                keyboardType="email-address"
              />
              <PrimaryButton
                label="Tạo mã mời 8 ký tự"
                onPress={handleCreateCode}
                loading={createInvitation.isPending}
              />
              {feedback ? (
                <View className="mt-3 rounded-2xl bg-surface p-3.5 border border-borderStrong">
                  <Text className="text-sm font-medium text-primary-softText">{feedback}</Text>
                </View>
              ) : null}
            </Card>

            <Card>
              <SectionHeader
                title="2. Hoặc nhập mã từ người yêu"
                subtitle="Hai người phải chủ động xác nhận mới bắt đầu chia sẻ được."
              />
              <TextField
                label="Mã kết nối"
                value={inviteCodeInput}
                onChangeText={setInviteCodeInput}
                placeholder="VD: ABCD2345"
                autoCapitalize="characters"
              />
              <PrimaryButton
                label="Xác nhận ghép đôi"
                onPress={() => handleAccept(inviteCodeInput)}
                loading={acceptInvitation.isPending}
              />
            </Card>

            {pendingInvitations.length > 0 ? (
              <Card>
                <SectionHeader
                  title="Lời mời đang chờ"
                  subtitle="Các mã mời đã gửi hoặc được gửi đến bạn"
                />
                {pendingInvitations.map((inv) => (
                  <View
                    key={inv.id}
                    className="mb-3 rounded-2xl border border-borderStrong bg-primary-tint p-4"
                  >
                    <View className="flex-row items-center justify-between">
                      <Text className="text-lg font-bold tracking-widest text-primary-softText">
                        {inv.inviteCode}
                      </Text>
                      <Badge label={inv.status} tone="blush" />
                    </View>
                    <Text className="mt-1 text-xs text-muted">
                      Từ: {inv.inviterDisplayName}
                      {inv.targetEmail ? ` -> ${inv.targetEmail}` : ''}
                    </Text>
                    <View className="mt-3 flex-row gap-2">
                      <View className="flex-1">
                        <SecondaryButton
                          label="Chấp nhận"
                          onPress={() => handleAccept(inv.inviteCode)}
                        />
                      </View>
                      <View className="flex-1">
                        <SecondaryButton
                          label="Từ chối / Hủy"
                          onPress={() => rejectInvitation.mutate(inv.id)}
                        />
                      </View>
                    </View>
                  </View>
                ))}
              </Card>
            ) : null}
          </View>
        )}

        {errorMsg ? (
          <View className="mt-4 rounded-2xl bg-danger-bg px-4 py-3">
            <Text className="text-sm font-medium text-danger">{errorMsg}</Text>
          </View>
        ) : null}
      </View>
    </ResponsiveScreen>
  );
}
