package com.coupleconnect.dto.response;

import com.coupleconnect.common.InvitationStatus;
import java.time.Instant;
import java.util.UUID;

public record InvitationResponse(
        UUID id,
        String inviteCode,
        String inviterDisplayName,
        String targetEmail,
        InvitationStatus status,
        Instant expiresAt
) {
}
