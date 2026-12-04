package com.coupleconnect.dto.response;

import com.coupleconnect.common.LocationSource;
import java.time.Instant;

public record LocationPointResponse(
        double latitude,
        double longitude,
        double accuracyMeters,
        Double speedMps,
        LocationSource source,
        Instant recordedAt
) {
}
