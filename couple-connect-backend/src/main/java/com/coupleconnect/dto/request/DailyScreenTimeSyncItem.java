package com.coupleconnect.dto.request;

import com.coupleconnect.common.TelemetryStatus;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

public record DailyScreenTimeSyncItem(
        @NotNull UUID deviceId,
        @NotNull LocalDate localDate,
        @NotBlank @Size(max = 64) String timezone,
        @Min(0) @Max(86_400_000L) long totalForegroundMs,
        @Min(0) int appLaunchCount,
        @NotNull TelemetryStatus telemetryStatus,
        @NotNull Instant collectedAt,
        Instant lastRecordedActivityAt,
        @Size(max = 120) String lastRecordedAppLabel,
        @NotNull List<@Valid AppUsageInput> apps,
        @Min(0) @Max(86_400_000L) Long postBedtimeUsageMs
) {
    public DailyScreenTimeSyncItem(
            UUID deviceId,
            LocalDate localDate,
            String timezone,
            long totalForegroundMs,
            int appLaunchCount,
            TelemetryStatus telemetryStatus,
            Instant collectedAt,
            Instant lastRecordedActivityAt,
            String lastRecordedAppLabel,
            List<AppUsageInput> apps
    ) {
        this(
                deviceId,
                localDate,
                timezone,
                totalForegroundMs,
                appLaunchCount,
                telemetryStatus,
                collectedAt,
                lastRecordedActivityAt,
                lastRecordedAppLabel,
                apps,
                null
        );
    }
}
