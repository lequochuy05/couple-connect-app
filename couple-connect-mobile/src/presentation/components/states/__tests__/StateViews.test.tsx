import React from 'react';
import renderer, { act, ReactTestRenderer } from 'react-test-renderer';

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

import {
  EmptyState,
  ErrorState,
  LoadingState,
  PermissionRequiredState,
  SharingDisabledState,
} from '@/presentation/components/states/StateViews';

describe('StateViews components', () => {
  it('renders LoadingState and SharingDisabledState text', () => {
    let tree!: ReactTestRenderer;
    act(() => {
      tree = renderer.create(
        <>
          <LoadingState label="Đang tải..." />
          <SharingDisabledState partnerName="Công chúa" />
        </>,
      );
    });
    const text = JSON.stringify(tree.toJSON());
    expect(text).toContain('Đang tải...');
    expect(text).toContain('Công chúa');
    expect(text).toContain('hiện đang tắt quyền chia sẻ mục này');
  });

  it('invokes action callbacks on EmptyState, PermissionRequiredState, and ErrorState', () => {
    const onAction = jest.fn();
    const onOpenSettings = jest.fn();
    const onRetry = jest.fn();

    let tree!: ReactTestRenderer;
    act(() => {
      tree = renderer.create(
        <>
          <EmptyState
            title="Trống"
            description="Chưa có dữ liệu"
            actionLabel="Bắt đầu"
            onAction={onAction}
          />
          <PermissionRequiredState
            title="Thiếu quyền"
            description="Cần cấp quyền"
            actionLabel="Mở cài đặt"
            onOpenSettings={onOpenSettings}
          />
          <ErrorState message="Mất kết nối" onRetry={onRetry} />
        </>,
      );
    });

    const buttons = tree.root.findAllByType('Pressable' as React.ElementType);
    expect(buttons).toHaveLength(3);
    act(() => {
      buttons[0]?.props.onPress?.();
      buttons[1]?.props.onPress?.();
      buttons[2]?.props.onPress?.();
    });

    expect(onAction).toHaveBeenCalledTimes(1);
    expect(onOpenSettings).toHaveBeenCalledTimes(1);
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});
