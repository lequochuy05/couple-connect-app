package com.coupleconnect.dto.response;

import com.coupleconnect.common.CoupleStatus;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

public record CouplePairResponse(
        UUID pairId,
        CoupleStatus status,
        Instant pairedAt,
        LocalDate relationshipStartedAt,
        UserProfileResponse partner,
        SharingStatusSummary selfPermissions,
        SharingStatusSummary partnerPermissions
) {
}
