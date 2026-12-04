import { useWindowDimensions } from 'react-native';

export interface ResponsiveLayoutMetrics {
  width: number;
  height: number;
  isCompact: boolean;
  isTablet: boolean;
  horizontalPadding: number;
  contentMaxWidth: number;
  mapHeight: number;
}

export function useResponsiveLayout(): ResponsiveLayoutMetrics {
  const { width, height } = useWindowDimensions();
  const isCompact = width < 360;
  const isTablet = width >= 680;

  return {
    width,
    height,
    isCompact,
    isTablet,
    horizontalPadding: isCompact ? 12 : isTablet ? 24 : 16,
    contentMaxWidth: isTablet ? 760 : 640,
    mapHeight: Math.round(Math.min(420, Math.max(300, height * 0.42))),
  };
}
