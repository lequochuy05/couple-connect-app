package com.coupleconnect.dto.response;

import java.time.Instant;
import java.util.List;

public record CoupleDashboardResponse(
        boolean paired,
        LatestLocationsResponse locations,
        DailyScreenTimeResponse screenTimeToday,
        CoupleActivityComparisonResponse nighttimeLatest,
        Instant selfLastSyncAt,
        Instant partnerLastSyncAt,
        List<NotificationResponse> recentActivities
) {
}
