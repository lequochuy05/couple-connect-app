import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Link, useRouter } from 'expo-router';
import { Heart } from 'lucide-react-native';
import { ResponsiveScreen } from '@/presentation/layouts/ResponsiveScreen';
import { Card, PrimaryButton, TextField } from '@/presentation/components/ui/BlushPrimitives';
import { BLUSH_COLORS } from '@/presentation/theme/colors';
import { useAuthMutations } from '@/presentation/hooks/useCoupleConnect';
import { toUserMessage } from '@/shared/errors/AppError';

export function LoginScreen() {
  const router = useRouter();
  const { loginMutation } = useAuthMutations();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleLogin = async () => {
    setErrorMsg(null);
    if (!email.trim() || !password) {
      setErrorMsg('Vui lòng nhập đầy đủ email và mật khẩu.');
      return;
    }
    try {
      await loginMutation.mutateAsync({ email, password });
      router.replace('/(tabs)');
    } catch (err) {
      setErrorMsg(toUserMessage(err));
    }
  };

  return (
    <ResponsiveScreen grouped>
      <View className="pt-10 pb-8">
        <View className="mb-6 items-center">
          <View className="mb-3 h-16 w-16 items-center justify-center rounded-3xl bg-primary-light">
            <Heart size={30} color={BLUSH_COLORS.primary} fill={BLUSH_COLORS.primarySoft} />
          </View>
          <Text className="text-[28px] leading-[34px] font-bold text-foreground">
            Couple Connect
          </Text>
          <Text className="mt-1 text-center text-sm text-muted">
            Đồng hành cùng nhau · Chia sẻ tự nguyện &amp; minh bạch
          </Text>
        </View>

        <Card>
          <Text className="mb-4 text-xl font-semibold text-foreground">Đăng nhập</Text>
          <TextField
            label="Email"
            value={email}
            onChangeText={setEmail}
            placeholder="ten@example.com"
            autoCapitalize="none"
            keyboardType="email-address"
          />
          <TextField
            label="Mật khẩu"
            value={password}
            onChangeText={setPassword}
            placeholder="Nhập mật khẩu"
            secureTextEntry
          />

          {errorMsg ? (
            <View className="mb-4 rounded-2xl bg-danger-bg px-4 py-3">
              <Text className="text-sm font-medium text-danger">{errorMsg}</Text>
            </View>
          ) : null}

          <PrimaryButton
            label="Đăng nhập"
            onPress={handleLogin}
            loading={loginMutation.isPending}
          />
        </Card>

        <View className="mt-5 flex-row items-center justify-center gap-1">
          <Text className="text-sm text-muted">Chưa có tài khoản?</Text>
          <Link href="/(auth)/register" asChild>
            <Pressable hitSlop={8}>
              <Text className="text-sm font-semibold text-primary">Tạo tài khoản mới</Text>
            </Pressable>
          </Link>
        </View>
      </View>
    </ResponsiveScreen>
  );
}
