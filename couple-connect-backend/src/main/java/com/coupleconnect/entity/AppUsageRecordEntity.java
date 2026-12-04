package com.coupleconnect.entity;

import com.coupleconnect.common.BaseAuditableEntity;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.index.CompoundIndex;
import org.springframework.data.mongodb.core.index.CompoundIndexes;
import org.springframework.data.mongodb.core.mapping.Document;

@Document(collection = "app_usage_records")
@CompoundIndexes({
        @CompoundIndex(name = "uq_app_user_dev_date_pkg", def = "{'userId': 1, 'deviceId': 1, 'localDate': 1, 'packageName': 1}", unique = true),
        @CompoundIndex(name = "idx_app_user_date_fg", def = "{'userId': 1, 'localDate': 1, 'foregroundMs': -1}")
})
public class AppUsageRecordEntity extends BaseAuditableEntity {

    @Id
    private UUID id = UUID.randomUUID();

    private UUID userId;

    private UUID deviceId;

    private LocalDate localDate;

    private String packageName;

    private String appLabel;

    private String appCategory = "OTHER";

    private long foregroundMs;

    private long nighttimeMs;

    private Instant lastUsedAt;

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

    public String getPackageName() {
        return packageName;
    }

    public void setPackageName(String packageName) {
        this.packageName = packageName;
    }

    public String getAppLabel() {
        return appLabel;
    }

    public void setAppLabel(String appLabel) {
        this.appLabel = appLabel;
    }

    public String getAppCategory() {
        return appCategory;
    }

    public void setAppCategory(String appCategory) {
        this.appCategory = appCategory;
    }

    public long getForegroundMs() {
        return foregroundMs;
    }

    public void setForegroundMs(long foregroundMs) {
        this.foregroundMs = foregroundMs;
    }

    public long getNighttimeMs() {
        return nighttimeMs;
    }

    public void setNighttimeMs(long nighttimeMs) {
        this.nighttimeMs = nighttimeMs;
    }

    public Instant getLastUsedAt() {
        return lastUsedAt;
    }

    public void setLastUsedAt(Instant lastUsedAt) {
        this.lastUsedAt = lastUsedAt;
    }
}
