package com.coupleconnect.dto.response;

import java.time.Instant;

public record BatchSyncAckResponse(
        int acceptedCount,
        int deduplicatedCount,
        Instant serverSyncAt
) {
}
