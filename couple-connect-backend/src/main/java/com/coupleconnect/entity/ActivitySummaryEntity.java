package com.coupleconnect.entity;

import com.coupleconnect.common.BaseAuditableEntity;
import com.coupleconnect.common.TelemetryStatus;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.UUID;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.index.CompoundIndex;
import org.springframework.data.mongodb.core.mapping.Document;

@Document(collection = "activity_summaries")
@CompoundIndex(name = "uq_act_user_date", def = "{'userId': 1, 'localDate': 1}", unique = true)
public class ActivitySummaryEntity extends BaseAuditableEntity {

    @Id
    private UUID id = UUID.randomUUID();

    private UUID userId;

    private LocalDate localDate;

    private String timezone;

    private LocalTime expectedBedtime;

    private LocalTime expectedWakeTime;

    private long totalScreenTimeMs;

    private long postBedtimeUsageMs;

    private Instant lastRecordedActivityAt;

    private String lastRecordedAppLabel;

    private TelemetryStatus telemetryStatus;

    private Instant computedAt;

    public UUID getId() {
        return id;
    }

    public UUID getUserId() {
        return userId;
    }

    public void setUserId(UUID userId) {
        this.userId = userId;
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

    public LocalTime getExpectedBedtime() {
        return expectedBedtime;
    }

    public void setExpectedBedtime(LocalTime expectedBedtime) {
        this.expectedBedtime = expectedBedtime;
    }

    public LocalTime getExpectedWakeTime() {
        return expectedWakeTime;
    }

    public void setExpectedWakeTime(LocalTime expectedWakeTime) {
        this.expectedWakeTime = expectedWakeTime;
    }

    public long getTotalScreenTimeMs() {
        return totalScreenTimeMs;
    }

    public void setTotalScreenTimeMs(long totalScreenTimeMs) {
        this.totalScreenTimeMs = totalScreenTimeMs;
    }

    public long getPostBedtimeUsageMs() {
        return postBedtimeUsageMs;
    }

    public void setPostBedtimeUsageMs(long postBedtimeUsageMs) {
        this.postBedtimeUsageMs = postBedtimeUsageMs;
    }

    public Instant getLastRecordedActivityAt() {
        return lastRecordedActivityAt;
    }

    public void setLastRecordedActivityAt(Instant lastRecordedActivityAt) {
        this.lastRecordedActivityAt = lastRecordedActivityAt;
    }

    public String getLastRecordedAppLabel() {
        return lastRecordedAppLabel;
    }

    public void setLastRecordedAppLabel(String lastRecordedAppLabel) {
        this.lastRecordedAppLabel = lastRecordedAppLabel;
    }

    public TelemetryStatus getTelemetryStatus() {
        return telemetryStatus;
    }

    public void setTelemetryStatus(TelemetryStatus telemetryStatus) {
        this.telemetryStatus = telemetryStatus;
    }

    public Instant getComputedAt() {
        return computedAt;
    }

    public void setComputedAt(Instant computedAt) {
        this.computedAt = computedAt;
    }
}
