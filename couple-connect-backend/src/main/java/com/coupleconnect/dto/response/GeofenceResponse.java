package com.coupleconnect.dto.response;

import java.util.UUID;

public record GeofenceResponse(
        UUID id,
        String label,
        double latitude,
        double longitude,
        double radiusMeters,
        boolean notifyOnEnter,
        boolean notifyOnExit,
        boolean active
) {
}
