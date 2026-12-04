package com.coupleconnect.dto.response;

import java.util.List;

public record NighttimeReportResponse(
        List<FactualNighttimeSummaryResponse> selfDays,
        List<FactualNighttimeSummaryResponse> partnerDays
) {
}
