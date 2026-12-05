import { CaroGameState } from '@/domain/entities/models';

export interface WheelPresetTemplate {
  id: string;
  label: string;
  title: string;
  options: string[];
}

export const WHEEL_PRESET_TEMPLATES: readonly WheelPresetTemplate[] = [
  {
    id: 'food',
    label: 'Đồ ăn 🍜',
    title: 'Hôm nay ăn gì nè?',
    options: [
      'Trà sữa 🧋',
      'Bún bò 🍜',
      'Lẩu nướng 🍲',
      'Gà rán 🍗',
      'Cơm tấm 🍚',
      'Bánh tráng nướng 🥙',
    ],
  },
  {
    id: 'date',
    label: 'Đi chơi 🎡',
    title: 'Cuối tuần đi đâu đây?',
    options: [
      'Đi xem phim 🎬',
      'Cà phê chill ☕',
      'Đi dạo hóng gió 🌙',
      'Ăn vặt vỉa hè 🍢',
      'Chụp photobooth 📸',
      'Ở nhà ôm nhau 🛋️',
    ],
  },
  {
    id: 'chore',
    label: 'Ai làm? 🎲',
    title: 'Ai thực hiện thử thách?',
    options: [
      'Công chúa rửa chén 🫧',
      'Nô tài rửa chén 🫡',
      'Công chúa khao trà sữa 🧋',
      'Nô tài khao trà sữa 💳',
      'Cùng làm chung 💑',
      'Oẳn tù tì lại ✊',
    ],
  },
] as const;

export const WHEEL_SLICE_COLORS: readonly string[] = [
  '#f472b6',
  '#fb7185',
  '#f59e0b',
  '#34d399',
  '#60a5fa',
  '#a78bfa',
  '#f43f5e',
  '#14b8a6',
  '#fb923c',
  '#ec4899',
  '#818cf8',
  '#2dd4bf',
] as const;

export function getMyCaroMark(
  game: CaroGameState | null | undefined,
  userId?: string | null,
): 'X' | 'O' | null {
  if (!game || !userId) {
    return null;
  }
  if (game.playerXUserId === userId) {
    return 'X';
  }
  if (game.playerOUserId === userId) {
    return 'O';
  }
  return null;
}

export function isMyCaroTurn(
  game: CaroGameState | null | undefined,
  userId?: string | null,
): boolean {
  if (!game || !userId) {
    return false;
  }
  return game.status === 'PLAYING' && game.currentTurnUserId === userId;
}

/**
 * Computes cumulative clockwise CSS rotation degrees so slice `winningIndex`
 * (drawn clockwise starting from 12 o'clock) lands smoothly under the top pointer.
 */
export function computeWheelStopAngleDegrees(
  winningIndex: number,
  optionCount: number,
  currentAngleDeg: number,
): number {
  const safeCount = Math.max(optionCount, 2);
  const safeIndex = Math.max(0, Math.min(safeCount - 1, Math.floor(winningIndex)));
  const sliceAngle = 360 / safeCount;
  const centerOffsetFromTop = (safeIndex + 0.5) * sliceAngle;
  const targetMod = (360 - (centerOffsetFromTop % 360)) % 360;
  const currentMod = ((currentAngleDeg % 360) + 360) % 360;
  const deltaMod = (targetMod - currentMod + 360) % 360;
  const baseTurns = 5 * 360;
  return currentAngleDeg + baseTurns + deltaMod;
}

export type GameSoundEffect =
  | 'caro_aim'
  | 'caro_place'
  | 'caro_win'
  | 'caro_lose'
  | 'caro_reset'
  | 'wheel_tick'
  | 'wheel_win';

export interface CaroLineEndpoints {
  startRow: number;
  startCol: number;
  endRow: number;
  endCol: number;
}

/**
 * Formats zero-based Caro coordinates as column letter + 1-based row (e.g. (7, 7) -> "H8").
 */
export function formatCaroCoordinate(row: number, col: number): string {
  const safeCol = Math.max(0, Math.min(25, Math.floor(col)));
  const safeRow = Math.max(0, Math.floor(row)) + 1;
  const colLetter = String.fromCharCode(65 + safeCol);
  return `${colLetter}${safeRow}`;
}

/**
 * Counts how many moves have been placed on the Caro board.
 */
export function countCaroMoves(cells: readonly string[]): number {
  let count = 0;
  for (const cell of cells) {
    if (cell === 'X' || cell === 'O') {
      count += 1;
    }
  }
  return count;
}

/**
 * Computes extreme endpoints of the winning sequence so UI can render a strike line across it.
 */
export function getWinningLineEndpoints(
  winningCells: readonly number[],
  boardSize: number,
): CaroLineEndpoints | null {
  if (winningCells.length < 2 || boardSize <= 0) {
    return null;
  }
  const points = winningCells.map((idx) => ({
    row: Math.floor(idx / boardSize),
    col: idx % boardSize,
  }));
  points.sort((a, b) => (a.row !== b.row ? a.row - b.row : a.col - b.col));
  const first = points[0];
  const last = points[points.length - 1];
  if (!first || !last) {
    return null;
  }
  return {
    startRow: first.row,
    startCol: first.col,
    endRow: last.row,
    endCol: last.col,
  };
}

/**
 * Computes slice-boundary crossing timestamps (ms) under cubic ease-out rotation
 * (`progress(t) = 1 - (1 - t)^3`), throttled by `minGapMs` so fast early spins sound crisp.
 */
export function computeWheelTickDelaysMs(
  startAngleDeg: number,
  targetAngleDeg: number,
  optionCount: number,
  durationMs: number,
  minGapMs = 48,
): number[] {
  const deltaAngle = targetAngleDeg - startAngleDeg;
  if (deltaAngle <= 0 || optionCount < 2 || durationMs <= 0) {
    return [];
  }

  const sliceAngle = 360 / optionCount;
  const startStep = Math.floor(startAngleDeg / sliceAngle) + 1;
  const endStep = Math.floor(targetAngleDeg / sliceAngle);

  const delays: number[] = [];
  let lastAcceptedMs = -Infinity;
  const cutoffMs = Math.max(0, durationMs - 40);

  for (let step = startStep; step <= endStep; step += 1) {
    const boundaryDeg = step * sliceAngle;
    const progress = (boundaryDeg - startAngleDeg) / deltaAngle;
    if (progress <= 0 || progress >= 1) {
      continue;
    }
    const tNorm = 1 - Math.cbrt(1 - progress);
    const delayMs = Math.round(tNorm * durationMs);
    if (delayMs > cutoffMs) {
      continue;
    }
    if (delayMs - lastAcceptedMs >= minGapMs) {
      delays.push(delayMs);
      lastAcceptedMs = delayMs;
    }
  }

  return delays;
}
