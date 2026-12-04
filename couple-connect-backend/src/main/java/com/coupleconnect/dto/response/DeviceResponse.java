package com.coupleconnect.dto.response;

import java.time.Instant;
import java.util.UUID;

public record DeviceResponse(
        UUID id,
        String installationId,
        Instant lastSyncAt
) {
}
