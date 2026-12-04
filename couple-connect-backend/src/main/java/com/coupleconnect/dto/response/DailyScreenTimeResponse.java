package com.coupleconnect.dto.response;

public record DailyScreenTimeResponse(
        UserScreenTimeSummaryResponse self,
        UserScreenTimeSummaryResponse partner
) {
}
