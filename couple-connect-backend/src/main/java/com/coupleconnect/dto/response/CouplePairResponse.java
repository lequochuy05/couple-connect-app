package com.coupleconnect.dto.response;

import com.coupleconnect.common.CoupleStatus;
import java.time.Instant;
import java.util.UUID;

public record CouplePairResponse(
        UUID pairId,
        CoupleStatus status,
        Instant pairedAt,
        UserProfileResponse partner,
        SharingStatusSummary selfPermissions,
        SharingStatusSummary partnerPermissions
) {
}
