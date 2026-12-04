package expo.modules.screentime

import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.content.Context
import android.content.pm.ApplicationInfo
import android.content.pm.PackageManager
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class ScreenTimeModule : Module() {

  override fun definition() = ModuleDefinition {
    Name("ScreenTimeModule")

    AsyncFunction("hasUsageAccessPermission") {
      val context = appContext.reactContext ?: return@AsyncFunction false
      UsageAccessHelper.hasUsageAccessPermission(context)
    }

    AsyncFunction("openUsageAccessSettings") {
      val context = appContext.reactContext
        ?: throw IllegalStateException("React context unavailable")
      UsageAccessHelper.openUsageAccessSettings(context)
    }

    AsyncFunction("isIgnoringBatteryOptimizations") {
      val context = appContext.reactContext ?: return@AsyncFunction false
      UsageAccessHelper.isIgnoringBatteryOptimizations(context)
    }

    AsyncFunction("openBatteryOptimizationSettings") {
      val context = appContext.reactContext
        ?: throw IllegalStateException("React context unavailable")
      UsageAccessHelper.openBatteryOptimizationSettings(context)
    }

    AsyncFunction("getInstalledAppLabels") { packageNames: List<String> ->
      val context = appContext.reactContext ?: return@AsyncFunction emptyMap<String, String>()
      packageNames.associateWith { pkg -> resolveAppMetadata(context, pkg).label }
    }

    AsyncFunction("startBedtimeAlarm") { durationMs: Double, soundKey: String? ->
      val context = appContext.reactContext ?: return@AsyncFunction false
      BedtimeAlarmHelper.startAlarm(context, durationMs.toLong(), soundKey)
    }

    AsyncFunction("postInsistentBedtimeNotification") {
      title: String,
      body: String,
      autoCancelMs: Double,
      soundKey: String? ->
      val context = appContext.reactContext ?: return@AsyncFunction false
      BedtimeAlarmHelper.postInsistentNotification(
        context,
        title,
        body,
        autoCancelMs.toLong(),
        soundKey
      )
    }

    AsyncFunction("stopBedtimeAlarm") {
      BedtimeAlarmHelper.stopAlarm(appContext.reactContext)
    }

    AsyncFunction("startPartnerAlertService") {
      apiBaseUrl: String,
      wsBaseUrl: String,
      accessToken: String,
      refreshToken: String ->
      val context = appContext.reactContext ?: return@AsyncFunction false
      PartnerAlertForegroundService.start(
        context,
        apiBaseUrl,
        wsBaseUrl,
        accessToken,
        refreshToken
      )
    }

    AsyncFunction("stopPartnerAlertService") {
      val context = appContext.reactContext ?: return@AsyncFunction Unit
      PartnerAlertForegroundService.stop(context)
    }

    AsyncFunction("markNotificationSeen") { notificationId: String ->
      BedtimeAlarmHelper.markNotificationSeenIfNew(notificationId)
    }

    OnDestroy {
      BedtimeAlarmHelper.stopAlarm(appContext.reactContext)
    }

    AsyncFunction("collectUsageSummary") {
      startUtcMs: Double,
      endUtcMs: Double,
      timezoneId: String,
      expectedBedtime: String?,
      expectedWakeTime: String? ->

      val context = appContext.reactContext
        ?: throw IllegalStateException("React context unavailable")

      if (!UsageAccessHelper.hasUsageAccessPermission(context)) {
        throw SecurityException("PACKAGE_USAGE_STATS permission not granted by user")
      }

      val usageStatsManager = context.getSystemService(Context.USAGE_STATS_SERVICE) as? UsageStatsManager
        ?: throw UnsupportedOperationException("UsageStatsManager unavailable on this device")

      val rawEvents = mutableListOf<UsageEventRecord>()
      val query = usageStatsManager.queryEvents(startUtcMs.toLong(), endUtcMs.toLong())
      val eventOut = UsageEvents.Event()
      while (query.hasNextEvent()) {
        query.getNextEvent(eventOut)
        rawEvents.add(
          UsageEventRecord(
            packageName = eventOut.packageName ?: "",
            eventType = eventOut.eventType,
            timestampMs = eventOut.timeStamp
          )
        )
      }

      val summaries = UsageEventsAggregator.aggregate(
        events = rawEvents,
        startUtcMs = startUtcMs.toLong(),
        endUtcMs = endUtcMs.toLong(),
        timezoneId = timezoneId,
        expectedBedtime = expectedBedtime,
        expectedWakeTime = expectedWakeTime,
        metadataProvider = { pkg -> resolveAppMetadata(context, pkg) }
      )

      summaries.map { day ->
        mapOf(
          "localDate" to day.localDate,
          "timezone" to day.timezone,
          "totalForegroundMs" to day.totalForegroundMs,
          "postBedtimeUsageMs" to day.postBedtimeUsageMs,
          "appLaunchCount" to day.appLaunchCount,
          "telemetryStatus" to day.telemetryStatus,
          "collectedAtMs" to day.collectedAtMs,
          "lastRecordedActivityAtMs" to day.lastRecordedActivityAtMs,
          "lastRecordedAppLabel" to day.lastRecordedAppLabel,
          "apps" to day.apps.map { app ->
            mapOf(
              "packageName" to app.packageName,
              "appLabel" to app.appLabel,
              "appCategory" to app.appCategory,
              "foregroundMs" to app.foregroundMs,
              "nighttimeMs" to app.nighttimeMs,
              "lastUsedAtMs" to app.lastUsedAtMs
            )
          }
        )
      }
    }
  }

  private fun resolveAppMetadata(context: Context, packageName: String): AppMetadata {
    return try {
      val pm = context.packageManager
      val appInfo = pm.getApplicationInfo(packageName, PackageManager.GET_META_DATA)
      val label = pm.getApplicationLabel(appInfo)?.toString()?.take(120) ?: packageName
      val category = mapAndroidCategory(appInfo.category)
      AppMetadata(label = label, category = category)
    } catch (_: Exception) {
      AppMetadata(label = packageName, category = "OTHER")
    }
  }

  private fun mapAndroidCategory(category: Int): String = when (category) {
    ApplicationInfo.CATEGORY_SOCIAL -> "SOCIAL"
    ApplicationInfo.CATEGORY_VIDEO -> "VIDEO"
    ApplicationInfo.CATEGORY_AUDIO -> "AUDIO"
    ApplicationInfo.CATEGORY_GAME -> "GAME"
    ApplicationInfo.CATEGORY_PRODUCTIVITY -> "PRODUCTIVITY"
    ApplicationInfo.CATEGORY_NEWS -> "NEWS"
    ApplicationInfo.CATEGORY_MAPS -> "MAPS"
    else -> "OTHER"
  }
}
