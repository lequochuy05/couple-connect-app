package com.coupleconnect.dto.response;

import java.time.Instant;

public record AppVersionResponse(
        int latestVersionCode,
        String latestVersionName,
        String apkUrl,
        String releaseNotes,
        boolean mandatory,
        Instant publishedAt
) {
}
