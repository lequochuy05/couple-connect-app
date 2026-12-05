package com.coupleconnect.dto.response;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

public record CaroGameResponse(
        UUID couplePairId,
        int boardSize,
        UUID playerXUserId,
        UUID playerOUserId,
        UUID currentTurnUserId,
        String status,
        UUID winnerUserId,
        List<String> cells,
        Integer lastMoveRow,
        Integer lastMoveCol,
        List<Integer> winningCells,
        int roundNumber,
        Map<String, Integer> scores,
        int draws,
        Instant lastMoveAt
) {
}
