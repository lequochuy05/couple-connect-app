package com.coupleconnect.dto.request;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.Size;

public record CreateInvitationRequest(
        @Email @Size(max = 255) String targetEmail
) {
}
