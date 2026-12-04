package com.coupleconnect.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record UpdateProfileRequest(
        @NotBlank @Size(min = 2, max = 80) String displayName,
        @Size(max = 120) String avatarKey,
        @NotBlank @Size(max = 64) String timezone
) {
}
