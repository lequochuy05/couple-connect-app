package com.coupleconnect.dto.response;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public record DecisionWheelResponse(
        UUID couplePairId,
        String title,
        List<String> options,
        String lastSpinId,
        Integer lastWinningIndex,
        String lastWinningOption,
        UUID lastSpunByUserId,
        Instant lastSpunAt
) {
}
