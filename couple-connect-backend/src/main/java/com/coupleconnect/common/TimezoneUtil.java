package com.coupleconnect.common;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.ZoneOffset;

public final class TimezoneUtil {

    private TimezoneUtil() {
    }

    public static ZoneId safeZone(String timezoneId) {
        if (timezoneId == null || timezoneId.isBlank()) {
            return ZoneOffset.UTC;
        }
        try {
            return ZoneId.of(timezoneId.trim());
        } catch (Exception ex) {
            return ZoneOffset.UTC;
        }
    }

    public static Instant startOfLocalDateUtc(LocalDate localDate, String timezoneId) {
        return localDate.atStartOfDay(safeZone(timezoneId)).toInstant();
    }

    public static Instant endOfLocalDateUtc(LocalDate localDate, String timezoneId) {
        return localDate.plusDays(1).atStartOfDay(safeZone(timezoneId)).toInstant();
    }
}
