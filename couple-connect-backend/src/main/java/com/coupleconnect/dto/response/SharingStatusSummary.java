package com.coupleconnect.dto.response;

import com.coupleconnect.common.OsPermissionStatus;

public record SharingStatusSummary(
        boolean locationSharingEnabled,
        boolean screenTimeSharingEnabled,
        OsPermissionStatus osLocationStatus,
        OsPermissionStatus osUsageAccessStatus
) {
}
