package com.coupleconnect.dto.response;

import java.time.Instant;

public record AppUsageResponse(
        String packageName,
        String appLabel,
        String appCategory,
        long foregroundMs,
        long nighttimeMs,
        Instant lastUsedAt
) {
}
