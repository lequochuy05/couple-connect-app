package com.coupleconnect.entity;

import com.coupleconnect.common.BaseAuditableEntity;
import java.time.LocalTime;
import java.util.UUID;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.index.Indexed;
import org.springframework.data.mongodb.core.mapping.Document;

@Document(collection = "sleep_schedules")
public class SleepScheduleEntity extends BaseAuditableEntity {

    @Id
    private UUID id = UUID.randomUUID();

    @Indexed(unique = true)
    private UUID userId;

    private LocalTime expectedBedtime;

    private LocalTime expectedWakeTime;

    private String timezone;

    private boolean bedtimeReminderEnabled = true;

    private int reminderMinutesBefore = 15;

    public UUID getId() {
        return id;
    }

    public UUID getUserId() {
        return userId;
    }

    public void setUserId(UUID userId) {
        this.userId = userId;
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

    public String getTimezone() {
        return timezone;
    }

    public void setTimezone(String timezone) {
        this.timezone = timezone;
    }

    public boolean isBedtimeReminderEnabled() {
        return bedtimeReminderEnabled;
    }

    public void setBedtimeReminderEnabled(boolean bedtimeReminderEnabled) {
        this.bedtimeReminderEnabled = bedtimeReminderEnabled;
    }

    public int getReminderMinutesBefore() {
        return reminderMinutesBefore;
    }

    public void setReminderMinutesBefore(int reminderMinutesBefore) {
        this.reminderMinutesBefore = reminderMinutesBefore;
    }
}
