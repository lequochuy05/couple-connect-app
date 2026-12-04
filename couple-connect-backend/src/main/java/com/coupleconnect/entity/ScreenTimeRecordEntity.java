package com.coupleconnect.entity;

import com.coupleconnect.common.BaseAuditableEntity;
import com.coupleconnect.common.TelemetryStatus;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.index.CompoundIndex;
import org.springframework.data.mongodb.core.index.CompoundIndexes;
import org.springframework.data.mongodb.core.mapping.Document;

@Document(collection = "screen_time_records")
@CompoundIndexes({
        @CompoundIndex(name = "uq_st_user_dev_date", def = "{'userId': 1, 'deviceId': 1, 'localDate': 1}", unique = true),
        @CompoundIndex(name = "idx_st_user_date", def = "{'userId': 1, 'localDate': 1}")
})
public class ScreenTimeRecordEntity extends BaseAuditableEntity {

    @Id
    private UUID id = UUID.randomUUID();

    private UUID userId;

    private UUID deviceId;

    private LocalDate localDate;

    private String timezone;

    private long totalForegroundMs;

    private int appLaunchCount;

    private TelemetryStatus telemetryStatus;

    private Instant collectedAt;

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

    public LocalDate getLocalDate() {
        return localDate;
    }

    public void setLocalDate(LocalDate localDate) {
        this.localDate = localDate;
    }

    public String getTimezone() {
        return timezone;
    }

    public void setTimezone(String timezone) {
        this.timezone = timezone;
    }

    public long getTotalForegroundMs() {
        return totalForegroundMs;
    }

    public void setTotalForegroundMs(long totalForegroundMs) {
        this.totalForegroundMs = totalForegroundMs;
    }

    public int getAppLaunchCount() {
        return appLaunchCount;
    }

    public void setAppLaunchCount(int appLaunchCount) {
        this.appLaunchCount = appLaunchCount;
    }

    public TelemetryStatus getTelemetryStatus() {
        return telemetryStatus;
    }

    public void setTelemetryStatus(TelemetryStatus telemetryStatus) {
        this.telemetryStatus = telemetryStatus;
    }

    public Instant getCollectedAt() {
        return collectedAt;
    }

    public void setCollectedAt(Instant collectedAt) {
        this.collectedAt = collectedAt;
    }
}
