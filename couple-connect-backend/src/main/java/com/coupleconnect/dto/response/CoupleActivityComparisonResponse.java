package com.coupleconnect.dto.response;

public record CoupleActivityComparisonResponse(
        FactualNighttimeSummaryResponse self,
        FactualNighttimeSummaryResponse partner
) {
}
