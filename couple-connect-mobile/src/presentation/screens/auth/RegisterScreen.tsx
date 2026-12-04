import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Link, useRouter } from 'expo-router';
import { Heart } from 'lucide-react-native';
import { ResponsiveScreen } from '@/presentation/layouts/ResponsiveScreen';
import { Card, PrimaryButton, TextField } from '@/presentation/components/ui/BlushPrimitives';
import { BLUSH_COLORS } from '@/presentation/theme/colors';
import { useAuthMutations } from '@/presentation/hooks/useCoupleConnect';
import { toUserMessage } from '@/shared/errors/AppError';

export function RegisterScreen() {
  const router = useRouter();
  const { registerMutation } = useAuthMutations();
  const defaultTz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Ho_Chi_Minh';

  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [timezone, setTimezone] = useState(defaultTz);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleRegister = async () => {
    setErrorMsg(null);
    if (displayName.trim().length < 2) {
      setErrorMsg('Tên hiển thị cần ít nhất 2 ký tự.');
      return;
    }
    if (!email.includes('@')) {
      setErrorMsg('Email chưa đúng định dạng.');
      return;
    }
    if (password.length < 8) {
      setErrorMsg('Mật khẩu cần ít nhất 8 ký tự.');
      return;
    }

    try {
      await registerMutation.mutateAsync({ displayName, email, password, timezone });
      router.replace('/(onboarding)/pair-couple');
    } catch (err) {
      setErrorMsg(toUserMessage(err));
    }
  };

  return (
    <ResponsiveScreen grouped>
      <View className="pt-8 pb-8">
        <View className="mb-5 items-center">
          <View className="mb-3 h-14 w-14 items-center justify-center rounded-3xl bg-primary-light">
            <Heart size={26} color={BLUSH_COLORS.primary} fill={BLUSH_COLORS.primarySoft} />
          </View>
          <Text className="text-2xl font-bold text-foreground">Tạo tài khoản mới</Text>
          <Text className="mt-1 text-center text-sm text-muted">
            Hai người cần tạo tài khoản riêng rồi ghép đôi bằng mã mời
          </Text>
        </View>

        <Card>
          <TextField
            label="Tên hiển thị"
            value={displayName}
            onChangeText={setDisplayName}
            placeholder="Ví dụ: Huy hoặc Linh"
          />
          <TextField
            label="Email"
            value={email}
            onChangeText={setEmail}
            placeholder="ten@example.com"
            autoCapitalize="none"
            keyboardType="email-address"
          />
          <TextField
            label="Mật khẩu (tối thiểu 8 ký tự)"
            value={password}
            onChangeText={setPassword}
            placeholder="••••••••"
            secureTextEntry
          />
          <TextField
            label="Múi giờ"
            value={timezone}
            onChangeText={setTimezone}
            placeholder="Asia/Ho_Chi_Minh"
            autoCapitalize="none"
          />

          {errorMsg ? (
            <View className="mb-4 rounded-2xl bg-danger-bg px-4 py-3">
              <Text className="text-sm font-medium text-danger">{errorMsg}</Text>
            </View>
          ) : null}

          <PrimaryButton
            label="Đăng ký & tiếp tục"
            onPress={handleRegister}
            loading={registerMutation.isPending}
          />
        </Card>

        <View className="mt-5 flex-row items-center justify-center gap-1">
          <Text className="text-sm text-muted">Đã có tài khoản?</Text>
          <Link href="/(auth)/login" asChild>
            <Pressable hitSlop={8}>
              <Text className="text-sm font-semibold text-primary">Đăng nhập ngay</Text>
            </Pressable>
          </Link>
        </View>
      </View>
    </ResponsiveScreen>
  );
}
