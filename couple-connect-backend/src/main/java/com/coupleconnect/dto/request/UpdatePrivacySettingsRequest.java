package com.coupleconnect.dto.request;

import com.coupleconnect.common.OsPermissionStatus;
import jakarta.validation.constraints.NotNull;
import java.util.UUID;

public record UpdatePrivacySettingsRequest(
        @NotNull UUID deviceId,
        Boolean locationSharingEnabled,
        Boolean screenTimeSharingEnabled,
        Boolean hideAppNamesInNighttime,
        Boolean geofenceAlertsEnabled,
        OsPermissionStatus osLocationForeground,
        OsPermissionStatus osLocationBackground,
        OsPermissionStatus osUsageAccess,
        OsPermissionStatus osNotifications,
        Boolean batteryOptimizationExempt
) {
}
