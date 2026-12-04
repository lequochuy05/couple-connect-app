package com.coupleconnect.dto.request;

import com.coupleconnect.common.LocationSource;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import java.time.Instant;
import java.util.UUID;

public record LocationSampleInput(
        @NotNull UUID clientRecordId,
        @NotNull UUID deviceId,
        @DecimalMin("-90.0") @DecimalMax("90.0") double latitude,
        @DecimalMin("-180.0") @DecimalMax("180.0") double longitude,
        @Min(0) double accuracyMeters,
        Double altitudeMeters,
        Double speedMps,
        @Min(0) @Max(100) Short batteryPercent,
        @NotNull LocationSource source,
        @NotNull Instant recordedAt
) {
}
