package com.coupleconnect.entity;

import com.coupleconnect.common.BaseAuditableEntity;
import com.coupleconnect.common.OsPermissionStatus;
import java.time.Instant;
import java.util.UUID;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.index.CompoundIndex;
import org.springframework.data.mongodb.core.index.Indexed;
import org.springframework.data.mongodb.core.mapping.Document;

@Document(collection = "device_permissions")
@CompoundIndex(name = "idx_perm_user_updated", def = "{'userId': 1, 'updatedAt': -1}")
public class DevicePermissionEntity extends BaseAuditableEntity {

    @Id
    private UUID id = UUID.randomUUID();

    private UUID userId;

    @Indexed(unique = true)
    private UUID deviceId;

    private boolean locationSharingEnabled;

    private boolean screenTimeSharingEnabled;

    private boolean hideAppNamesInNighttime;

    private boolean geofenceAlertsEnabled = true;

    private OsPermissionStatus osLocationForeground = OsPermissionStatus.UNKNOWN;

    private OsPermissionStatus osLocationBackground = OsPermissionStatus.UNKNOWN;

    private OsPermissionStatus osUsageAccess = OsPermissionStatus.UNKNOWN;

    private OsPermissionStatus osNotifications = OsPermissionStatus.UNKNOWN;

    private boolean batteryOptimizationExempt;

    private Instant lastConsentChangedAt;

    public UUID getId() {
        return id;
    }

    public UUID getUserId() {
        return userId;
    }

    public void setUserId(UUID userId) {
        this.userId = userId;
    }

    public UUID getDeviceId() {
        return deviceId;
    }

    public void setDeviceId(UUID deviceId) {
        this.deviceId = deviceId;
    }

    public boolean isLocationSharingEnabled() {
        return locationSharingEnabled;
    }

    public void setLocationSharingEnabled(boolean locationSharingEnabled) {
        this.locationSharingEnabled = locationSharingEnabled;
    }

    public boolean isScreenTimeSharingEnabled() {
        return screenTimeSharingEnabled;
    }

    public void setScreenTimeSharingEnabled(boolean screenTimeSharingEnabled) {
        this.screenTimeSharingEnabled = screenTimeSharingEnabled;
    }

    public boolean isHideAppNamesInNighttime() {
        return hideAppNamesInNighttime;
    }

    public void setHideAppNamesInNighttime(boolean hideAppNamesInNighttime) {
        this.hideAppNamesInNighttime = hideAppNamesInNighttime;
    }

    public boolean isGeofenceAlertsEnabled() {
        return geofenceAlertsEnabled;
    }

    public void setGeofenceAlertsEnabled(boolean geofenceAlertsEnabled) {
        this.geofenceAlertsEnabled = geofenceAlertsEnabled;
    }

    public OsPermissionStatus getOsLocationForeground() {
        return osLocationForeground;
    }

    public void setOsLocationForeground(OsPermissionStatus osLocationForeground) {
        this.osLocationForeground = osLocationForeground;
    }

    public OsPermissionStatus getOsLocationBackground() {
        return osLocationBackground;
    }

    public void setOsLocationBackground(OsPermissionStatus osLocationBackground) {
        this.osLocationBackground = osLocationBackground;
    }

    public OsPermissionStatus getOsUsageAccess() {
        return osUsageAccess;
    }

    public void setOsUsageAccess(OsPermissionStatus osUsageAccess) {
        this.osUsageAccess = osUsageAccess;
    }

    public OsPermissionStatus getOsNotifications() {
        return osNotifications;
    }

    public void setOsNotifications(OsPermissionStatus osNotifications) {
        this.osNotifications = osNotifications;
    }

    public boolean isBatteryOptimizationExempt() {
        return batteryOptimizationExempt;
    }

    public void setBatteryOptimizationExempt(boolean batteryOptimizationExempt) {
        this.batteryOptimizationExempt = batteryOptimizationExempt;
    }

    public Instant getLastConsentChangedAt() {
        return lastConsentChangedAt;
    }

    public void setLastConsentChangedAt(Instant lastConsentChangedAt) {
        this.lastConsentChangedAt = lastConsentChangedAt;
    }
}
