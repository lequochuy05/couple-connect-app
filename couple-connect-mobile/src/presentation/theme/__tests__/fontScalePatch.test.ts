jest.mock('react-native', () => {
  const flatten = (input: unknown): Record<string, unknown> => {
    if (!input) return {};
    if (Array.isArray(input)) {
      return input.reduce<Record<string, unknown>>((acc, item) => ({ ...acc, ...flatten(item) }), {});
    }
    if (typeof input === 'object') {
      return input as Record<string, unknown>;
    }
    return {};
  };
  return {
    StyleSheet: { flatten },
    Text: {},
    TextInput: {},
  };
});

import { StyleSheet } from 'react-native';
import { clampFontScalePercent } from '@/presentation/stores/useDisplayStore';
import { scaleTextStyle } from '@/presentation/theme/fontScalePatch';

describe('fontScalePatch & display store', () => {
  it('clamps font scale percentage strictly between 85% and 150%', () => {
    expect(clampFontScalePercent(60)).toBe(85);
    expect(clampFontScalePercent(85)).toBe(85);
    expect(clampFontScalePercent(115.4)).toBe(115);
    expect(clampFontScalePercent(150)).toBe(150);
    expect(clampFontScalePercent(220)).toBe(150);
    expect(clampFontScalePercent(Number.NaN)).toBe(100);
  });

  it('scales explicit fontSize and lineHeight accurately at 85% and 150%', () => {
    const small = StyleSheet.flatten(scaleTextStyle({ fontSize: 16, lineHeight: 24 }, 0.85, false));
    expect(small.fontSize).toBe(13.6);
    expect(small.lineHeight).toBe(20.4);

    const large = StyleSheet.flatten(scaleTextStyle({ fontSize: 20, lineHeight: 28 }, 1.5, false));
    expect(large.fontSize).toBe(30);
    expect(large.lineHeight).toBe(42);
  });

  it('leaves nested Text without explicit fontSize unscaled so it inherits parent scale', () => {
    const rootDefault = StyleSheet.flatten(scaleTextStyle({ color: '#111' }, 1.5, false));
    expect(rootDefault.fontSize).toBe(21);

    const nestedDefault = StyleSheet.flatten(scaleTextStyle({ color: '#111' }, 1.5, true));
    expect(nestedDefault.fontSize).toBeUndefined();
  });
});
