import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { ErrorState, LoadingState } from '@/presentation/components/states/StateViews';
import {
  useCaroGameQuery,
  useCaroMutations,
  useGameSound,
} from '@/presentation/hooks/useCoupleConnect';
import { useResponsiveLayout } from '@/presentation/hooks/useResponsiveLayout';
import { useSessionStore } from '@/presentation/stores/useSessionStore';
import { CaroGameStatus } from '@/domain/entities/models';
import {
  countCaroMoves,
  formatCaroCoordinate,
  GameSoundEffect,
  getMyCaroMark,
  isMyCaroTurn,
} from '@/domain/value-objects/CoupleGames';
import {
  CaroBoardCanvas,
  CaroBoardTheme,
  StoneOrbBadge,
} from '@/presentation/screens/games/CaroBoardCanvas';
import { toUserMessage } from '@/shared/errors/AppError';

export function CaroGameView({
  boardTheme,
  soundEnabled,
}: {
  boardTheme: CaroBoardTheme;
  soundEnabled: boolean;
}) {
  const { user, partnerName } = useSessionStore();
  const { width, contentMaxWidth, horizontalPadding } = useResponsiveLayout();
  const caroQuery = useCaroGameQuery();
  const { makeMove, resetGame } = useCaroMutations();
  const playGameSound = useGameSound();

  const [doubleTapMode, setDoubleTapMode] = useState(true);
  const [pendingCell, setPendingCell] = useState<{
    row: number;
    col: number;
  } | null>(null);

  const prevSnapshotRef = useRef<{
    roundNumber: number;
    moves: number;
    status: CaroGameStatus;
  } | null>(null);

  const playIfEnabled = useCallback(
    (effect: GameSoundEffect) => {
      if (soundEnabled) {
        playGameSound(effect);
      }
    },
    [soundEnabled, playGameSound],
  );

  const game = caroQuery.data;

  useEffect(() => {
    setPendingCell(null);
  }, [game?.currentTurnUserId, game?.roundNumber, game?.status]);

  useEffect(() => {
    if (!game) {
      return;
    }
    const moves = countCaroMoves(game.cells);
    const prev = prevSnapshotRef.current;
    if (!prev) {
      prevSnapshotRef.current = {
        roundNumber: game.roundNumber,
        moves,
        status: game.status,
      };
      return;
    }

    if (game.roundNumber !== prev.roundNumber) {
      playIfEnabled('caro_reset');
    } else if (game.status !== prev.status && game.status !== 'PLAYING') {
      playIfEnabled(game.winnerUserId === user?.id ? 'caro_win' : 'caro_lose');
    } else if (moves > prev.moves && game.status === 'PLAYING') {
      playIfEnabled('caro_place');
    }

    prevSnapshotRef.current = {
      roundNumber: game.roundNumber,
      moves,
      status: game.status,
    };
  }, [game, user?.id, playIfEnabled]);

  if (caroQuery.isLoading) {
    return <LoadingState label="Đang tải bàn cờ Caro..." />;
  }

  if (caroQuery.isError || !game) {
    return (
      <ErrorState
        message={toUserMessage(caroQuery.error)}
        onRetry={() => caroQuery.refetch()}
      />
    );
  }

  const boardSize = game.boardSize || 15;
  const myMark = getMyCaroMark(game, user?.id) ?? 'X';
  const partnerMark = myMark === 'X' ? 'O' : 'X';
  const partnerLabel = partnerName ?? 'Người yêu';

  const myTurn = isMyCaroTurn(game, user?.id);
  const isFinished = game.status !== 'PLAYING';
  const iWon = isFinished && game.winnerUserId === user?.id;
  const partnerWon =
    isFinished &&
    game.winnerUserId !== null &&
    game.winnerUserId !== user?.id;

  const myScore = user?.id ? (game.scores[user.id] ?? 0) : 0;
  const partnerId =
    user?.id === game.playerXUserId ? game.playerOUserId : game.playerXUserId;
  const partnerScore = partnerId ? (game.scores[partnerId] ?? 0) : 0;
  const totalMoves = countCaroMoves(game.cells);

  const svgSize = Math.max(
    260,
    Math.min(
      400,
      Math.floor(Math.min(width, contentMaxWidth) - horizontalPadding * 2 - 20),
    ),
  );

  const canInteractBoard =
    myTurn && !isFinished && !makeMove.isPending && !resetGame.isPending;

  const commitCell = (target: { row: number; col: number }) => {
    setPendingCell(null);
    makeMove.mutate(target);
  };

  const handleSelectCell = (row: number, col: number) => {
    if (!canInteractBoard) {
      return;
    }
    const idx = row * boardSize + col;
    if (game.cells[idx]) {
      return;
    }
    if (!doubleTapMode) {
      commitCell({ row, col });
      return;
    }
    if (pendingCell && pendingCell.row === row && pendingCell.col === col) {
      commitCell({ row, col });
      return;
    }
    playIfEnabled('caro_aim');
    setPendingCell({ row, col });
  };

  const handleConfirmPending = () => {
    if (!pendingCell || !canInteractBoard) {
      return;
    }
    commitCell(pendingCell);
  };

  const myStatusLabel = isFinished
    ? iWon
      ? 'Thắng rồi 🎉'
      : 'Kết thúc'
    : myTurn
      ? 'Đến lượt bạn'
      : 'Đang đợi';

  const partnerStatusLabel = isFinished
    ? partnerWon
      ? 'Thắng rồi 🎉'
      : 'Kết thúc'
    : !myTurn
      ? 'Đến lượt'
      : 'Đang đợi';

  const hintText =
    game.status === 'DRAW'
      ? '🤝 Ván đấu hòa nhau! Bấm "Ván mới" để chơi tiếp'
      : isFinished
        ? iWon
          ? '🎉 Bạn đã thắng ván này! Bấm "Ván mới" để chơi tiếp'
          : `🎉 ${partnerLabel} thắng ván này! Bấm "Ván mới" để chơi tiếp`
        : !myTurn
          ? `Đang chờ ${partnerLabel} đặt quân...`
          : pendingCell
            ? `Đã ngắm giao điểm ${formatCaroCoordinate(pendingCell.row, pendingCell.col)} — chạm lại hoặc bấm "Đặt quân"`
            : doubleTapMode
              ? 'Chạm vào giao điểm để ngắm trước'
              : 'Chạm vào giao điểm để đánh ngay (1 chạm)';

  const actionError = makeMove.isError
    ? toUserMessage(makeMove.error)
    : resetGame.isError
      ? toUserMessage(resetGame.error)
      : null;

  return (
    <View>
      {/* Compact 3-Part Scoreboard & Player Pods */}
      <View className="mb-3.5 flex-row items-center gap-2">
        {/* Left Pod: Bạn */}
        <View
          className={`flex-1 flex-row items-center gap-2.5 rounded-2xl border bg-surface px-3 py-2.5 ${
            (myTurn && !isFinished) || iWon
              ? 'border-[#f472b6] border-[1.5px]'
              : 'border-borderStrong'
          }`}
        >
          <StoneOrbBadge mark={myMark} size={28} />
          <View className="flex-1 min-w-0">
            <Text className="text-xs font-bold text-foreground" numberOfLines={1}>
              Bạn
            </Text>
            <Text
              className={`text-[11px] font-medium ${
                myTurn && !isFinished ? 'text-foreground' : 'text-muted'
              }`}
              numberOfLines={1}
            >
              {myStatusLabel}
            </Text>
          </View>
        </View>

        {/* Center Score */}
        <View className="items-center px-1">
          <View className="flex-row items-baseline gap-1">
            <Text className="text-2xl font-extrabold text-foreground">
              {myScore}
            </Text>
            <Text className="text-lg font-bold text-muted">:</Text>
            <Text className="text-2xl font-extrabold text-foreground">
              {partnerScore}
            </Text>
          </View>
          <Text className="mt-0.5 text-[11px] font-medium text-muted">
            Hòa {game.draws} · Nước {totalMoves}
          </Text>
        </View>

        {/* Right Pod: Partner */}
        <View
          className={`flex-1 flex-row items-center justify-end gap-2.5 rounded-2xl border bg-surface px-3 py-2.5 ${
            (!myTurn && !isFinished) || partnerWon
              ? 'border-[#5eead4] border-[1.5px]'
              : 'border-borderStrong'
          }`}
        >
          <View className="flex-1 min-w-0 items-end">
            <Text className="text-xs font-bold text-foreground" numberOfLines={1}>
              {partnerLabel}
            </Text>
            <Text
              className={`text-[11px] font-medium ${
                !myTurn && !isFinished ? 'text-foreground' : 'text-muted'
              }`}
              numberOfLines={1}
            >
              {partnerStatusLabel}
            </Text>
          </View>
          <StoneOrbBadge mark={partnerMark} size={28} />
        </View>
      </View>

      {/* Full-Width 15x15 Intersection Board */}
      <CaroBoardCanvas
        boardSize={boardSize}
        cells={game.cells}
        winningCells={game.winningCells ?? []}
        lastMoveRow={game.lastMoveRow}
        lastMoveCol={game.lastMoveCol}
        pendingCell={pendingCell}
        myMark={myMark}
        svgSize={svgSize}
        theme={boardTheme}
        interactive={canInteractBoard}
        onSelectCell={handleSelectCell}
      />

      {/* Hint / Result Text */}
      <Text
        className={`my-3 text-center text-xs ${
          isFinished
            ? 'font-bold text-[#e12d68]'
            : pendingCell
              ? 'font-semibold text-primary-softText'
              : 'font-medium text-muted'
        }`}
      >
        {hintText}
      </Text>

      {actionError ? (
        <Text className="mb-2 text-center text-xs font-semibold text-danger">
          {actionError}
        </Text>
      ) : null}

      {/* Bottom 2-Button Action Bar */}
      <View className="flex-row items-center gap-2.5">
        <Pressable
          disabled={resetGame.isPending}
          onPress={() => resetGame.mutate()}
          className="h-11 items-center justify-center rounded-2xl border border-foreground/30 bg-surface px-5 active:bg-primary-tint"
        >
          <Text className="text-xs font-bold text-foreground">
            {resetGame.isPending ? 'Đang tạo...' : 'Ván mới'}
          </Text>
        </Pressable>

        <Pressable
          disabled={!pendingCell || !canInteractBoard}
          onPress={handleConfirmPending}
          className={`h-11 flex-1 items-center justify-center rounded-2xl px-4 ${
            pendingCell && canInteractBoard
              ? 'bg-[#e12d68] active:bg-[#be185d]'
              : 'bg-[#f3a6be]'
          }`}
        >
          <Text className="text-xs font-bold text-white">
            {makeMove.isPending
              ? 'Đang đánh...'
              : pendingCell
                ? `Đặt quân (${formatCaroCoordinate(pendingCell.row, pendingCell.col)})`
                : 'Đặt quân'}
          </Text>
        </Pressable>
      </View>

      {/* Toggle Card: Chạm 2 lần để đặt */}
      <Pressable
        onPress={() => {
          setPendingCell(null);
          setDoubleTapMode((prev) => !prev);
        }}
        className="mt-3 flex-row items-center justify-between gap-3 rounded-2xl border border-borderStrong bg-surface px-4 py-3"
      >
        <View className="flex-1 min-w-0">
          <Text className="text-xs font-bold text-foreground">
            Chạm 2 lần để đặt
          </Text>
          <Text className="mt-0.5 text-[11px] text-muted">
            Chạm để ngắm, chạm lại để đánh. Không lo bấm nhầm.
          </Text>
        </View>

        <View
          className={`h-7 w-12 rounded-full p-0.5 justify-center ${
            doubleTapMode ? 'bg-[#e12d68]' : 'bg-[#e9d5df]'
          }`}
        >
          <View
            className={`h-6 w-6 rounded-full bg-white ${
              doubleTapMode ? 'self-end' : 'self-start'
            }`}
          />
        </View>
      </Pressable>
    </View>
  );
}
