package com.coupleconnect.dto.request;

public record NotificationPreferencesDto(
        boolean coupleEvents,
        boolean locationUpdates,
        boolean geofenceAlerts,
        boolean permissionChanges,
        boolean dailyReports,
        boolean bedtimeReminders,
        boolean syncErrors
) {
}
