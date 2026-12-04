import React from 'react';
import { Pressable, Text, View } from 'react-native';

interface ErrorBoundaryProps {
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'Đã xảy ra lỗi không mong muốn.',
    };
  }

  private handleReset = (): void => {
    this.setState({ hasError: false, message: '' });
  };

  render(): React.ReactNode {
    if (this.state.hasError) {
      return (
        <View className="flex-1 items-center justify-center bg-surface px-6">
          <Text className="text-xl font-semibold text-foreground text-center">
            Không thể hiển thị màn hình
          </Text>
          <Text className="mt-2 text-base text-muted text-center">{this.state.message}</Text>
          <Pressable
            onPress={this.handleReset}
            className="mt-6 min-h-[48px] items-center justify-center rounded-2xl bg-primary px-6"
          >
            <Text className="text-base font-semibold text-primary-foreground">Thử lại</Text>
          </Pressable>
        </View>
      );
    }

    return this.props.children;
  }
}
