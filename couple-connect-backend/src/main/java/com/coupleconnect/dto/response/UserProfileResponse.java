package com.coupleconnect.dto.response;

import java.util.UUID;

public record UserProfileResponse(
        UUID id,
        String email,
        String displayName,
        String avatarKey,
        String timezone
) {
}
