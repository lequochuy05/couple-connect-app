package com.coupleconnect.dto.response;

import java.time.Instant;

public record PartnerBatteryStatusResponse(
        Integer batteryPercent,
        Boolean batteryCharging,
        Instant updatedAt
) {
}
