package expo.modules.screentime

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import java.time.ZoneId
import java.time.ZonedDateTime

class UsageEventsAggregatorTest {

  private val zone = ZoneId.of("Asia/Ho_Chi_Minh")

  private fun ms(year: Int, month: Int, day: Int, hour: Int, minute: Int): Long {
    return ZonedDateTime.of(year, month, day, hour, minute, 0, 0, zone).toInstant().toEpochMilli()
  }

  @Test
  fun splitsCrossMidnightAndCalculatesPostBedtimeUsageAccurately() {
    val start = ms(2026, 12, 3, 0, 0)
    val end = ms(2026, 12, 4, 8, 0)

    // Session 1: 22:30 -> 23:30 on Dec 3 (30m before bedtime, 30m after 23:00 bedtime)
    // Session 2: 01:00 -> 02:30 on Dec 4 (90m after bedtime, last activity at 02:30)
    val events = listOf(
      UsageEventRecord("com.zhiliaoapp.musically", UsageEventsAggregator.EVENT_ACTIVITY_RESUMED, ms(2026, 12, 3, 22, 30)),
      UsageEventRecord("com.zhiliaoapp.musically", UsageEventsAggregator.EVENT_ACTIVITY_PAUSED, ms(2026, 12, 3, 23, 30)),
      UsageEventRecord("com.zhiliaoapp.musically", UsageEventsAggregator.EVENT_ACTIVITY_RESUMED, ms(2026, 12, 4, 1, 0)),
      UsageEventRecord("com.zhiliaoapp.musically", UsageEventsAggregator.EVENT_ACTIVITY_PAUSED, ms(2026, 12, 4, 2, 30))
    )

    val result = UsageEventsAggregator.aggregate(
      events = events,
      startUtcMs = start,
      endUtcMs = end,
      timezoneId = "Asia/Ho_Chi_Minh",
      expectedBedtime = "23:00",
      expectedWakeTime = "07:00",
      metadataProvider = { AppMetadata("TikTok", "VIDEO") }
    )

    assertEquals(2, result.size)

    val dec3 = result[0]
    assertEquals("2026-12-03", dec3.localDate)
    assertEquals(60 * 60_000L, dec3.totalForegroundMs)
    assertEquals(0L, dec3.postBedtimeUsageMs)
    assertNull(dec3.lastRecordedActivityAtMs)
    assertEquals("AVAILABLE", dec3.telemetryStatus)

    val dec4 = result[1]
    assertEquals("2026-12-04", dec4.localDate)
    assertEquals(90 * 60_000L, dec4.totalForegroundMs)
    // Sleep night ending Dec 4 combines Dec 3 23:00-23:30 (30m) + Dec 4 01:00-02:30 (90m) = 120m
    assertEquals(120 * 60_000L, dec4.postBedtimeUsageMs)
    assertEquals(ms(2026, 12, 4, 2, 30), dec4.lastRecordedActivityAtMs)
    assertEquals("TikTok", dec4.lastRecordedAppLabel)
  }

  @Test
  fun reportsNoRecordedUsageWhenEventsEmpty() {
    val start = ms(2026, 12, 4, 0, 0)
    val end = ms(2026, 12, 4, 9, 0)

    val result = UsageEventsAggregator.aggregate(
      events = emptyList(),
      startUtcMs = start,
      endUtcMs = end,
      timezoneId = "Asia/Ho_Chi_Minh",
      expectedBedtime = "23:00",
      expectedWakeTime = "07:00",
      metadataProvider = { AppMetadata(it, "OTHER") }
    )

    assertEquals(1, result.size)
    assertEquals(0L, result[0].totalForegroundMs)
    assertEquals("NO_RECORDED_USAGE", result[0].telemetryStatus)
    assertNull(result[0].lastRecordedActivityAtMs)
  }

  @Test
  fun combinesCrossMidnightNightAndReportsActualShutdownTimeBeforeSleepGap() {
    val start = ms(2026, 12, 4, 0, 0)
    val end = ms(2026, 12, 5, 11, 0)

    val events = listOf(
      // Stayed up across midnight until 01:15 on Dec 5
      UsageEventRecord("com.google.android.youtube", UsageEventsAggregator.EVENT_ACTIVITY_RESUMED, ms(2026, 12, 4, 23, 31)),
      UsageEventRecord("com.google.android.youtube", UsageEventsAggregator.EVENT_ACTIVITY_PAUSED, ms(2026, 12, 5, 1, 15)),
      // Slept 01:15 -> 06:40 (5h25m gap), checked phone briefly in morning before wake time
      UsageEventRecord("com.coupleconnect.app", UsageEventsAggregator.EVENT_ACTIVITY_RESUMED, ms(2026, 12, 5, 6, 40)),
      UsageEventRecord("com.coupleconnect.app", UsageEventsAggregator.EVENT_ACTIVITY_PAUSED, ms(2026, 12, 5, 7, 0)),
      // Daytime usage at 10:25 must NOT affect night metrics
      UsageEventRecord("com.coupleconnect.app", UsageEventsAggregator.EVENT_ACTIVITY_RESUMED, ms(2026, 12, 5, 10, 20)),
      UsageEventRecord("com.coupleconnect.app", UsageEventsAggregator.EVENT_ACTIVITY_PAUSED, ms(2026, 12, 5, 10, 25))
    )

    val result = UsageEventsAggregator.aggregate(
      events = events,
      startUtcMs = start,
      endUtcMs = end,
      timezoneId = "Asia/Ho_Chi_Minh",
      expectedBedtime = "23:30",
      expectedWakeTime = "07:00",
      metadataProvider = { pkg ->
        if (pkg.contains("youtube")) AppMetadata("YouTube", "VIDEO")
        else AppMetadata("Couple Connect", "SOCIAL")
      }
    )

    assertEquals(2, result.size)

    val dec4 = result[0]
    assertEquals(0L, dec4.postBedtimeUsageMs)
    assertNull(dec4.lastRecordedActivityAtMs)

    val dec5 = result[1]
    // 23:31->01:15 (104m) + 06:40->07:00 (20m) = 124m
    assertEquals(124 * 60_000L, dec5.postBedtimeUsageMs)
    // Shutdown before longest quiet gap is 01:15 YouTube (NOT 00:00 and NOT 06:40)
    assertEquals(ms(2026, 12, 5, 1, 15), dec5.lastRecordedActivityAtMs)
    assertEquals("YouTube", dec5.lastRecordedAppLabel)
  }

