declare module 'react-test-renderer' {
  import type { ElementType, ReactElement, ReactNode } from 'react';

  export interface ReactTestInstance {
    type: ElementType | string;
    children: Array<ReactTestInstance | string>;
    props: {
      children?: ReactNode;
      onPress?: () => void;
      [key: string]: unknown;
    };
    findAllByType(type: ElementType): ReactTestInstance[];
    findByType(type: ElementType): ReactTestInstance;
  }

  export interface ReactTestRenderer {
    root: ReactTestInstance;
    toJSON(): unknown;
    unmount(): void;
  }

  export function act(callback: () => void | Promise<void>): void;

  const renderer: {
    create(element: ReactElement): ReactTestRenderer;
  };
  export default renderer;
}
