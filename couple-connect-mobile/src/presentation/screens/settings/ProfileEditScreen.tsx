import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { ResponsiveScreen } from '@/presentation/layouts/ResponsiveScreen';
import {
  Card,
  PrimaryButton,
  SecondaryButton,
  SectionHeader,
  TextField,
} from '@/presentation/components/ui/BlushPrimitives';
import { useAuthMutations } from '@/presentation/hooks/useCoupleConnect';
import { useSessionStore } from '@/presentation/stores/useSessionStore';
import { toUserMessage } from '@/shared/errors/AppError';

export function ProfileEditScreen() {
  const router = useRouter();
  const { user } = useSessionStore();
  const { updateProfileMutation, changePasswordMutation } = useAuthMutations();

  const [displayName, setDisplayName] = useState(user?.displayName ?? '');
  const [timezone, setTimezone] = useState(user?.timezone ?? 'Asia/Ho_Chi_Minh');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [profileMsg, setProfileMsg] = useState<string | null>(null);
  const [passwordMsg, setPasswordMsg] = useState<string | null>(null);

  const handleSaveProfile = async () => {
    setProfileMsg(null);
    try {
      await updateProfileMutation.mutateAsync({ displayName, timezone });
      setProfileMsg('Đã cập nhật hồ sơ thành công.');
    } catch (err) {
      setProfileMsg(toUserMessage(err));
    }
  };

  const handleChangePassword = async () => {
    setPasswordMsg(null);
    try {
      await changePasswordMutation.mutateAsync({ currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      setPasswordMsg('Đã đổi mật khẩu thành công.');
    } catch (err) {
      setPasswordMsg(toUserMessage(err));
    }
  };

  return (
    <ResponsiveScreen grouped>
      <View className="pt-5 pb-6 gap-4">
        <View className="flex-row items-center justify-between">
          <Text className="text-2xl font-bold text-foreground">Hồ sơ &amp; Mật khẩu</Text>
          <SecondaryButton label="Quay lại" onPress={() => router.back()} />
        </View>

        <Card>
          <SectionHeader title="Thông tin cá nhân" subtitle={user?.email} />
          <TextField label="Tên hiển thị" value={displayName} onChangeText={setDisplayName} />
          <TextField label="Múi giờ" value={timezone} onChangeText={setTimezone} autoCapitalize="none" />
          {profileMsg ? <Text className="mb-3 text-sm text-primary-softText">{profileMsg}</Text> : null}
          <PrimaryButton
            label="Lưu hồ sơ"
            onPress={handleSaveProfile}
            loading={updateProfileMutation.isPending}
          />
        </Card>

        <Card variant="tint">
          <SectionHeader
            title="Đổi mật khẩu"
            subtitle="Thay thế quy trình reset qua email trong phiên bản cá nhân"
          />
          <TextField
            label="Mật khẩu hiện tại"
            value={currentPassword}
            onChangeText={setCurrentPassword}
            secureTextEntry
          />
          <TextField
            label="Mật khẩu mới (tối thiểu 8 ký tự)"
            value={newPassword}
            onChangeText={setNewPassword}
            secureTextEntry
          />
          {passwordMsg ? <Text className="mb-3 text-sm text-primary-softText">{passwordMsg}</Text> : null}
          <PrimaryButton
            label="Cập nhật mật khẩu"
            onPress={handleChangePassword}
            loading={changePasswordMutation.isPending}
          />
        </Card>
      </View>
    </ResponsiveScreen>
  );
}
