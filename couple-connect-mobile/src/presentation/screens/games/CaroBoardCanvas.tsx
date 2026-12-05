import React, { useMemo } from 'react';
import { GestureResponderEvent, Pressable, View } from 'react-native';
import Svg, {
  Circle,
  Defs,
  G,
  Line,
  RadialGradient,
  Stop,
  Text as SvgText,
} from 'react-native-svg';
import { getWinningLineEndpoints } from '@/domain/value-objects/CoupleGames';

export type CaroBoardTheme = 'neon' | 'wood';

const VIEWBOX_SIZE = 330;
const LEFT_PAD = 28;
const TOP_PAD = 26;
const STEP = 20.5;
const STONE_RADIUS = 7.6;

const STAR_POINTS_15 = [
  [3, 3],
  [3, 11],
  [7, 7],
  [11, 3],
  [11, 11],
] as const;

const THEME_PALETTE = {
  neon: {
    boardBg: '#220f24',
    coordColor: '#b79cb5',
    gridStroke: '#4a264b',
    hoshiFill: '#f472b6',
    aimColor: '#fde047',
    lastRing: '#fde047',
    winStrike: '#fde047',
  },
  wood: {
    boardBg: '#ecc391',
    coordColor: '#6b3a12',
    gridStroke: '#b27b42',
    hoshiFill: '#783f0f',
    aimColor: '#be123c',
    lastRing: '#be123c',
    winStrike: '#be123c',
  },
} as const;

export function StoneOrbBadge({
  mark,
  size = 28,
}: {
  mark: 'X' | 'O';
  size?: number;
}) {
  const gradId = mark === 'X' ? 'badgePinkOrb' : 'badgeMintOrb';
  return (
    <Svg width={size} height={size} viewBox="0 0 28 28">
      <Defs>
        <RadialGradient id="badgePinkOrb" cx="32%" cy="28%" r="70%">
          <Stop offset="0%" stopColor="#fbcfe8" />
          <Stop offset="45%" stopColor="#f472b6" />
          <Stop offset="100%" stopColor="#db2777" />
        </RadialGradient>
        <RadialGradient id="badgeMintOrb" cx="32%" cy="28%" r="70%">
          <Stop offset="0%" stopColor="#ccfbf1" />
          <Stop offset="45%" stopColor="#5eead4" />
          <Stop offset="100%" stopColor="#0d9488" />
        </RadialGradient>
      </Defs>
      <Circle
        cx={14.5}
        cy={15}
        r={11.5}
        fill={mark === 'X' ? 'rgba(236, 72, 153, 0.35)' : 'rgba(20, 184, 166, 0.32)'}
      />
      <Circle cx={14} cy={14} r={11.5} fill={`url(#${gradId})`} />
      <Circle cx={10.5} cy={10.2} r={3.1} fill="#ffffff" opacity={0.55} />
    </Svg>
  );
}

export interface CaroBoardCanvasProps {
  boardSize: number;
  cells: string[];
  winningCells: number[];
  lastMoveRow: number | null;
  lastMoveCol: number | null;
  pendingCell: { row: number; col: number } | null;
  myMark: 'X' | 'O';
  svgSize: number;
  theme: CaroBoardTheme;
  interactive: boolean;
  onSelectCell: (row: number, col: number) => void;
}

