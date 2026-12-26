package expo.modules.screentime

import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.os.BatteryManager
import com.google.firebase.messaging.FirebaseMessaging
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class ScreenTimeModule : Module() {

  override fun definition() = ModuleDefinition {
    Name("ScreenTimeModule")

    Events("onFcmPartnerNotification")

    OnCreate {
      CoupleConnectFirebaseMessagingService.setForegroundListener { payload ->
        try {
          sendEvent("onFcmPartnerNotification", payload)
        } catch (_: Exception) {
          // Module tearing down
        }
      }
    }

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

    AsyncFunction("playGameSound") { effect: String ->
      GameSoundHelper.playEffect(effect)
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

    AsyncFunction("getFcmToken") { promise: Promise ->
      val context = appContext.reactContext
      try {
        val messaging = FirebaseMessaging.getInstance()
        messaging.token.addOnCompleteListener { task ->
          if (task.isSuccessful && !task.result.isNullOrBlank()) {
            val token = task.result
            if (context != null) {
              CoupleConnectFirebaseMessagingService.saveLatestToken(context, token)
            }
            promise.resolve(token)
          } else {
            promise.resolve(context?.let { CoupleConnectFirebaseMessagingService.getStoredToken(it) })
          }
        }
      } catch (_: Exception) {
        promise.resolve(context?.let { CoupleConnectFirebaseMessagingService.getStoredToken(it) })
      }
    }

    AsyncFunction("syncFcmAuthContext") {
      apiBaseUrl: String,
      accessToken: String,
      installationId: String ->
      val context = appContext.reactContext ?: return@AsyncFunction Unit
      CoupleConnectFirebaseMessagingService.syncAuthContext(
        context,
        apiBaseUrl,
        accessToken,
        installationId
      )
    }

    AsyncFunction("clearFcmAuthContext") {
      val context = appContext.reactContext ?: return@AsyncFunction Unit
      CoupleConnectFirebaseMessagingService.clearAuthContext(context)
    }

    AsyncFunction("getInstalledAppVersion") {
      val context = appContext.reactContext ?: return@AsyncFunction mapOf(
        "versionName" to "0.2.0",
        "versionCode" to 2
      )
      ApkUpdateHelper.getInstalledAppVersion(context)
    }

    AsyncFunction("canInstallUnknownApps") {
      val context = appContext.reactContext ?: return@AsyncFunction false
      ApkUpdateHelper.canInstallUnknownApps(context)
    }

    AsyncFunction("openUnknownAppSourcesSettings") {
      val context = appContext.reactContext ?: return@AsyncFunction Unit
      ApkUpdateHelper.openUnknownAppSourcesSettings(context)
    }

    AsyncFunction("startApkDownload") { apkUrl: String ->
      val context = appContext.reactContext ?: return@AsyncFunction false
      ApkUpdateHelper.startApkDownload(context, apkUrl)
    }

    AsyncFunction("getApkDownloadProgress") {
      ApkUpdateHelper.getDownloadProgress()
    }

    AsyncFunction("installDownloadedApk") {
      val context = appContext.reactContext ?: return@AsyncFunction "FAILED"
      ApkUpdateHelper.installDownloadedApk(context)
    }

    AsyncFunction("getBatteryStatus") {
      val context = appContext.reactContext
        ?: return@AsyncFunction mapOf("batteryPercent" to null, "batteryCharging" to null)
      val batteryIntent = context.registerReceiver(
        null,
        IntentFilter(Intent.ACTION_BATTERY_CHANGED)
      )
      val level = batteryIntent?.getIntExtra(BatteryManager.EXTRA_LEVEL, -1) ?: -1
      val scale = batteryIntent?.getIntExtra(BatteryManager.EXTRA_SCALE, -1) ?: -1
      val status = batteryIntent?.getIntExtra(BatteryManager.EXTRA_STATUS, -1) ?: -1
      val percent = if (level >= 0 && scale > 0) {
        ((level * 100.0) / scale).toInt().coerceIn(0, 100)
      } else {
        null
      }
      val charging = if (status >= 0) {
        status == BatteryManager.BATTERY_STATUS_CHARGING ||
          status == BatteryManager.BATTERY_STATUS_FULL
      } else {
        null
      }
      mapOf(
        "batteryPercent" to percent,
        "batteryCharging" to charging
      )
    }

    AsyncFunction("getAlertServiceTokens") {
      val context = appContext.reactContext
        ?: return@AsyncFunction mapOf("accessToken" to null, "refreshToken" to null)
      NativeSyncAuthStore.getStoredTokensMap(context)
    }

    AsyncFunction("syncNativeAuthTokens") {
      apiBaseUrl: String,
      wsBaseUrl: String,
      accessToken: String,
      refreshToken: String ->
      val context = appContext.reactContext ?: return@AsyncFunction Unit
      NativeSyncAuthStore.saveAuthTokens(
        context = context,
        apiBaseUrl = apiBaseUrl,
        wsBaseUrl = wsBaseUrl,
        accessToken = accessToken,
        refreshToken = refreshToken
      )
      NativeBackgroundSyncScheduler.ensurePeriodicSyncScheduled(context)
    }

    AsyncFunction("updateNativeSyncMetadata") { metadata: Map<String, Any?> ->
      val context = appContext.reactContext ?: return@AsyncFunction Unit
      NativeSyncAuthStore.updateMetadata(
        context = context,
        apiBaseUrl = metadata["apiBaseUrl"] as? String,
        wsBaseUrl = metadata["wsBaseUrl"] as? String,
        deviceId = metadata["deviceId"] as? String,
        installationId = metadata["installationId"] as? String,
        expectedBedtime = metadata["expectedBedtime"] as? String,
        expectedWakeTime = metadata["expectedWakeTime"] as? String,
        timezone = metadata["timezone"] as? String,
        locationSharingEnabled = metadata["locationSharingEnabled"] as? Boolean,
        screenTimeSharingEnabled = metadata["screenTimeSharingEnabled"] as? Boolean
      )
    }

    AsyncFunction("refreshNativeAuthTokens") {
      failedAccessToken: String?,
      fallbackRefreshToken: String?,
      apiBaseUrl: String ->
      val context = appContext.reactContext ?: return@AsyncFunction mapOf(
        "status" to "TRANSIENT_ERROR",
        "accessToken" to null,
        "refreshToken" to null
      )
      when (val outcome = NativeSyncAuthStore.refreshTokensLocked(
        context = context,
        failedAccessToken = failedAccessToken,
        fallbackRefreshToken = fallbackRefreshToken,
        fallbackApiBaseUrl = apiBaseUrl
      )) {
        is NativeSyncAuthStore.RefreshOutcome.Success -> mapOf(
          "status" to "SUCCESS",
          "accessToken" to outcome.accessToken,
          "refreshToken" to outcome.refreshToken
        )

        is NativeSyncAuthStore.RefreshOutcome.AuthRejected -> {
          NativeBackgroundSyncScheduler.cancelAll(context)
          mapOf(
            "status" to "AUTH_REJECTED",
            "accessToken" to null,
            "refreshToken" to null
          )
        }

        is NativeSyncAuthStore.RefreshOutcome.TransientFailure -> mapOf(
          "status" to "TRANSIENT_ERROR",
          "accessToken" to null,
          "refreshToken" to null
        )
      }
    }

    AsyncFunction("scheduleBackgroundSync") {
      val context = appContext.reactContext ?: return@AsyncFunction false
      if (!NativeSyncAuthStore.hasValidAuth(context)) {
        return@AsyncFunction false
      }
      NativeBackgroundSyncScheduler.ensurePeriodicSyncScheduled(context)
    }

    AsyncFunction("triggerBackgroundSyncNow") { reason: String? ->
      val context = appContext.reactContext ?: return@AsyncFunction false
      if (!NativeSyncAuthStore.hasValidAuth(context)) {
        return@AsyncFunction false
      }
      NativeBackgroundSyncScheduler.enqueueImmediateSync(
        context = context,
        reason = reason?.takeIf { it.isNotBlank() } ?: "js_trigger",
        force = true
      )
    }

    AsyncFunction("clearNativeBackgroundContext") {
      val context = appContext.reactContext ?: return@AsyncFunction Unit
      NativeBackgroundSyncScheduler.cancelAll(context)
      PartnerAlertForegroundService.stop(context)
      CoupleConnectFirebaseMessagingService.clearAuthContext(context)
      NativeSyncAuthStore.clearAll(context)
    }

    OnDestroy {
      CoupleConnectFirebaseMessagingService.setForegroundListener(null)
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

  private fun resolveAppMetadata(context: Context, packageName: String): AppMetadata =
    AppLabelResolver.resolveAppMetadata(context, packageName)
}
