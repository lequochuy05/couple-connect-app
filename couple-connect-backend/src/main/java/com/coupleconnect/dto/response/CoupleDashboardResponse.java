package com.coupleconnect.dto.response;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

public record CoupleDashboardResponse(
        boolean paired,
        LocalDate relationshipStartedAt,
        LatestLocationsResponse locations,
        DailyScreenTimeResponse screenTimeToday,
        CoupleActivityComparisonResponse nighttimeLatest,
        Instant selfLastSyncAt,
        Instant partnerLastSyncAt,
        PartnerBatteryStatusResponse partnerBattery,
        List<NotificationResponse> recentActivities
) {
}
