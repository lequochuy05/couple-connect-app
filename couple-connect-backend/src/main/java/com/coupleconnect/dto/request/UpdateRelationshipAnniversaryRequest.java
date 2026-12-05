package com.coupleconnect.dto.request;

import jakarta.validation.constraints.NotNull;
import java.time.LocalDate;

public record UpdateRelationshipAnniversaryRequest(
        @NotNull LocalDate relationshipStartedAt
) {
}
