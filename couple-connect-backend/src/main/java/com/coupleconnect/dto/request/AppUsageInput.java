package com.coupleconnect.dto.request;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.time.Instant;

public record AppUsageInput(
        @NotBlank @Size(max = 255) String packageName,
        @NotBlank @Size(max = 120) String appLabel,
        @Size(max = 40) String appCategory,
        @Min(0) @Max(86_400_000L) long foregroundMs,
        @Min(0) @Max(86_400_000L) long nighttimeMs,
        Instant lastUsedAt
) {
}
