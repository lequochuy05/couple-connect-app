package expo.modules.screentime

import android.app.usage.UsageEvents
import java.time.Instant
import java.time.LocalDate
import java.time.LocalTime
import java.time.ZoneId
import java.time.ZonedDateTime
import kotlin.math.max
import kotlin.math.min

internal data class UsageEventRecord(
  val packageName: String,
  val eventType: Int,
  val timestampMs: Long
)

internal data class AppMetadata(
  val label: String,
  val category: String
)

internal data class AggregatedAppUsage(
  val packageName: String,
  val appLabel: String,
  val appCategory: String,
  val foregroundMs: Long,
  val nighttimeMs: Long,
  val lastUsedAtMs: Long?
)

internal data class AggregatedDailyUsage(
  val localDate: String,
  val timezone: String,
  val totalForegroundMs: Long,
  val postBedtimeUsageMs: Long,
  val appLaunchCount: Int,
  val telemetryStatus: String,
  val collectedAtMs: Long,
  val lastRecordedActivityAtMs: Long?,
  val lastRecordedAppLabel: String?,
  val apps: List<AggregatedAppUsage>
)

/**
 * Pure Kotlin aggregator that reconstructs foreground app sessions from Android UsageEvents,
 * splits intervals across local midnight and expected bedtime/wake windows, and produces strictly
 * factual telemetry without ever inferring awake or asleep states.
 */
internal object UsageEventsAggregator {

  private data class NightOverlapResult(
    val durationMs: Long,
    val lastOverlapEndMs: Long?
  )

  // UsageEvents.Event constants across API 26–35
  const val EVENT_MOVE_TO_FOREGROUND = 1
  const val EVENT_MOVE_TO_BACKGROUND = 2
  const val EVENT_ACTIVITY_RESUMED = 1 // same numeric value as MOVE_TO_FOREGROUND
  const val EVENT_ACTIVITY_PAUSED = 2  // same numeric value as MOVE_TO_BACKGROUND
  const val EVENT_ACTIVITY_STOPPED = 23

  private val excludedPackages = setOf(
    "com.android.systemui",
    "android"
  )

  fun aggregate(
    events: List<UsageEventRecord>,
    startUtcMs: Long,
    endUtcMs: Long,
    timezoneId: String,
    expectedBedtime: String?,
    expectedWakeTime: String?,
    metadataProvider: (String) -> AppMetadata,
    collectedAtMs: Long = endUtcMs
  ): List<AggregatedDailyUsage> {
    if (endUtcMs <= startUtcMs) return emptyList()

    val zone = runCatching { ZoneId.of(timezoneId) }.getOrElse { ZoneId.of("UTC") }
    val bedtime = expectedBedtime?.let { runCatching { LocalTime.parse(it) }.getOrNull() }
    val wakeTime = expectedWakeTime?.let { runCatching { LocalTime.parse(it) }.getOrNull() }

    val sorted = events
      .filter { it.packageName.isNotBlank() && it.packageName !in excludedPackages }
      .sortedBy { it.timestampMs }

    val activeStartByPkg = mutableMapOf<String, Long>()
    val launchesByDate = mutableMapOf<LocalDate, Int>()
    val appDurations = mutableMapOf<Pair<LocalDate, String>, Long>()
    val appNightDurations = mutableMapOf<Pair<LocalDate, String>, Long>()
    val appLastUsed = mutableMapOf<Pair<LocalDate, String>, Long>()
    val appLastNightUsed = mutableMapOf<Pair<LocalDate, String>, Long>()

    for (ev in sorted) {
      if (ev.timestampMs > endUtcMs) continue
      when (ev.eventType) {
        UsageEvents.Event.MOVE_TO_FOREGROUND, EVENT_ACTIVITY_RESUMED -> {
          val clamped = max(ev.timestampMs, startUtcMs)
          activeStartByPkg.putIfAbsent(ev.packageName, clamped)
          val eventDate = Instant.ofEpochMilli(clamped).atZone(zone).toLocalDate()
          launchesByDate[eventDate] = (launchesByDate[eventDate] ?: 0) + 1
        }
        UsageEvents.Event.MOVE_TO_BACKGROUND, EVENT_ACTIVITY_PAUSED, EVENT_ACTIVITY_STOPPED -> {
          val sessionStart = activeStartByPkg.remove(ev.packageName) ?: continue
          val sessionEnd = min(ev.timestampMs, endUtcMs)
          if (sessionEnd > sessionStart) {
            recordSplitInterval(
              packageName = ev.packageName,
              intervalStartMs = sessionStart,
              intervalEndMs = sessionEnd,
              zone = zone,
              bedtime = bedtime,
              wakeTime = wakeTime,
              appDurations = appDurations,
              appNightDurations = appNightDurations,
              appLastUsed = appLastUsed,
              appLastNightUsed = appLastNightUsed
            )
          }
        }
      }
    }

    // Close still-open foreground session at endUtcMs
    for ((pkg, sessionStart) in activeStartByPkg) {
      if (endUtcMs > sessionStart) {
        recordSplitInterval(
          packageName = pkg,
          intervalStartMs = sessionStart,
          intervalEndMs = endUtcMs,
          zone = zone,
          bedtime = bedtime,
          wakeTime = wakeTime,
          appDurations = appDurations,
          appNightDurations = appNightDurations,
          appLastUsed = appLastUsed,
          appLastNightUsed = appLastNightUsed
        )
      }
    }

    val startDate = Instant.ofEpochMilli(startUtcMs).atZone(zone).toLocalDate()
    val endDate = Instant.ofEpochMilli(endUtcMs - 1).atZone(zone).toLocalDate()
    val dates = generateSequence(startDate) { d -> if (d.isBefore(endDate)) d.plusDays(1) else null }.toList()

    return dates.map { date ->
      val pkgsForDay = appDurations.keys.filter { it.first == date }.map { it.second }.distinct()
      val appItems = pkgsForDay.map { pkg ->
        val meta = metadataProvider(pkg)
        val key = date to pkg
        AggregatedAppUsage(
          packageName = pkg,
          appLabel = meta.label,
          appCategory = meta.category,
          foregroundMs = appDurations[key] ?: 0L,
          nighttimeMs = appNightDurations[key] ?: 0L,
          lastUsedAtMs = appLastUsed[key]
        )
      }.sortedByDescending { it.foregroundMs }

      val totalMs = appItems.sumOf { it.foregroundMs }
      val nightMs = appItems.sumOf { it.nighttimeMs }
      val lastNightEntry = appLastNightUsed.entries
        .filter { it.key.first == date }
        .maxByOrNull { it.value }
      val lastNightPkg = if (nightMs > 0L) lastNightEntry?.key?.second else null
      val lastNightLabel = lastNightPkg?.let { pkg ->
        appItems.firstOrNull { it.packageName == pkg }?.appLabel ?: metadataProvider(pkg).label
      }
      val lastNightAtMs = if (nightMs > 0L) lastNightEntry?.value else null

      AggregatedDailyUsage(
        localDate = date.toString(),
        timezone = zone.id,
        totalForegroundMs = totalMs.coerceAtMost(86_400_000L),
        postBedtimeUsageMs = nightMs.coerceAtMost(86_400_000L),
        appLaunchCount = launchesByDate[date] ?: 0,
        telemetryStatus = if (totalMs > 0L) "AVAILABLE" else "NO_RECORDED_USAGE",
        collectedAtMs = collectedAtMs,
        lastRecordedActivityAtMs = lastNightAtMs,
        lastRecordedAppLabel = lastNightLabel,
        apps = appItems
      )
    }
  }

