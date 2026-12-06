package com.coupleconnect.entity;

import com.coupleconnect.common.BaseAuditableEntity;
import java.time.Instant;
import java.util.UUID;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.index.CompoundIndex;
import org.springframework.data.mongodb.core.index.Indexed;
import org.springframework.data.mongodb.core.mapping.Document;

@Document(collection = "devices")
@CompoundIndex(name = "idx_device_user_active_sync", def = "{'userId': 1, 'active': 1, 'lastSyncAt': -1}")
public class DeviceEntity extends BaseAuditableEntity {

    @Id
    private UUID id = UUID.randomUUID();

    private UUID userId;

    @Indexed(unique = true)
    private String installationId;

    private String deviceName;

    private String manufacturer;

    private String model;

    private int androidSdk;

    private String appVersion;

    private String fcmToken;

    private Integer batteryPercent;

    private Boolean batteryCharging;

    private Instant batteryUpdatedAt;

    private boolean active = true;

    private Instant lastSyncAt;

    public UUID getId() {
        return id;
    }

    public UUID getUserId() {
        return userId;
    }

    public void setUserId(UUID userId) {
        this.userId = userId;
    }

    public String getInstallationId() {
        return installationId;
    }

    public void setInstallationId(String installationId) {
        this.installationId = installationId;
    }

    public String getDeviceName() {
        return deviceName;
    }

    public void setDeviceName(String deviceName) {
        this.deviceName = deviceName;
    }

    public String getManufacturer() {
        return manufacturer;
    }

    public void setManufacturer(String manufacturer) {
        this.manufacturer = manufacturer;
    }

    public String getModel() {
        return model;
    }

    public void setModel(String model) {
        this.model = model;
    }

    public int getAndroidSdk() {
        return androidSdk;
    }

    public void setAndroidSdk(int androidSdk) {
        this.androidSdk = androidSdk;
    }

    public String getAppVersion() {
        return appVersion;
    }

    public void setAppVersion(String appVersion) {
        this.appVersion = appVersion;
    }

    public String getFcmToken() {
        return fcmToken;
    }

    public void setFcmToken(String fcmToken) {
        this.fcmToken = fcmToken;
    }

    public boolean isActive() {
        return active;
    }

    public void setActive(boolean active) {
        this.active = active;
    }

    public Instant getLastSyncAt() {
        return lastSyncAt;
    }

    public void setLastSyncAt(Instant lastSyncAt) {
        this.lastSyncAt = lastSyncAt;
    }

    public Integer getBatteryPercent() {
        return batteryPercent;
    }

    public void setBatteryPercent(Integer batteryPercent) {
        this.batteryPercent = batteryPercent;
    }

    public Boolean getBatteryCharging() {
        return batteryCharging;
    }

    public void setBatteryCharging(Boolean batteryCharging) {
        this.batteryCharging = batteryCharging;
    }

    public Instant getBatteryUpdatedAt() {
        return batteryUpdatedAt;
    }

    public void setBatteryUpdatedAt(Instant batteryUpdatedAt) {
        this.batteryUpdatedAt = batteryUpdatedAt;
    }
}
