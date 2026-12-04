package com.coupleconnect.dto.response;

import com.coupleconnect.common.TelemetryStatus;
import java.time.Instant;
import java.time.LocalDate;

public record FactualNighttimeSummaryResponse(
        LocalDate localDate,
        String timezone,
        String expectedBedtime,
        String expectedWakeTime,
        Long postBedtimeUsageMs,
        Instant lastRecordedActivityAt,
        String lastRecordedAppLabel,
        TelemetryStatus telemetryStatus
) {
}