  @Test
  fun treatsOnTimeSleepWithOnlyEarlyMorningCheckAsZeroLateUsage() {
    val start = ms(2026, 12, 4, 0, 0)
    val end = ms(2026, 12, 5, 9, 0)
    val events = listOf(
      UsageEventRecord("com.google.android.youtube", UsageEventsAggregator.EVENT_ACTIVITY_RESUMED, ms(2026, 12, 4, 22, 0)),
      UsageEventRecord("com.google.android.youtube", UsageEventsAggregator.EVENT_ACTIVITY_PAUSED, ms(2026, 12, 4, 22, 45)),
      UsageEventRecord("com.coupleconnect.app", UsageEventsAggregator.EVENT_ACTIVITY_RESUMED, ms(2026, 12, 5, 6, 45)),
      UsageEventRecord("com.coupleconnect.app", UsageEventsAggregator.EVENT_ACTIVITY_PAUSED, ms(2026, 12, 5, 7, 0))
    )

    val result = UsageEventsAggregator.aggregate(
      events = events,
      startUtcMs = start,
      endUtcMs = end,
      timezoneId = "Asia/Ho_Chi_Minh",
      expectedBedtime = "23:30",
      expectedWakeTime = "07:00",
      metadataProvider = { AppMetadata("App", "OTHER") }
    )

    val dec5 = result[1]
    assertEquals(0L, dec5.postBedtimeUsageMs)
    assertNull(dec5.lastRecordedActivityAtMs)
    assertNull(dec5.lastRecordedAppLabel)
  }

  @Test
  fun assignsPreMidnightLateUsageToFollowingMorningNightRecord() {
    val start = ms(2026, 12, 4, 0, 0)
    val end = ms(2026, 12, 5, 9, 0)
    val events = listOf(
      UsageEventRecord("com.google.android.youtube", UsageEventsAggregator.EVENT_ACTIVITY_RESUMED, ms(2026, 12, 4, 23, 35)),
      UsageEventRecord("com.google.android.youtube", UsageEventsAggregator.EVENT_ACTIVITY_PAUSED, ms(2026, 12, 4, 23, 55))
    )

    val result = UsageEventsAggregator.aggregate(
      events = events,
      startUtcMs = start,
      endUtcMs = end,
      timezoneId = "Asia/Ho_Chi_Minh",
      expectedBedtime = "23:30",
      expectedWakeTime = "07:00",
      metadataProvider = { AppMetadata("YouTube", "VIDEO") }
    )

    val dec5 = result[1]
    assertEquals(20 * 60_000L, dec5.postBedtimeUsageMs)
    assertEquals(ms(2026, 12, 4, 23, 55), dec5.lastRecordedActivityAtMs)
    assertEquals("YouTube", dec5.lastRecordedAppLabel)
  }

  @Test
  fun clearsLastNightActivityWhenDayHasOnlyDaytimeUsage() {
    val start = ms(2026, 12, 5, 0, 0)
    val end = ms(2026, 12, 5, 12, 0)
    val events = listOf(
      UsageEventRecord("com.coupleconnect.app", UsageEventsAggregator.EVENT_ACTIVITY_RESUMED, ms(2026, 12, 5, 10, 0)),
      UsageEventRecord("com.coupleconnect.app", UsageEventsAggregator.EVENT_ACTIVITY_PAUSED, ms(2026, 12, 5, 10, 30))
    )

    val result = UsageEventsAggregator.aggregate(
      events = events,
      startUtcMs = start,
      endUtcMs = end,
      timezoneId = "Asia/Ho_Chi_Minh",
      expectedBedtime = "23:30",
      expectedWakeTime = "07:00",
      metadataProvider = { AppMetadata("Couple Connect", "SOCIAL") }
    )

    assertEquals(1, result.size)
    assertEquals(0L, result[0].postBedtimeUsageMs)
    assertNull(result[0].lastRecordedActivityAtMs)
    assertNull(result[0].lastRecordedAppLabel)
  }
}
