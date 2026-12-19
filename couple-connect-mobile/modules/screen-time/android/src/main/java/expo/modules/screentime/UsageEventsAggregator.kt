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
 * splits per-day app totals across local midnight, and computes continuous cross-midnight sleep
 * night metrics ending on each morning date (plus shutdown-before-sleep timestamp) without
 * inferring awake/asleep state beyond recorded UsageEvents.
 */
internal object UsageEventsAggregator {

  private const val MIN_SLEEP_GAP_MS = 90L * 60_000L

  private data class UsageInterval(
    val packageName: String,
    val startMs: Long,
    val endMs: Long
  )

  private data class MergedNightBlock(
    val startMs: Long,
    var endMs: Long,
    var lastPackageName: String
  )

  private data class SleepNightMetrics(
    val durationMs: Long,
    val shutdownAtMs: Long?,
    val shutdownPackageName: String?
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
    val allIntervals = mutableListOf<UsageInterval>()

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
            allIntervals.add(UsageInterval(ev.packageName, sessionStart, sessionEnd))
            recordSplitInterval(
              packageName = ev.packageName,
              intervalStartMs = sessionStart,
              intervalEndMs = sessionEnd,
              zone = zone,
              bedtime = bedtime,
              wakeTime = wakeTime,
              appDurations = appDurations,
              appNightDurations = appNightDurations,
              appLastUsed = appLastUsed
            )
          }
        }
      }
    }

    // Close still-open foreground session at endUtcMs
    for ((pkg, sessionStart) in activeStartByPkg) {
      if (endUtcMs > sessionStart) {
        allIntervals.add(UsageInterval(pkg, sessionStart, endUtcMs))
        recordSplitInterval(
          packageName = pkg,
          intervalStartMs = sessionStart,
          intervalEndMs = endUtcMs,
          zone = zone,
          bedtime = bedtime,
          wakeTime = wakeTime,
          appDurations = appDurations,
          appNightDurations = appNightDurations,
          appLastUsed = appLastUsed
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
      val sleepNight = computeSleepNightMetrics(
        date = date,
        zone = zone,
        bedtime = bedtime,
        wakeTime = wakeTime,
        allIntervals = allIntervals,
        endUtcMs = endUtcMs
      )
      val shutdownLabel = sleepNight.shutdownPackageName?.let { pkg ->
        appItems.firstOrNull { it.packageName == pkg }?.appLabel ?: metadataProvider(pkg).label
      }

      AggregatedDailyUsage(
        localDate = date.toString(),
        timezone = zone.id,
        totalForegroundMs = totalMs.coerceAtMost(86_400_000L),
        postBedtimeUsageMs = sleepNight.durationMs.coerceAtMost(86_400_000L),
        appLaunchCount = launchesByDate[date] ?: 0,
        telemetryStatus = if (totalMs > 0L || sleepNight.durationMs > 0L) "AVAILABLE" else "NO_RECORDED_USAGE",
        collectedAtMs = collectedAtMs,
        lastRecordedActivityAtMs = sleepNight.shutdownAtMs,
        lastRecordedAppLabel = shutdownLabel,
        apps = appItems
      )
    }
  }

  /**
   * Computes continuous cross-midnight night usage and "Giờ tắt máy đi ngủ" for the sleep night
   * ending on morning [date]. E.g. for schedule 23:30 → 07:00 and date Dec 5, the window spans
   * [Dec 4 23:30, min(Dec 5 07:00, endUtcMs)].
   */
  private fun computeSleepNightMetrics(
    date: LocalDate,
    zone: ZoneId,
    bedtime: LocalTime?,
    wakeTime: LocalTime?,
    allIntervals: List<UsageInterval>,
    endUtcMs: Long
  ): SleepNightMetrics {
    if (bedtime == null || wakeTime == null) {
      return SleepNightMetrics(0L, null, null)
    }

    val nightStartMs: Long
    val nightEndMs: Long
    if (bedtime.isAfter(wakeTime)) {
      nightStartMs = ZonedDateTime.of(date.minusDays(1), bedtime, zone).toInstant().toEpochMilli()
      nightEndMs = ZonedDateTime.of(date, wakeTime, zone).toInstant().toEpochMilli()
    } else {
      nightStartMs = ZonedDateTime.of(date, bedtime, zone).toInstant().toEpochMilli()
      nightEndMs = ZonedDateTime.of(date, wakeTime, zone).toInstant().toEpochMilli()
    }

    val effectiveEndMs = min(nightEndMs, endUtcMs)
    if (effectiveEndMs <= nightStartMs) {
      return SleepNightMetrics(0L, null, null)
    }

    val clipped = allIntervals.mapNotNull { iv ->
      val s = max(iv.startMs, nightStartMs)
      val e = min(iv.endMs, effectiveEndMs)
      if (e > s) UsageInterval(iv.packageName, s, e) else null
    }.sortedBy { it.startMs }

    if (clipped.isEmpty()) {
      return SleepNightMetrics(0L, null, null)
    }

    val merged = mutableListOf<MergedNightBlock>()
    for (iv in clipped) {
      val prev = merged.lastOrNull()
      if (prev != null && iv.startMs <= prev.endMs) {
        if (iv.endMs >= prev.endMs) {
          prev.endMs = iv.endMs
          prev.lastPackageName = iv.packageName
        }
      } else {
        merged.add(MergedNightBlock(iv.startMs, iv.endMs, iv.packageName))
      }
    }

    val totalNightMs = merged.sumOf { it.endMs - it.startMs }

    var bestGapMs = merged.first().startMs - nightStartMs
    var bestPreceding: MergedNightBlock? = null

    for (i in 1 until merged.size) {
      val gap = merged[i].startMs - merged[i - 1].endMs
      if (gap > bestGapMs) {
        bestGapMs = gap
        bestPreceding = merged[i - 1]
      }
    }

    val tailGap = effectiveEndMs - merged.last().endMs
    if (tailGap > bestGapMs) {
      bestGapMs = tailGap
      bestPreceding = merged.last()
    }

    return if (bestGapMs >= MIN_SLEEP_GAP_MS) {
      if (bestPreceding != null) {
        SleepNightMetrics(totalNightMs, bestPreceding.endMs, bestPreceding.lastPackageName)
      } else {
        // Longest quiet gap starts right at bedtime: user went to sleep on time and only checked phone near morning wake.
        SleepNightMetrics(0L, null, null)
      }
    } else {
      val lastBlock = merged.last()
      SleepNightMetrics(totalNightMs, lastBlock.endMs, lastBlock.lastPackageName)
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
    appLastUsed: MutableMap<Pair<LocalDate, String>, Long>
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
          val nightOverlapMs = computeNightOverlapMs(cursor, sliceEnd, date, zone, bedtime, wakeTime)
          if (nightOverlapMs > 0) {
            appNightDurations[key] = (appNightDurations[key] ?: 0L) + nightOverlapMs
          }
        }
      }
      cursor = sliceEnd
    }
  }

  private fun computeNightOverlapMs(
    sliceStartMs: Long,
    sliceEndMs: Long,
    date: LocalDate,
    zone: ZoneId,
    bedtime: LocalTime,
    wakeTime: LocalTime
  ): Long {
    val windows = mutableListOf<Pair<Long, Long>>()
    val endOfDay = date.plusDays(1).atStartOfDay(zone).toInstant().toEpochMilli()
    if (bedtime.isAfter(wakeTime)) {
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
    for ((wStart, wEnd) in windows) {
      val overlapStart = max(sliceStartMs, wStart)
      val overlapEnd = min(sliceEndMs, wEnd)
      if (overlapEnd > overlapStart) {
        total += (overlapEnd - overlapStart)
      }
    }
    return total
  }
}
