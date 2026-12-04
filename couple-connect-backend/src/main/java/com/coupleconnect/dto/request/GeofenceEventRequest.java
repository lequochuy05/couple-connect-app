package com.coupleconnect.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import java.time.Instant;

public record GeofenceEventRequest(
        @NotBlank @Pattern(regexp = "ENTER|EXIT") String transition,
        @NotNull Instant occurredAt
) {
}
