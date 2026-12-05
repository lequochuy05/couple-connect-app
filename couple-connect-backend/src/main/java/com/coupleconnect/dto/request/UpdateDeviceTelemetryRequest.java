package com.coupleconnect.dto.request;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record UpdateDeviceTelemetryRequest(
        @NotBlank @Size(max = 128) String installationId,
        @Min(0) @Max(100) Integer batteryPercent,
        Boolean batteryCharging
) {
}
