package com.coupleconnect.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record UpdateFcmTokenRequest(
        @NotBlank @Size(max = 128) String installationId,
        @Size(max = 512) String fcmToken
) {
}
