import React from 'react';
import renderer, { act, ReactTestInstance, ReactTestRenderer } from 'react-test-renderer';

const readText = (node: ReactTestInstance): string =>
  node
    .findAllByType('Text' as React.ElementType)
    .map((t) => t.children.map((c) => (typeof c === 'string' ? c : '')).join(''))
    .join(' ');

const mockBack = jest.fn();
const mockPush = jest.fn();

let mockCoupleState: {
  data: { status: 'ACTIVE' | 'DISCONNECTED' } | null;
  isLoading: boolean;
};

jest.mock('react-native', () => {
  const actualReact = jest.requireActual('react');
  const host =
    (name: string) =>
    ({ children, ...props }: Record<string, unknown>) =>
      actualReact.createElement(name, props, children as React.ReactNode);
  return {
    View: host('View'),
    Text: host('Text'),
    Pressable: host('Pressable'),
    ActivityIndicator: host('ActivityIndicator'),
  };
});

jest.mock('expo-router', () => ({
  useRouter: () => ({ back: mockBack, push: mockPush }),
  useLocalSearchParams: () => ({ tab: 'caro' }),
}));

jest.mock('lucide-react-native', () => {
  const actualReact = jest.requireActual('react');
  const icon =
    (name: string) =>
    (props: Record<string, unknown>) =>
      actualReact.createElement(name, props);
  return {
    ChevronLeft: icon('ChevronLeft'),
    Volume2: icon('Volume2'),
    VolumeX: icon('VolumeX'),
  };
});

jest.mock('@/presentation/layouts/ResponsiveScreen', () => ({
  ResponsiveScreen: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

jest.mock('@/presentation/hooks/useCoupleConnect', () => ({
  useCoupleQuery: () => mockCoupleState,
  usePartnerRealtimeLocation: () => ({ isRealtimeConnected: true }),
}));

jest.mock('@/presentation/screens/games/CaroGameView', () => ({
  CaroGameView: ({ boardTheme, soundEnabled }: { boardTheme: string; soundEnabled: boolean }) => (
    <>{`CARO_VIEW:${boardTheme}:${String(soundEnabled)}`}</>
  ),
}));

jest.mock('@/presentation/screens/games/DecisionWheelView', () => ({
  DecisionWheelView: ({ soundEnabled }: { soundEnabled: boolean }) => (
    <>{`WHEEL_VIEW:${String(soundEnabled)}`}</>
  ),
}));

import { GamesScreen } from '@/presentation/screens/games/GamesScreen';

describe('GamesScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('shows unpaired empty state and navigates to pair-couple when tapped', () => {
    mockCoupleState = { data: { status: 'DISCONNECTED' }, isLoading: false };

    let tree!: ReactTestRenderer;
    act(() => {
      tree = renderer.create(<GamesScreen />);
    });

    const json = JSON.stringify(tree.toJSON());
    expect(json).toContain('Chưa ghép đôi');

    const pairBtn = tree.root
      .findAllByType('Pressable' as React.ElementType)
      .find((node) => readText(node).includes('Ghép đôi ngay'));
    expect(pairBtn).toBeDefined();
    act(() => {
      pairBtn?.props.onPress?.();
    });
    expect(mockPush).toHaveBeenCalledWith('/(onboarding)/pair-couple');
  });

  it('switches between Caro and Wheel tabs and toggles theme and sound', () => {
    mockCoupleState = { data: { status: 'ACTIVE' }, isLoading: false };

    let tree!: ReactTestRenderer;
    act(() => {
      tree = renderer.create(<GamesScreen />);
    });

    expect(JSON.stringify(tree.toJSON())).toContain('CARO_VIEW:neon:true');
    expect(JSON.stringify(tree.toJSON())).toContain('Đã kết nối');

    const pressables = tree.root.findAllByType('Pressable' as React.ElementType);
    const themeBtn = pressables.find((node) => readText(node).includes('🎨'));
    expect(themeBtn).toBeDefined();
    act(() => {
      themeBtn?.props.onPress?.();
    });
    expect(JSON.stringify(tree.toJSON())).toContain('CARO_VIEW:wood:true');

    const muteBtn = tree.root
      .findAllByType('Pressable' as React.ElementType)
      .find((node) => node.findAllByType('Volume2' as React.ElementType).length > 0);
    expect(muteBtn).toBeDefined();
    act(() => {
      muteBtn?.props.onPress?.();
    });
    expect(JSON.stringify(tree.toJSON())).toContain('CARO_VIEW:wood:false');

    const wheelTabBtn = tree.root
      .findAllByType('Pressable' as React.ElementType)
      .find((node) => readText(node).includes('Vòng quay'));
    expect(wheelTabBtn).toBeDefined();
    act(() => {
      wheelTabBtn?.props.onPress?.();
    });
    expect(JSON.stringify(tree.toJSON())).toContain('WHEEL_VIEW:false');
  });
});
