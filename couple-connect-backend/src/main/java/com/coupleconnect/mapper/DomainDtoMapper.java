package com.coupleconnect.mapper;

import com.coupleconnect.common.OsPermissionStatus;
import com.coupleconnect.common.TelemetryStatus;
import com.coupleconnect.dto.request.NotificationPreferencesDto;
import com.coupleconnect.dto.request.SleepScheduleDto;
import com.coupleconnect.dto.response.AppUsageResponse;
import com.coupleconnect.dto.response.DeviceResponse;
import com.coupleconnect.dto.response.FactualNighttimeSummaryResponse;
import com.coupleconnect.dto.response.GeofenceResponse;
import com.coupleconnect.dto.response.InvitationResponse;
import com.coupleconnect.dto.response.LocationPointResponse;
import com.coupleconnect.dto.response.NotificationResponse;
import com.coupleconnect.dto.response.PrivacySettingsResponse;
import com.coupleconnect.dto.response.SharingStatusSummary;
import com.coupleconnect.dto.response.UserProfileResponse;
import com.coupleconnect.entity.ActivitySummaryEntity;
import com.coupleconnect.entity.AppUsageRecordEntity;
import com.coupleconnect.entity.CoupleInvitationEntity;
import com.coupleconnect.entity.DeviceEntity;
import com.coupleconnect.entity.DevicePermissionEntity;
import com.coupleconnect.entity.GeofenceEntity;
import com.coupleconnect.entity.LocationRecordEntity;
import com.coupleconnect.entity.NotificationEntity;
import com.coupleconnect.entity.SleepScheduleEntity;
import com.coupleconnect.entity.UserEntity;
import java.time.format.DateTimeFormatter;
import java.util.Map;
import org.springframework.stereotype.Component;

@Component
public class DomainDtoMapper {

    private static final DateTimeFormatter HH_MM = DateTimeFormatter.ofPattern("HH:mm");

    public UserProfileResponse toUserProfile(UserEntity user) {
        return new UserProfileResponse(
                user.getId(),
                user.getEmail(),
                user.getDisplayName(),
                user.getAvatarKey(),
                user.getTimezone()
        );
    }

    public DeviceResponse toDeviceResponse(DeviceEntity device) {
        return new DeviceResponse(
                device.getId(),
                device.getInstallationId(),
                device.getLastSyncAt()
        );
    }

    public InvitationResponse toInvitationResponse(CoupleInvitationEntity inv, String inviterDisplayName) {
        return new InvitationResponse(
                inv.getId(),
                inv.getInviteCode(),
                inviterDisplayName,
                inv.getTargetEmail(),
                inv.getStatus(),
                inv.getExpiresAt()
        );
    }

    public SharingStatusSummary toSharingStatusSummary(DevicePermissionEntity perm) {
        if (perm == null) {
            return new SharingStatusSummary(false, false, OsPermissionStatus.UNKNOWN, OsPermissionStatus.UNKNOWN);
        }
        return new SharingStatusSummary(
                perm.isLocationSharingEnabled(),
                perm.isScreenTimeSharingEnabled(),
                perm.getOsLocationBackground() == OsPermissionStatus.GRANTED
                        ? OsPermissionStatus.GRANTED
                        : perm.getOsLocationForeground(),
                perm.getOsUsageAccess()
        );
    }

    public PrivacySettingsResponse toPrivacySettingsResponse(DevicePermissionEntity perm) {
        return new PrivacySettingsResponse(
                perm.getDeviceId(),
                perm.isLocationSharingEnabled(),
                perm.isScreenTimeSharingEnabled(),
                perm.isHideAppNamesInNighttime(),
                perm.isGeofenceAlertsEnabled(),
                perm.getOsLocationForeground(),
                perm.getOsLocationBackground(),
                perm.getOsUsageAccess(),
                perm.getOsNotifications(),
                perm.isBatteryOptimizationExempt(),
                perm.getLastConsentChangedAt()
        );
    }

    public LocationPointResponse toLocationPoint(LocationRecordEntity record) {
        return new LocationPointResponse(
                record.getLatitude(),
                record.getLongitude(),
                record.getAccuracyMeters(),
                record.getSpeedMps(),
                record.getSource(),
                record.getRecordedAt()
        );
    }

    public GeofenceResponse toGeofenceResponse(GeofenceEntity geofence) {
        return new GeofenceResponse(
                geofence.getId(),
                geofence.getLabel(),
                geofence.getLatitude(),
                geofence.getLongitude(),
                geofence.getRadiusMeters(),
                geofence.isNotifyOnEnter(),
                geofence.isNotifyOnExit(),
                geofence.isActive()
        );
    }

    public AppUsageResponse toAppUsageResponse(AppUsageRecordEntity record) {
        return new AppUsageResponse(
                record.getPackageName(),
                record.getAppLabel(),
                record.getAppCategory(),
                record.getForegroundMs(),
                record.getNighttimeMs(),
                record.getLastUsedAt()
        );
    }

    public SleepScheduleDto toSleepScheduleDto(SleepScheduleEntity schedule) {
        return new SleepScheduleDto(
                schedule.getExpectedBedtime().format(HH_MM),
                schedule.getExpectedWakeTime().format(HH_MM),
                schedule.getTimezone(),
                schedule.isBedtimeReminderEnabled(),
                schedule.getReminderMinutesBefore()
        );
    }

    public FactualNighttimeSummaryResponse toNighttimeSummary(
            ActivitySummaryEntity summary,
            boolean hideAppNames
    ) {
        return new FactualNighttimeSummaryResponse(
                summary.getLocalDate(),
                summary.getTimezone(),
                summary.getExpectedBedtime() != null ? summary.getExpectedBedtime().format(HH_MM) : null,
                summary.getExpectedWakeTime() != null ? summary.getExpectedWakeTime().format(HH_MM) : null,
                summary.getPostBedtimeUsageMs(),
                summary.getLastRecordedActivityAt(),
                hideAppNames ? null : summary.getLastRecordedAppLabel(),
                summary.getTelemetryStatus()
        );
    }

    public FactualNighttimeSummaryResponse disabledNighttimeSummary(
            java.time.LocalDate date,
            String timezone,
            TelemetryStatus status
    ) {
        return new FactualNighttimeSummaryResponse(
                date,
                timezone,
                null,
                null,
                null,
                null,
                null,
                status
        );
    }

    public NotificationResponse toNotificationResponse(NotificationEntity notification) {
        return new NotificationResponse(
                notification.getId(),
                notification.getType(),
                notification.getTitle(),
                notification.getBody(),
                notification.isRead(),
                notification.getCreatedAt()
        );
    }

    public NotificationPreferencesDto toNotificationPreferences(Map<String, Boolean> prefs) {
        return new NotificationPreferencesDto(
                prefs.getOrDefault("coupleEvents", true),
                prefs.getOrDefault("locationUpdates", true),
                prefs.getOrDefault("geofenceAlerts", true),
                prefs.getOrDefault("permissionChanges", true),
                prefs.getOrDefault("dailyReports", true),
                prefs.getOrDefault("bedtimeReminders", true),
                prefs.getOrDefault("syncErrors", true)
        );
    }
}