export function CaroBoardCanvas({
  boardSize,
  cells,
  winningCells,
  lastMoveRow,
  lastMoveCol,
  pendingCell,
  myMark,
  svgSize,
  theme,
  interactive,
  onSelectCell,
}: CaroBoardCanvasProps) {
  const palette = THEME_PALETTE[theme];
  const winningSet = useMemo(() => new Set(winningCells), [winningCells]);
  const winningEndpoints = useMemo(
    () => getWinningLineEndpoints(winningCells, boardSize),
    [winningCells, boardSize],
  );

  const pxX = (col: number) => LEFT_PAD + col * STEP;
  const pxY = (row: number) => TOP_PAD + row * STEP;

  const xMin = pxX(0);
  const xMax = pxX(boardSize - 1);
  const yMin = pxY(0);
  const yMax = pxY(boardSize - 1);

  const handlePress = (event: GestureResponderEvent) => {
    if (!interactive) {
      return;
    }
    const { locationX, locationY } = event.nativeEvent;
    const xSvg = (locationX / svgSize) * VIEWBOX_SIZE;
    const ySvg = (locationY / svgSize) * VIEWBOX_SIZE;
    const col = Math.max(
      0,
      Math.min(boardSize - 1, Math.round((xSvg - LEFT_PAD) / STEP)),
    );
    const row = Math.max(
      0,
      Math.min(boardSize - 1, Math.round((ySvg - TOP_PAD) / STEP)),
    );
    onSelectCell(row, col);
  };

  const renderStone = (
    row: number,
    col: number,
    mark: 'X' | 'O',
    options: { ghost?: boolean; isLast?: boolean; isWin?: boolean },
  ) => {
    const cx = pxX(col);
    const cy = pxY(row);
    const { ghost = false, isLast = false, isWin = false } = options;

    return (
      <G
        key={`${ghost ? 'ghost' : 'stone'}-${row}-${col}`}
        opacity={ghost ? 0.62 : 1}
      >
        {!ghost ? (
          <Circle
            cx={cx + 0.6}
            cy={cy + 1.4}
            r={STONE_RADIUS + 0.6}
            fill={
              mark === 'X'
                ? 'rgba(236, 72, 153, 0.38)'
                : 'rgba(20, 184, 166, 0.35)'
            }
          />
        ) : null}
        <Circle
          cx={cx}
          cy={cy}
          r={STONE_RADIUS}
          fill={mark === 'X' ? 'url(#pinkOrb)' : 'url(#mintOrb)'}
        />
        <Circle
          cx={cx - 2.3}
          cy={cy - 2.4}
          r={2.1}
          fill="#ffffff"
          opacity={0.55}
        />
        {isWin || isLast ? (
          <Circle
            cx={cx}
            cy={cy}
            r={STONE_RADIUS + 2.1}
            fill="none"
            stroke={isWin ? palette.winStrike : palette.lastRing}
            strokeWidth={isWin ? 1.8 : 1.3}
            opacity={isWin ? 0.95 : 0.85}
          />
        ) : null}
      </G>
    );
  };

  return (
    <View
      style={{ backgroundColor: palette.boardBg }}
      className="rounded-[22px] p-2.5 items-center justify-center"
    >
      <Pressable
        onPress={handlePress}
        disabled={!interactive}
        style={{ width: svgSize, height: svgSize }}
      >
        <Svg
          width={svgSize}
          height={svgSize}
          viewBox={`0 0 ${VIEWBOX_SIZE} ${VIEWBOX_SIZE}`}
          pointerEvents="none"
        >
          <Defs>
            <RadialGradient id="pinkOrb" cx="32%" cy="28%" r="70%">
              <Stop offset="0%" stopColor="#fbcfe8" />
              <Stop offset="45%" stopColor="#f472b6" />
              <Stop offset="100%" stopColor="#db2777" />
            </RadialGradient>
            <RadialGradient id="mintOrb" cx="32%" cy="28%" r="70%">
              <Stop offset="0%" stopColor="#ccfbf1" />
              <Stop offset="45%" stopColor="#5eead4" />
              <Stop offset="100%" stopColor="#0d9488" />
            </RadialGradient>
          </Defs>

          {/* Column A..O, Row 1..15 labels and Grid lines */}
          {Array.from({ length: boardSize }, (_, i) => {
            const cx = pxX(i);
            const cy = pxY(i);
            return (
              <G key={`grid-${i}`}>
                <SvgText
                  x={cx}
                  y={12}
                  fill={palette.coordColor}
                  fontSize={9.5}
                  fontWeight="600"
                  textAnchor="middle"
                >
                  {String.fromCharCode(65 + i)}
                </SvgText>
                <SvgText
                  x={13}
                  y={cy + 3.2}
                  fill={palette.coordColor}
                  fontSize={9.5}
                  fontWeight="600"
                  textAnchor="end"
                >
                  {String(i + 1)}
                </SvgText>
                <Line
                  x1={xMin}
                  y1={cy}
                  x2={xMax}
                  y2={cy}
                  stroke={palette.gridStroke}
                  strokeWidth={1}
                />
                <Line
                  x1={cx}
                  y1={yMin}
                  x2={cx}
                  y2={yMax}
                  stroke={palette.gridStroke}
                  strokeWidth={1}
                />
              </G>
            );
          })}

          {/* 5 Hoshi star points directly on intersections */}
          {boardSize === 15
            ? STAR_POINTS_15.map(([r, c]) => (
                <Circle
                  key={`hoshi-${r}-${c}`}
                  cx={pxX(c)}
                  cy={pxY(r)}
                  r={2.5}
                  fill={palette.hoshiFill}
                />
              ))
            : null}

          {/* Winning strike line */}
          {winningEndpoints ? (
            <Line
              x1={pxX(winningEndpoints.startCol)}
              y1={pxY(winningEndpoints.startRow)}
              x2={pxX(winningEndpoints.endCol)}
              y2={pxY(winningEndpoints.endRow)}
              stroke={palette.winStrike}
              strokeWidth={3.5}
              strokeLinecap="round"
              opacity={0.75}
            />
          ) : null}

          {/* Placed 3D stones */}
          {cells.map((cell, idx) => {
            if (cell !== 'X' && cell !== 'O') {
              return null;
            }
            const r = Math.floor(idx / boardSize);
            const c = idx % boardSize;
            const isLast = lastMoveRow === r && lastMoveCol === c;
            const isWin = winningSet.has(idx);
            return renderStone(r, c, cell, { isLast, isWin });
          })}

          {/* Aiming reticle + ghost stone */}
          {pendingCell ? (
            <G>
              <Circle
                cx={pxX(pendingCell.col)}
                cy={pxY(pendingCell.row)}
                r={10}
                fill="none"
                stroke={palette.aimColor}
                strokeWidth={1.5}
                strokeDasharray="3,2.5"
              />
              {renderStone(pendingCell.row, pendingCell.col, myMark, {
                ghost: true,
              })}
            </G>
          ) : null}
        </Svg>
      </Pressable>
    </View>
  );
}
