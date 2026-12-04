package com.coupleconnect.dto.response;

import java.util.List;

public record PeriodScreenTimeResponse(
        String range,
        List<UserScreenTimeSummaryResponse> selfDailySeries,
        List<UserScreenTimeSummaryResponse> partnerDailySeries
) {
}
