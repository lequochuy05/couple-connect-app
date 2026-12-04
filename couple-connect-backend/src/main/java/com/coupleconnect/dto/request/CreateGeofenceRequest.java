package com.coupleconnect.dto.request;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record CreateGeofenceRequest(
        @NotBlank @Size(min = 1, max = 60) String label,
        @DecimalMin("-90.0") @DecimalMax("90.0") double latitude,
        @DecimalMin("-180.0") @DecimalMax("180.0") double longitude,
        @DecimalMin("50.0") @DecimalMax("10000.0") double radiusMeters,
        Boolean notifyOnEnter,
        Boolean notifyOnExit
) {
}