  private fun recordSplitInterval(
    packageName: String,
    intervalStartMs: Long,
    intervalEndMs: Long,
    zone: ZoneId,
    bedtime: LocalTime?,
    wakeTime: LocalTime?,
    appDurations: MutableMap<Pair<LocalDate, String>, Long>,
    appNightDurations: MutableMap<Pair<LocalDate, String>, Long>,
    appLastUsed: MutableMap<Pair<LocalDate, String>, Long>,
    appLastNightUsed: MutableMap<Pair<LocalDate, String>, Long>
  ) {
    var cursor = intervalStartMs
    while (cursor < intervalEndMs) {
      val zdt = Instant.ofEpochMilli(cursor).atZone(zone)
      val date = zdt.toLocalDate()
      val nextMidnightMs = date.plusDays(1).atStartOfDay(zone).toInstant().toEpochMilli()
      val sliceEnd = min(intervalEndMs, nextMidnightMs)
      val duration = sliceEnd - cursor

      if (duration > 0) {
        val key = date to packageName
        appDurations[key] = (appDurations[key] ?: 0L) + duration
        appLastUsed[key] = max(appLastUsed[key] ?: 0L, sliceEnd)

        if (bedtime != null && wakeTime != null) {
          val nightOverlap = computeNightOverlap(cursor, sliceEnd, date, zone, bedtime, wakeTime)
          if (nightOverlap.durationMs > 0) {
            appNightDurations[key] = (appNightDurations[key] ?: 0L) + nightOverlap.durationMs
            val overlapEndMs = nightOverlap.lastOverlapEndMs
            if (overlapEndMs != null) {
              appLastNightUsed[key] = max(appLastNightUsed[key] ?: 0L, overlapEndMs)
            }
          }
        }
      }
      cursor = sliceEnd
    }
  }

  private fun computeNightOverlap(
    sliceStartMs: Long,
    sliceEndMs: Long,
    date: LocalDate,
    zone: ZoneId,
    bedtime: LocalTime,
    wakeTime: LocalTime
  ): NightOverlapResult {
    val windows = mutableListOf<Pair<Long, Long>>()
    val endOfDay = date.plusDays(1).atStartOfDay(zone).toInstant().toEpochMilli()
    if (bedtime.isAfter(wakeTime)) {
      // Cross-midnight schedule (e.g., 23:00 to 07:00): covers [00:00..wakeTime] and [bedtime..24:00] on local date
      val startOfDay = date.atStartOfDay(zone).toInstant().toEpochMilli()
      val wakeMs = ZonedDateTime.of(date, wakeTime, zone).toInstant().toEpochMilli()
      val bedMs = ZonedDateTime.of(date, bedtime, zone).toInstant().toEpochMilli()
      windows.add(startOfDay to wakeMs)
      windows.add(bedMs to endOfDay)
    } else {
      val bedMs = ZonedDateTime.of(date, bedtime, zone).toInstant().toEpochMilli()
      val wakeMs = ZonedDateTime.of(date, wakeTime, zone).toInstant().toEpochMilli()
      windows.add(bedMs to wakeMs)
    }

    var total = 0L
    var maxEnd: Long? = null
    for ((wStart, wEnd) in windows) {
      val overlapStart = max(sliceStartMs, wStart)
      val overlapEnd = min(sliceEndMs, wEnd)
      if (overlapEnd > overlapStart) {
        total += (overlapEnd - overlapStart)
        val clampedEnd = min(overlapEnd, endOfDay - 1_000L).coerceAtLeast(overlapStart)
        maxEnd = if (maxEnd == null) clampedEnd else max(maxEnd, clampedEnd)
      }
    }
    return NightOverlapResult(total, maxEnd)
  }
}
