import { create } from 'zustand';

export const MIN_FONT_SCALE_PERCENT = 85;
export const MAX_FONT_SCALE_PERCENT = 150;
export const DEFAULT_FONT_SCALE_PERCENT = 100;
export const FONT_SCALE_STEP = 5;

export function clampFontScalePercent(value: number): number {
  if (!Number.isFinite(value)) {
    return DEFAULT_FONT_SCALE_PERCENT;
  }
  return Math.round(
    Math.min(MAX_FONT_SCALE_PERCENT, Math.max(MIN_FONT_SCALE_PERCENT, value)),
  );
}

interface DisplayState {
  fontScalePercent: number;
  setFontScalePercent: (percent: number) => void;
}

export const useDisplayStore = create<DisplayState>((set) => ({
  fontScalePercent: DEFAULT_FONT_SCALE_PERCENT,
  setFontScalePercent: (percent) =>
    set({ fontScalePercent: clampFontScalePercent(percent) }),
}));
