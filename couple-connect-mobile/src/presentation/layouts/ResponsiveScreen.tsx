import React from 'react';
import { RefreshControlProps, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useResponsiveLayout } from '@/presentation/hooks/useResponsiveLayout';

interface ResponsiveScreenProps {
  children: React.ReactNode;
  grouped?: boolean;
  scrollable?: boolean;
  refreshControl?: React.ReactElement<RefreshControlProps>;
}

/**
 * Responsive screen shell matching the locked Clean + Hồng phấn design system
 * across compact phones (320-360dp), standard phones, and Android tablets/foldables.
 */
export function ResponsiveScreen({
  children,
  grouped = false,
  scrollable = true,
  refreshControl,
}: ResponsiveScreenProps) {
  const bgClass = grouped ? 'bg-background' : 'bg-surface';
  const { horizontalPadding, contentMaxWidth } = useResponsiveLayout();

  return (
    <SafeAreaView className={`flex-1 ${bgClass}`} edges={['top', 'left', 'right']}>
      {scrollable ? (
        <ScrollView
          className="flex-1"
          contentContainerStyle={{
            width: '100%',
            maxWidth: contentMaxWidth,
            alignSelf: 'center',
            paddingHorizontal: horizontalPadding,
            paddingBottom: 112,
          }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          refreshControl={refreshControl}
        >
          {children}
        </ScrollView>
      ) : (
        <View
          className="flex-1"
          style={{
            width: '100%',
            maxWidth: contentMaxWidth,
            alignSelf: 'center',
            paddingHorizontal: horizontalPadding,
          }}
        >
          {children}
        </View>
      )}
    </SafeAreaView>
  );
}
