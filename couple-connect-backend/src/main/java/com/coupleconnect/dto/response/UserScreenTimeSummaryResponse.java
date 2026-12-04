package com.coupleconnect.dto.response;

import com.coupleconnect.common.TelemetryStatus;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

public record UserScreenTimeSummaryResponse(
        TelemetryStatus telemetryStatus,
        LocalDate localDate,
        String timezone,
        Long totalForegroundMs,
        List<AppUsageResponse> topApps,
        Instant lastSyncAt
) {
}
