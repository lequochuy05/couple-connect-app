package com.coupleconnect.dto.request;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record SleepScheduleDto(
        @NotBlank @Pattern(regexp = "^([01]\\d|2[0-3]):[0-5]\\d$") String expectedBedtime,
        @NotBlank @Pattern(regexp = "^([01]\\d|2[0-3]):[0-5]\\d$") String expectedWakeTime,
        @NotBlank @Size(max = 64) String timezone,
        Boolean bedtimeReminderEnabled,
        @Min(5) @Max(120) Integer reminderMinutesBefore
) {
}
