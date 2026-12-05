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
    assertEquals(30 * 60_000L, dec3.postBedtimeUsageMs)
    assertEquals("AVAILABLE", dec3.telemetryStatus)

    val dec4 = result[1]
    assertEquals("2026-12-04", dec4.localDate)
    assertEquals(90 * 60_000L, dec4.totalForegroundMs)
    assertEquals(90 * 60_000L, dec4.postBedtimeUsageMs)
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
  fun tracksOnlyNighttimeActivityForLastRecordedAndClampsCrossMidnightBefore0000() {
    val start = ms(2026, 12, 4, 0, 0)
    val end = ms(2026, 12, 5, 11, 0)

    val events = listOf(
      // Dec 4 daytime-only app would appear if we hadn't restricted to nighttime
      UsageEventRecord("com.google.android.youtube", UsageEventsAggregator.EVENT_ACTIVITY_RESUMED, ms(2026, 12, 4, 23, 30)),
      UsageEventRecord("com.google.android.youtube", UsageEventsAggregator.EVENT_ACTIVITY_PAUSED, ms(2026, 12, 5, 0, 18)),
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
        when {
          pkg.contains("youtube") -> AppMetadata("YouTube", "VIDEO")
          else -> AppMetadata("Couple Connect", "SOCIAL")
        }
      }
    )

    assertEquals(2, result.size)

    val dec4 = result[0]
    assertEquals(30 * 60_000L, dec4.postBedtimeUsageMs)
    val dec4Zdt = java.time.Instant.ofEpochMilli(dec4.lastRecordedActivityAtMs!!).atZone(zone)
    assertEquals(2026, dec4Zdt.year)
    assertEquals(12, dec4Zdt.monthValue)
    assertEquals(4, dec4Zdt.dayOfMonth)
    assertEquals(23, dec4Zdt.hour)
    assertEquals(59, dec4Zdt.minute)
    assertEquals("YouTube", dec4.lastRecordedAppLabel)

    val dec5 = result[1]
    assertEquals(18 * 60_000L, dec5.postBedtimeUsageMs)
    // Daytime Couple Connect at 10:25 must NOT overwrite the 00:18 nighttime YouTube timestamp
    assertEquals(ms(2026, 12, 5, 0, 18), dec5.lastRecordedActivityAtMs)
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
