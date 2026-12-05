package com.coupleconnect.entity;

import com.coupleconnect.common.BaseAuditableEntity;
import com.coupleconnect.common.LocationSource;
import java.time.Instant;
import java.util.UUID;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.index.CompoundIndex;
import org.springframework.data.mongodb.core.index.CompoundIndexes;
import org.springframework.data.mongodb.core.mapping.Document;

@Document(collection = "location_records")
@CompoundIndexes({
        @CompoundIndex(name = "uq_loc_user_client", def = "{'userId': 1, 'clientRecordId': 1}", unique = true),
        @CompoundIndex(name = "idx_loc_user_recorded", def = "{'userId': 1, 'recordedAt': -1}")
})
public class LocationRecordEntity extends BaseAuditableEntity {

    @Id
    private UUID id = UUID.randomUUID();

    private UUID userId;

    private UUID deviceId;

    private UUID clientRecordId;

    private double latitude;

    private double longitude;

    private double accuracyMeters;

    private Double altitudeMeters;

    private Double speedMps;

    private Short batteryPercent;

    private Boolean batteryCharging;

    private LocationSource source;

    private Instant recordedAt;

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

    public UUID getClientRecordId() {
        return clientRecordId;
    }

    public void setClientRecordId(UUID clientRecordId) {
        this.clientRecordId = clientRecordId;
    }

    public double getLatitude() {
        return latitude;
    }

    public void setLatitude(double latitude) {
        this.latitude = latitude;
    }

    public double getLongitude() {
        return longitude;
    }

    public void setLongitude(double longitude) {
        this.longitude = longitude;
    }

    public double getAccuracyMeters() {
        return accuracyMeters;
    }

    public void setAccuracyMeters(double accuracyMeters) {
        this.accuracyMeters = accuracyMeters;
    }

    public Double getAltitudeMeters() {
        return altitudeMeters;
    }

    public void setAltitudeMeters(Double altitudeMeters) {
        this.altitudeMeters = altitudeMeters;
    }

    public Double getSpeedMps() {
        return speedMps;
    }

    public void setSpeedMps(Double speedMps) {
        this.speedMps = speedMps;
    }

    public Short getBatteryPercent() {
        return batteryPercent;
    }

    public void setBatteryPercent(Short batteryPercent) {
        this.batteryPercent = batteryPercent;
    }

    public Boolean getBatteryCharging() {
        return batteryCharging;
    }

    public void setBatteryCharging(Boolean batteryCharging) {
        this.batteryCharging = batteryCharging;
    }

    public LocationSource getSource() {
        return source;
    }

    public void setSource(LocationSource source) {
        this.source = source;
    }

    public Instant getRecordedAt() {
        return recordedAt;
    }

    public void setRecordedAt(Instant recordedAt) {
        this.recordedAt = recordedAt;
    }
}
