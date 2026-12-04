package com.coupleconnect.dto.response;

import java.time.LocalDate;
import java.util.List;

public record LocationHistoryResponse(
        LocalDate date,
        String target,
        List<LocationPointResponse> points
) {
}
