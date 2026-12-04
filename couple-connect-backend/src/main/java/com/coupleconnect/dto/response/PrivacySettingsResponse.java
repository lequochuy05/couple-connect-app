package com.coupleconnect.dto.response;

import com.coupleconnect.common.OsPermissionStatus;
import java.time.Instant;
import java.util.UUID;

public record PrivacySettingsResponse(
        UUID deviceId,
        boolean locationSharingEnabled,
        boolean screenTimeSharingEnabled,
        boolean hideAppNamesInNighttime,
        boolean geofenceAlertsEnabled,
        OsPermissionStatus osLocationForeground,
        OsPermissionStatus osLocationBackground,
        OsPermissionStatus osUsageAccess,
        OsPermissionStatus osNotifications,
        boolean batteryOptimizationExempt,
        Instant lastConsentChangedAt
) {
}
