package com.coupleconnect.dto.response;

import com.coupleconnect.common.TelemetryStatus;

public record LatestLocationsResponse(
        TelemetryStatus selfStatus,
        LocationPointResponse selfLocation,
        TelemetryStatus partnerStatus,
        LocationPointResponse partnerLocation,
        Double distanceMeters,
        PartnerBatteryStatusResponse partnerBattery
) {
}
