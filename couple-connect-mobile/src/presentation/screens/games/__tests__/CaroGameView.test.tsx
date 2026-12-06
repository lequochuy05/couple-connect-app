import React from 'react';
import renderer, { act, ReactTestInstance, ReactTestRenderer } from 'react-test-renderer';
import { CaroGameState } from '@/domain/entities/models';

const readText = (node: ReactTestInstance): string =>
  node
    .findAllByType('Text' as React.ElementType)
    .map((t) => t.children.map((c) => (typeof c === 'string' ? c : '')).join(''))
    .join(' ');

const mockResetMutate = jest.fn();
const mockMoveMutate = jest.fn();
const mockRefetch = jest.fn();
const mockPlaySound = jest.fn();

let mockQueryState: {
  data: CaroGameState | undefined;
  isLoading: boolean;
  isError: boolean;
  error: unknown;
  refetch: () => void;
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

jest.mock('react-native-svg', () => {
  const actualReact = jest.requireActual('react');
  const host =
    (name: string) =>
    ({ children, ...props }: Record<string, unknown>) =>
      actualReact.createElement(name, props, children as React.ReactNode);
  return {
    __esModule: true,
    default: host('Svg'),
    Circle: host('Circle'),
    Defs: host('Defs'),
    G: host('G'),
    Line: host('Line'),
    RadialGradient: host('RadialGradient'),
    Stop: host('Stop'),
    Text: host('SvgText'),
  };
});

jest.mock('@/presentation/hooks/useCoupleConnect', () => ({
  useCaroGameQuery: () => mockQueryState,
  useCaroMutations: () => ({
    makeMove: { mutate: mockMoveMutate, isPending: false, isError: false, error: null },
    resetGame: { mutate: mockResetMutate, isPending: false, isError: false, error: null },
  }),
  useGameSound: () => mockPlaySound,
}));

jest.mock('@/presentation/hooks/useResponsiveLayout', () => ({
  useResponsiveLayout: () => ({
    width: 390,
    height: 844,
    isCompact: false,
    isTablet: false,
    horizontalPadding: 16,
    contentMaxWidth: 640,
    mapHeight: 340,
  }),
}));

jest.mock('@/presentation/stores/useSessionStore', () => ({
  useSessionStore: () => ({
    user: { id: 'u1', email: 'a@b.com', displayName: 'Nô tài', avatarKey: null, timezone: 'Asia/Ho_Chi_Minh' },
    partnerName: 'Công chúa',
  }),
}));

import { CaroGameView } from '@/presentation/screens/games/CaroGameView';

function createActiveGame(): CaroGameState {
  const cells = Array<string>(225).fill('');
  cells[7 * 15 + 7] = 'X';
  return {
    couplePairId: 'pair-1',
    boardSize: 15,
    playerXUserId: 'u1',
    playerOUserId: 'u2',
    currentTurnUserId: 'u1',
    status: 'PLAYING',
    winnerUserId: null,
    cells,
    lastMoveRow: 7,
    lastMoveCol: 7,
    winningCells: [],
    roundNumber: 2,
    scores: { u1: 3, u2: 1 },
    draws: 0,
    lastMoveAt: '2026-12-06T10:00:00Z',
  };
}

describe('CaroGameView', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders loading and error retry states properly', () => {
    mockQueryState = {
      data: undefined,
      isLoading: true,
      isError: false,
      error: null,
      refetch: mockRefetch,
    };

    let loadingTree!: ReactTestRenderer;
    act(() => {
      loadingTree = renderer.create(<CaroGameView boardTheme="neon" soundEnabled />);
    });
    expect(JSON.stringify(loadingTree.toJSON())).toContain('Đang tải bàn cờ Caro...');

    mockQueryState = {
      data: undefined,
      isLoading: false,
      isError: true,
      error: new Error('Network down'),
      refetch: mockRefetch,
    };
    let errorTree!: ReactTestRenderer;
    act(() => {
      errorTree = renderer.create(<CaroGameView boardTheme="neon" soundEnabled />);
    });
    const retryBtn = errorTree.root.findByType('Pressable' as React.ElementType);
    act(() => {
      retryBtn.props.onPress?.();
    });
    expect(mockRefetch).toHaveBeenCalledTimes(1);
  });

  it('renders scoreboard, triggers Ván mới, and toggles 2-tap vs 1-tap mode', () => {
    mockQueryState = {
      data: createActiveGame(),
      isLoading: false,
      isError: false,
      error: null,
      refetch: mockRefetch,
    };

    let tree!: ReactTestRenderer;
    act(() => {
      tree = renderer.create(<CaroGameView boardTheme="neon" soundEnabled />);
    });

    const initialJson = JSON.stringify(tree.toJSON());
    expect(initialJson).toContain('Bạn');
    expect(initialJson).toContain('Công chúa');
    expect(initialJson).toContain('Hòa ');
    expect(initialJson).toContain('Chạm vào giao điểm để ngắm trước');

    const pressables = tree.root.findAllByType('Pressable' as React.ElementType);
    const resetButton = pressables.find((node) => readText(node).includes('Ván mới'));
    expect(resetButton).toBeDefined();
    act(() => {
      resetButton?.props.onPress?.();
    });
    expect(mockResetMutate).toHaveBeenCalledTimes(1);

    const doubleTapToggle = pressables.find((node) =>
      readText(node).includes('Chạm 2 lần để đặt'),
    );
    expect(doubleTapToggle).toBeDefined();
    act(() => {
      doubleTapToggle?.props.onPress?.();
    });

    expect(JSON.stringify(tree.toJSON())).toContain('Chạm vào giao điểm để đánh ngay (1 chạm)');
  });
});
