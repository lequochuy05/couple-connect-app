import {
  computeWheelStopAngleDegrees,
  computeWheelTickDelaysMs,
  countCaroMoves,
  formatCaroCoordinate,
  getMyCaroMark,
  getWinningLineEndpoints,
  isMyCaroTurn,
  WHEEL_PRESET_TEMPLATES,
  WHEEL_SLICE_COLORS,
} from '@/domain/value-objects/CoupleGames';
import { CaroGameState } from '@/domain/entities/models';

const sampleGame: CaroGameState = {
  couplePairId: 'pair-1',
  boardSize: 15,
  playerXUserId: 'user-x',
  playerOUserId: 'user-o',
  currentTurnUserId: 'user-x',
  status: 'PLAYING',
  winnerUserId: null,
  cells: Array(225).fill(''),
  lastMoveRow: null,
  lastMoveCol: null,
  winningCells: [],
  roundNumber: 1,
  scores: { 'user-x': 0, 'user-o': 0 },
  draws: 0,
  lastMoveAt: null,
};

describe('CoupleGames value objects', () => {
  it('identifies my Caro mark and turn state accurately', () => {
    expect(getMyCaroMark(sampleGame, 'user-x')).toBe('X');
    expect(getMyCaroMark(sampleGame, 'user-o')).toBe('O');
    expect(getMyCaroMark(sampleGame, 'unknown')).toBeNull();
    expect(getMyCaroMark(null, 'user-x')).toBeNull();

    expect(isMyCaroTurn(sampleGame, 'user-x')).toBe(true);
    expect(isMyCaroTurn(sampleGame, 'user-o')).toBe(false);
    expect(
      isMyCaroTurn({ ...sampleGame, status: 'X_WON' }, 'user-x'),
    ).toBe(false);
  });

  it('computes cumulative wheel rotation landing winning slice center under 12 oclock pointer', () => {
    // 2 slices: index 0 has center at 90deg -> rotated by 270deg (+ 5*360 = 2070) brings it to top
    const twoSliceAngle = computeWheelStopAngleDegrees(0, 2, 0);
    expect(twoSliceAngle).toBe(2070);
    expect(((twoSliceAngle + 90) % 360)).toBe(0);

    // 6 slices: index 2 has center at 2.5 * 60 = 150deg -> targetMod = 210
    const sixSliceAngle = computeWheelStopAngleDegrees(2, 6, 0);
    expect(sixSliceAngle).toBe(5 * 360 + 210);
    expect(((sixSliceAngle + 150) % 360)).toBe(0);

    // 8 slices: sequential spin continues clockwise at least 5 full turns from currentAngle
    const spin1 = computeWheelStopAngleDegrees(5, 8, 45);
    expect(spin1).toBeGreaterThanOrEqual(45 + 5 * 360);
    const center5 = (5 + 0.5) * (360 / 8);
    expect(((spin1 + center5) % 360)).toBe(0);

    const spin2 = computeWheelStopAngleDegrees(1, 8, spin1);
    expect(spin2).toBeGreaterThanOrEqual(spin1 + 5 * 360);
    const center1 = (1 + 0.5) * (360 / 8);
    expect(((spin2 + center1) % 360)).toBe(0);
  });

  it('provides non-empty wheel presets and 12 slice colors', () => {
    expect(WHEEL_PRESET_TEMPLATES.length).toBeGreaterThanOrEqual(3);
    for (const tpl of WHEEL_PRESET_TEMPLATES) {
      expect(tpl.options.length).toBeGreaterThanOrEqual(2);
      expect(tpl.title.length).toBeGreaterThan(0);
    }
    expect(WHEEL_SLICE_COLORS.length).toBeGreaterThanOrEqual(12);
  });

  it('formats coordinates and counts played moves', () => {
    expect(formatCaroCoordinate(0, 0)).toBe('A1');
    expect(formatCaroCoordinate(7, 7)).toBe('H8');
    expect(formatCaroCoordinate(14, 14)).toBe('O15');
    expect(countCaroMoves(['', 'X', 'O', '', 'X'])).toBe(3);
  });

  it('computes winning line endpoints across all four directions and edge cases', () => {
    expect(getWinningLineEndpoints([], 15)).toBeNull();
    expect(getWinningLineEndpoints([112], 15)).toBeNull();
    expect(getWinningLineEndpoints([112, 113], 0)).toBeNull();

    // Horizontal on row 7 cols 4..8
    expect(
      getWinningLineEndpoints([7 * 15 + 8, 7 * 15 + 4, 7 * 15 + 6], 15),
    ).toEqual({ startRow: 7, startCol: 4, endRow: 7, endCol: 8 });

    // Vertical on col 5 rows 3..7
    expect(
      getWinningLineEndpoints([7 * 15 + 5, 3 * 15 + 5, 5 * 15 + 5], 15),
    ).toEqual({ startRow: 3, startCol: 5, endRow: 7, endCol: 5 });

    // Main diagonal (2,2) -> (6,6)
    expect(
      getWinningLineEndpoints([6 * 15 + 6, 2 * 15 + 2, 4 * 15 + 4], 15),
    ).toEqual({ startRow: 2, startCol: 2, endRow: 6, endCol: 6 });

    // Anti-diagonal (2,10) -> (6,6)
    expect(
      getWinningLineEndpoints([6 * 15 + 6, 2 * 15 + 10, 4 * 15 + 8], 15),
    ).toEqual({ startRow: 2, startCol: 10, endRow: 6, endCol: 6 });
  });

  it('computes decelerating wheel tick delays under cubic ease-out', () => {
    expect(computeWheelTickDelaysMs(100, 100, 6, 3600)).toEqual([]);
    expect(computeWheelTickDelaysMs(200, 100, 6, 3600)).toEqual([]);

    const target = computeWheelStopAngleDegrees(3, 6, 0);
    const delays = computeWheelTickDelaysMs(0, target, 6, 3600, 50);
    expect(delays.length).toBeGreaterThan(5);
    for (let i = 1; i < delays.length; i += 1) {
      expect((delays[i] ?? 0) - (delays[i - 1] ?? 0)).toBeGreaterThanOrEqual(50);
    }
    const firstGap = (delays[1] ?? 0) - (delays[0] ?? 0);
    const lastGap =
      (delays[delays.length - 1] ?? 0) - (delays[delays.length - 2] ?? 0);
    expect(lastGap).toBeGreaterThan(firstGap);
  });
});
