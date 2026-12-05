package com.coupleconnect.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.coupleconnect.common.CoupleStatus;
import com.coupleconnect.dto.request.CaroMoveRequest;
import com.coupleconnect.dto.request.UpdateWheelOptionsRequest;
import com.coupleconnect.dto.response.CaroGameResponse;
import com.coupleconnect.dto.response.DecisionWheelResponse;
import com.coupleconnect.entity.CaroGameEntity;
import com.coupleconnect.entity.CouplePairEntity;
import com.coupleconnect.entity.DecisionWheelEntity;
import com.coupleconnect.exception.BadRequestException;
import com.coupleconnect.repository.CaroGameRepository;
import com.coupleconnect.repository.DecisionWheelRepository;
import com.coupleconnect.websocket.RealtimeLocationSocketHandler;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class CoupleGameServiceTest {

    private final Clock fixedClock = Clock.fixed(Instant.parse("2026-12-05T05:00:00Z"), ZoneOffset.UTC);

    @Test
    void detectsHorizontalVerticalAndDiagonalFiveInARowAndIgnoresFour() {
        List<String> cells = new ArrayList<>(Collections.nCopies(225, ""));
        // 4 in a row -> not winning
        for (int c = 2; c <= 5; c++) {
            cells.set(7 * 15 + c, "X");
        }
        assertThat(CoupleGameService.findWinningLine(cells, 15, 7, 5, "X")).isEmpty();

        // 5th horizontal
        cells.set(7 * 15 + 6, "X");
        assertThat(CoupleGameService.findWinningLine(cells, 15, 7, 6, "X")).hasSize(5);

        // Diagonal down-right
        List<String> diagCells = new ArrayList<>(Collections.nCopies(225, ""));
        for (int i = 0; i < 5; i++) {
            diagCells.set((3 + i) * 15 + (4 + i), "O");
        }
        assertThat(CoupleGameService.findWinningLine(diagCells, 15, 5, 6, "O")).hasSize(5);

        // Anti-diagonal down-left
        List<String> antiCells = new ArrayList<>(Collections.nCopies(225, ""));
        for (int i = 0; i < 5; i++) {
            antiCells.set((2 + i) * 15 + (10 - i), "X");
        }
        assertThat(CoupleGameService.findWinningLine(antiCells, 15, 4, 8, "X")).hasSize(5);
    }

    @Test
    void enforcesTurnsDetectsWinAndSwapsSidesOnReset() {
        CaroGameRepository caroRepo = mock(CaroGameRepository.class);
        DecisionWheelRepository wheelRepo = mock(DecisionWheelRepository.class);
        CoupleAuthorizationService authService = mock(CoupleAuthorizationService.class);
        RealtimeLocationSocketHandler socketHandler = mock(RealtimeLocationSocketHandler.class);

        CoupleGameService service = new CoupleGameService(
                caroRepo, wheelRepo, authService, socketHandler, fixedClock
        );

        UUID userA = UUID.randomUUID();
        UUID userB = UUID.randomUUID();
        CouplePairEntity pair = new CouplePairEntity();
        pair.setUserAId(userA);
        pair.setUserBId(userB);
        pair.setStatus(CoupleStatus.ACTIVE);

        CaroGameEntity game = new CaroGameEntity();
        game.setCouplePairId(pair.getId());
        game.setBoardSize(15);
        game.setPlayerXUserId(userA);
        game.setPlayerOUserId(userB);
        game.setCurrentTurnUserId(userA);
        game.setStatus("PLAYING");
        game.setCells(new ArrayList<>(Collections.nCopies(225, "")));
        // Pre-fill 4 X's on row 4 cols 0..3 so next move at (4, 4) wins
        for (int c = 0; c < 4; c++) {
            game.getCells().set(4 * 15 + c, "X");
        }

        when(authService.requireActivePair(userA)).thenReturn(pair);
        when(authService.requireActivePair(userB)).thenReturn(pair);
        when(caroRepo.findByCouplePairId(pair.getId())).thenReturn(Optional.of(game));
        when(caroRepo.save(any())).thenAnswer(inv -> inv.getArgument(0));

        // UserB cannot play during UserA's turn
        assertThatThrownBy(() -> service.makeCaroMove(userB, new CaroMoveRequest(4, 4)))
                .isInstanceOf(BadRequestException.class);

        CaroGameResponse won = service.makeCaroMove(userA, new CaroMoveRequest(4, 4));
        assertThat(won.status()).isEqualTo("X_WON");
        assertThat(won.winnerUserId()).isEqualTo(userA);
        assertThat(won.winningCells()).hasSize(5);
        assertThat(won.scores().get(userA.toString())).isEqualTo(1);
        verify(socketHandler).pushCaroGameUpdate(eq(userB), eq(won));

        // Reset swaps X and O while preserving score
        CaroGameResponse nextRound = service.resetCaroGame(userB);
        assertThat(nextRound.roundNumber()).isEqualTo(2);
        assertThat(nextRound.playerXUserId()).isEqualTo(userB);
        assertThat(nextRound.playerOUserId()).isEqualTo(userA);
        assertThat(nextRound.currentTurnUserId()).isEqualTo(userB);
        assertThat(nextRound.status()).isEqualTo("PLAYING");
        assertThat(nextRound.scores().get(userA.toString())).isEqualTo(1);
    }

    @Test
    void updatesAndSpinsDecisionWheelWithRealtimePush() {
        CaroGameRepository caroRepo = mock(CaroGameRepository.class);
        DecisionWheelRepository wheelRepo = mock(DecisionWheelRepository.class);
        CoupleAuthorizationService authService = mock(CoupleAuthorizationService.class);
        RealtimeLocationSocketHandler socketHandler = mock(RealtimeLocationSocketHandler.class);

        CoupleGameService service = new CoupleGameService(
                caroRepo, wheelRepo, authService, socketHandler, fixedClock
        );

        UUID userA = UUID.randomUUID();
        UUID userB = UUID.randomUUID();
        CouplePairEntity pair = new CouplePairEntity();
        pair.setUserAId(userA);
        pair.setUserBId(userB);
        pair.setStatus(CoupleStatus.ACTIVE);

        DecisionWheelEntity wheel = new DecisionWheelEntity();
        wheel.setCouplePairId(pair.getId());
        wheel.setOptions(new ArrayList<>(List.of("Trà sữa", "Bún bò")));

        when(authService.requireActivePair(userA)).thenReturn(pair);
        when(wheelRepo.findByCouplePairId(pair.getId())).thenReturn(Optional.of(wheel));
        when(wheelRepo.save(any())).thenAnswer(inv -> inv.getArgument(0));

        DecisionWheelResponse updated = service.updateWheelOptions(
                userA,
                new UpdateWheelOptionsRequest("Tối nay ăn gì", List.of("Lẩu", "Nướng", "Phở"))
        );
        assertThat(updated.options()).containsExactly("Lẩu", "Nướng", "Phở");
        verify(socketHandler).pushDecisionWheelUpdate(eq(userB), eq(updated));

        DecisionWheelResponse spun = service.spinWheel(userA);
        assertThat(spun.lastSpinId()).isNotBlank();
        assertThat(spun.lastWinningIndex()).isBetween(0, 2);
        assertThat(spun.lastWinningOption()).isIn("Lẩu", "Nướng", "Phở");
        assertThat(spun.lastSpunByUserId()).isEqualTo(userA);
        verify(socketHandler).pushDecisionWheelUpdate(eq(userB), eq(spun));
    }
}
