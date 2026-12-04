import React, { createContext, useContext } from 'react';
import { StyleProp, StyleSheet, Text, TextInput, TextStyle } from 'react-native';
import {
  DEFAULT_FONT_SCALE_PERCENT,
  useDisplayStore,
} from '@/presentation/stores/useDisplayStore';

const InsideScaledTextContext = createContext(false);

type RenderFn = (props: Record<string, unknown>, ref: unknown) => React.ReactNode;

interface PatchableComponent {
  render?: RenderFn;
  __coupleConnectFontScalePatched?: boolean;
}

function roundScaled(value: number): number {
  return Math.round(value * 10) / 10;
}

export function scaleTextStyle(
  style: StyleProp<TextStyle>,
  scale: number,
  insideText: boolean,
): StyleProp<TextStyle> {
  if (!Number.isFinite(scale) || scale === 1) {
    return style;
  }

  const flattened = StyleSheet.flatten(style) as TextStyle | undefined;
  const hasExplicitFontSize = typeof flattened?.fontSize === 'number';
  const hasExplicitLineHeight = typeof flattened?.lineHeight === 'number';

  if (hasExplicitFontSize) {
    const nextFontSize = roundScaled((flattened.fontSize as number) * scale);
    const patch: TextStyle = { fontSize: nextFontSize };
    if (hasExplicitLineHeight) {
      patch.lineHeight = roundScaled((flattened.lineHeight as number) * scale);
    }
    return [style, patch];
  }

  if (insideText) {
    return hasExplicitLineHeight
      ? [style, { lineHeight: roundScaled((flattened.lineHeight as number) * scale) }]
      : style;
  }

  const patch: TextStyle = { fontSize: roundScaled(14 * scale) };
  if (hasExplicitLineHeight) {
    patch.lineHeight = roundScaled((flattened.lineHeight as number) * scale);
  }
  return [style, patch];
}

function wrapTextLikeComponent(target: PatchableComponent, isContainerText: boolean): void {
  if (target.__coupleConnectFontScalePatched || typeof target.render !== 'function') {
    return;
  }

  const originalRender = target.render;

  target.render = function patchedRender(props: Record<string, unknown>, ref: unknown) {
    const percent = useDisplayStore((s) => s.fontScalePercent);
    const insideText = useContext(InsideScaledTextContext);
    const scale = (percent || DEFAULT_FONT_SCALE_PERCENT) / 100;

    const scaledStyle =
      scale === 1
        ? props.style
        : scaleTextStyle(props.style as StyleProp<TextStyle>, scale, insideText);

    const rendered = originalRender.call(
      this,
      scaledStyle === props.style ? props : { ...props, style: scaledStyle },
      ref,
    );

    if (!isContainerText || insideText) {
      return rendered;
    }

    return React.createElement(InsideScaledTextContext.Provider, { value: true }, rendered);
  };

  target.__coupleConnectFontScalePatched = true;
}

export function installGlobalFontScalePatch(): void {
  wrapTextLikeComponent(Text as unknown as PatchableComponent, true);
  wrapTextLikeComponent(TextInput as unknown as PatchableComponent, false);
}
