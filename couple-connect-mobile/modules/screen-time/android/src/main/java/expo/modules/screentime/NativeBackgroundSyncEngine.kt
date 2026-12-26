package expo.modules.screentime

import android.Manifest
import android.annotation.SuppressLint
import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.location.Location
import android.location.LocationManager
import android.os.BatteryManager
import android.os.Build
import androidx.core.content.ContextCompat
import com.google.android.gms.location.LocationServices
import com.google.android.gms.location.Priority
import com.google.android.gms.tasks.CancellationTokenSource
import com.google.android.gms.tasks.Tasks
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.Response
import org.json.JSONArray
import org.json.JSONObject
import java.time.Instant
import java.time.ZoneId
import java.util.UUID
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean

object NativeBackgroundSyncEngine {

  private const val MIN_SYNC_INTERVAL_MS = 5L * 60_000L
  private const val SLEEP_SCHEDULE_REFRESH_INTERVAL_MS = 6L * 60L * 60_000L
  private const val LOCATION_DEDUPE_INTERVAL_MS = 15L * 60_000L
  private const val GAP_FULL_BACKFILL_MS = 24L * 60L * 60_000L
  private const val MAX_DAY_MS = 86_400_000L
  private val JSON_MEDIA_TYPE = "application/json; charset=utf-8".toMediaType()
  private val syncInProgress = AtomicBoolean(false)

  enum class SyncOutcome {
    SYNCED,
    THROTTLED,
    SKIPPED_UNAUTHENTICATED,
    AUTH_REJECTED,
    TRANSIENT_FAILURE
  }

  private sealed class HttpCallResult {
    data class Ok(val code: Int, val body: String) : HttpCallResult()
    data class ClientError(val code: Int) : HttpCallResult()
    object AuthRejected : HttpCallResult()
    object TransientError : HttpCallResult()
  }

  private data class BatterySnapshot(
    val percent: Int?,
    val charging: Boolean?
  )

  internal fun resolveCollectionDaysBack(lastScreenTimeSyncAtMs: Long, nowMs: Long): Int {
    if (lastScreenTimeSyncAtMs <= 0L || (nowMs - lastScreenTimeSyncAtMs) >= GAP_FULL_BACKFILL_MS) {
      return 7
    }
    return 2
  }

  internal fun buildTelemetryBody(
    installationId: String,
    batteryPercent: Int?,
    batteryCharging: Boolean?
  ): String {
    val obj = JSONObject()
      .put("installationId", installationId)
    if (batteryPercent != null) {
      obj.put("batteryPercent", batteryPercent.coerceIn(0, 100))
    } else {
      obj.put("batteryPercent", JSONObject.NULL)
    }
    if (batteryCharging != null) {
      obj.put("batteryCharging", batteryCharging)
    } else {
      obj.put("batteryCharging", JSONObject.NULL)
    }
    return obj.toString()
  }

  internal fun buildLocationBatchBody(
    deviceId: String,
    clientRecordId: String,
    latitude: Double,
    longitude: Double,
    accuracyMeters: Double,
    altitudeMeters: Double?,
    speedMps: Double?,
    batteryPercent: Int?,
    batteryCharging: Boolean?,
    source: String,
    recordedAtIso: String
  ): String {
    val safeSource = when (source) {
      "FOREGROUND", "BACKGROUND_FGS", "WORKMANAGER", "GEOFENCE" -> source
      else -> "WORKMANAGER"
    }
    val sample = JSONObject()
      .put("clientRecordId", clientRecordId)
      .put("deviceId", deviceId)
      .put("latitude", latitude.coerceIn(-90.0, 90.0))
      .put("longitude", longitude.coerceIn(-180.0, 180.0))
      .put("accuracyMeters", accuracyMeters.coerceAtLeast(0.0))
      .put("altitudeMeters", altitudeMeters ?: JSONObject.NULL)
      .put("speedMps", speedMps ?: JSONObject.NULL)
      .put("batteryPercent", batteryPercent?.coerceIn(0, 100) ?: JSONObject.NULL)
      .put("batteryCharging", batteryCharging ?: JSONObject.NULL)
      .put("source", safeSource)
      .put("recordedAt", recordedAtIso)

    return JSONObject()
      .put("records", JSONArray().put(sample))
      .toString()
  }

  internal fun buildScreenTimeSyncBody(
    deviceId: String,
    days: List<AggregatedDailyUsage>
  ): String {
    val daysArray = JSONArray()
    for (day in days.takeLast(14)) {
      val appsArray = JSONArray()
      for (app in day.apps) {
        val appObj = JSONObject()
          .put("packageName", app.packageName.take(255))
          .put("appLabel", app.appLabel.ifBlank { "Ứng dụng" }.take(120))
          .put("appCategory", app.appCategory.ifBlank { "OTHER" }.take(40))
          .put("foregroundMs", app.foregroundMs.coerceIn(0L, MAX_DAY_MS))
          .put("nighttimeMs", app.nighttimeMs.coerceIn(0L, MAX_DAY_MS))
        if (app.lastUsedAtMs != null) {
          appObj.put("lastUsedAt", Instant.ofEpochMilli(app.lastUsedAtMs).toString())
        } else {
          appObj.put("lastUsedAt", JSONObject.NULL)
        }
        appsArray.put(appObj)
      }

      val dayObj = JSONObject()
        .put("deviceId", deviceId)
        .put("localDate", day.localDate)
        .put("timezone", day.timezone.ifBlank { "Asia/Ho_Chi_Minh" }.take(64))
        .put("totalForegroundMs", day.totalForegroundMs.coerceIn(0L, MAX_DAY_MS))
        .put("appLaunchCount", day.appLaunchCount.coerceAtLeast(0))
        .put("telemetryStatus", day.telemetryStatus)
        .put("collectedAt", Instant.ofEpochMilli(day.collectedAtMs).toString())
        .put("postBedtimeUsageMs", day.postBedtimeUsageMs.coerceIn(0L, MAX_DAY_MS))
        .put("apps", appsArray)

      if (day.lastRecordedActivityAtMs != null) {
        dayObj.put("lastRecordedActivityAt", Instant.ofEpochMilli(day.lastRecordedActivityAtMs).toString())
      } else {
        dayObj.put("lastRecordedActivityAt", JSONObject.NULL)
      }
      if (!day.lastRecordedAppLabel.isNullOrBlank()) {
        dayObj.put("lastRecordedAppLabel", day.lastRecordedAppLabel.take(120))
      } else {
        dayObj.put("lastRecordedAppLabel", JSONObject.NULL)
      }
      daysArray.put(dayObj)
    }

    return JSONObject()
      .put("days", daysArray)
      .toString()
  }

  fun runSync(
    context: Context,
    force: Boolean = false,
    @Suppress("UNUSED_PARAMETER") reason: String = "periodic",
    locationSource: String = "WORKMANAGER"
  ): SyncOutcome {
    val appContext = context.applicationContext
    if (!NativeSyncAuthStore.hasValidAuth(appContext)) {
      return SyncOutcome.SKIPPED_UNAUTHENTICATED
    }

    val now = System.currentTimeMillis()
    val initialSnap = NativeSyncAuthStore.snapshot(appContext)
    if (!force && initialSnap.lastSyncAtMs > 0L && (now - initialSnap.lastSyncAtMs) < MIN_SYNC_INTERVAL_MS) {
      return SyncOutcome.THROTTLED
    }

    if (!syncInProgress.compareAndSet(false, true)) {
      return SyncOutcome.THROTTLED
    }

    return try {
      executeSyncCycle(appContext, force, now, locationSource)
    } finally {
      syncInProgress.set(false)
    }
  }

  private fun executeSyncCycle(
    context: Context,
    force: Boolean,
    now: Long,
    locationSource: String
  ): SyncOutcome {
    var snap = NativeSyncAuthStore.snapshot(context)
    var hadTransientError = false
    var uploadedAny = false
    var attemptedAnyUpload = false

    // 1. Refresh privacy settings & recover deviceId when missing
    when (val privacyRes = executeAuthenticated(context) { baseUrl, token ->
      Request.Builder()
        .url("$baseUrl/api/v1/privacy/settings")
        .header("Authorization", "Bearer $token")
        .header("ngrok-skip-browser-warning", "1")
        .get()
        .build()
    }) {
      is HttpCallResult.AuthRejected -> return SyncOutcome.AUTH_REJECTED
      is HttpCallResult.Ok -> {
        runCatching {
          val json = JSONObject(privacyRes.body)
          val remoteDeviceId = json.optString("deviceId", "").takeIf { it.isNotBlank() && it != "null" }
          val locEnabled = json.optBoolean("locationSharingEnabled", snap.locationSharingEnabled)
          val screenEnabled = json.optBoolean("screenTimeSharingEnabled", snap.screenTimeSharingEnabled)
          NativeSyncAuthStore.updateMetadata(
            context = context,
            deviceId = remoteDeviceId,
            locationSharingEnabled = locEnabled,
            screenTimeSharingEnabled = screenEnabled
          )
        }
        snap = NativeSyncAuthStore.snapshot(context)
      }
      is HttpCallResult.TransientError -> hadTransientError = true
      is HttpCallResult.ClientError -> Unit
    }

    // 2. Refresh sleep schedule if missing or older than 6 hours
    val scheduleStale = snap.expectedBedtime.isNullOrBlank() ||
      snap.expectedWakeTime.isNullOrBlank() ||
      snap.lastSleepScheduleFetchAtMs <= 0L ||
      (now - snap.lastSleepScheduleFetchAtMs) >= SLEEP_SCHEDULE_REFRESH_INTERVAL_MS

    if (scheduleStale) {
      when (val scheduleRes = executeAuthenticated(context) { baseUrl, token ->
        Request.Builder()
          .url("$baseUrl/api/v1/activity/sleep-schedule")
          .header("Authorization", "Bearer $token")
          .header("ngrok-skip-browser-warning", "1")
          .get()
          .build()
      }) {
        is HttpCallResult.AuthRejected -> return SyncOutcome.AUTH_REJECTED
        is HttpCallResult.Ok -> {
          runCatching {
            val json = JSONObject(scheduleRes.body)
            val bedtime = json.optString("expectedBedtime", "").takeIf { it.isNotBlank() && it != "null" }
            val wakeTime = json.optString("expectedWakeTime", "").takeIf { it.isNotBlank() && it != "null" }
            val tz = json.optString("timezone", "").takeIf { it.isNotBlank() && it != "null" }
            NativeSyncAuthStore.updateMetadata(
              context = context,
              expectedBedtime = bedtime,
              expectedWakeTime = wakeTime,
              timezone = tz
            )
            NativeSyncAuthStore.markSleepScheduleFetched(context, now)
          }
          snap = NativeSyncAuthStore.snapshot(context)
        }
        is HttpCallResult.TransientError -> hadTransientError = true
        is HttpCallResult.ClientError -> Unit
      }
    }

    // 3. Battery & Device Telemetry
    val battery = readBatterySnapshot(context)
    val installationId = snap.installationId
    if (!installationId.isNullOrBlank()) {
      attemptedAnyUpload = true
      val telemetryJson = buildTelemetryBody(installationId, battery.percent, battery.charging)
      when (executeAuthenticated(context) { baseUrl, token ->
        Request.Builder()
          .url("$baseUrl/api/v1/devices/telemetry")
          .header("Authorization", "Bearer $token")
          .header("ngrok-skip-browser-warning", "1")
          .put(telemetryJson.toRequestBody(JSON_MEDIA_TYPE))
          .build()
      }) {
        is HttpCallResult.AuthRejected -> return SyncOutcome.AUTH_REJECTED
        is HttpCallResult.Ok -> uploadedAny = true
        is HttpCallResult.TransientError -> hadTransientError = true
        is HttpCallResult.ClientError -> Unit
      }
    }

    val deviceId = snap.deviceId

    // 4. Screen Time & Nighttime Activity
    if (
      snap.screenTimeSharingEnabled &&
      !deviceId.isNullOrBlank() &&
      UsageAccessHelper.hasUsageAccessPermission(context)
    ) {
      val daysBack = resolveCollectionDaysBack(snap.lastScreenTimeSyncAtMs, now)
      val reports = collectUsageReports(
        context = context,
        daysBack = daysBack,
        endUtcMs = now,
        timezoneId = snap.timezone ?: ZoneId.systemDefault().id,
        expectedBedtime = snap.expectedBedtime,
        expectedWakeTime = snap.expectedWakeTime
      )
      if (reports.isNotEmpty()) {
        attemptedAnyUpload = true
        val screenTimeJson = buildScreenTimeSyncBody(deviceId, reports)
        when (executeAuthenticated(context) { baseUrl, token ->
          Request.Builder()
            .url("$baseUrl/api/v1/screen-time/sync")
            .header("Authorization", "Bearer $token")
            .header("ngrok-skip-browser-warning", "1")
            .post(screenTimeJson.toRequestBody(JSON_MEDIA_TYPE))
            .build()
        }) {
          is HttpCallResult.AuthRejected -> return SyncOutcome.AUTH_REJECTED
          is HttpCallResult.Ok -> {
            uploadedAny = true
            NativeSyncAuthStore.markScreenTimeSyncSuccess(context, now)
          }
          is HttpCallResult.TransientError -> hadTransientError = true
          is HttpCallResult.ClientError -> Unit
        }
      }
    }

    // 5. Location (foreground or background when permitted)
    if (snap.locationSharingEnabled && !deviceId.isNullOrBlank() && hasLocationPermissionForCurrentState(context)) {
      val location = acquireBestEffortLocation(context)
      if (location != null && isValidLocation(location)) {
        val fixTimeMs = if (location.time > 0L) location.time else now
        val shouldSkipDuplicate = !force &&
          snap.lastLocationFixTimeMs > 0L &&
          fixTimeMs <= snap.lastLocationFixTimeMs &&
          (now - snap.lastLocationSentAtMs) < LOCATION_DEDUPE_INTERVAL_MS

        if (!shouldSkipDuplicate) {
          attemptedAnyUpload = true
          val locJson = buildLocationBatchBody(
            deviceId = deviceId,
            clientRecordId = UUID.randomUUID().toString(),
            latitude = location.latitude,
            longitude = location.longitude,
            accuracyMeters = if (location.hasAccuracy()) location.accuracy.toDouble() else 15.0,
            altitudeMeters = if (location.hasAltitude()) location.altitude else null,
            speedMps = if (location.hasSpeed()) location.speed.toDouble() else null,
            batteryPercent = battery.percent,
            batteryCharging = battery.charging,
            source = locationSource,
            recordedAtIso = Instant.ofEpochMilli(fixTimeMs).toString()
          )
          when (executeAuthenticated(context) { baseUrl, token ->
            Request.Builder()
              .url("$baseUrl/api/v1/locations")
              .header("Authorization", "Bearer $token")
              .header("ngrok-skip-browser-warning", "1")
              .post(locJson.toRequestBody(JSON_MEDIA_TYPE))
              .build()
          }) {
            is HttpCallResult.AuthRejected -> return SyncOutcome.AUTH_REJECTED
            is HttpCallResult.Ok -> {
              uploadedAny = true
              NativeSyncAuthStore.markLocationSent(context, now, fixTimeMs)
            }
            is HttpCallResult.TransientError -> hadTransientError = true
            is HttpCallResult.ClientError -> Unit
          }
        }
      }
    }

    return when {
      uploadedAny -> {
        NativeSyncAuthStore.markSyncSuccess(context, now)
        SyncOutcome.SYNCED
      }
      hadTransientError -> SyncOutcome.TRANSIENT_FAILURE
      !attemptedAnyUpload -> {
        NativeSyncAuthStore.markSyncSuccess(context, now)
        SyncOutcome.SYNCED
      }
      else -> SyncOutcome.SYNCED
    }
  }

  private fun executeAuthenticated(
    context: Context,
    buildRequest: (apiBaseUrl: String, accessToken: String) -> Request
  ): HttpCallResult {
    val snap = NativeSyncAuthStore.snapshot(context)
    if (snap.sessionInvalidated || snap.apiBaseUrl.isBlank() || snap.accessToken.isBlank()) {
      return HttpCallResult.AuthRejected
    }

    val usedToken = snap.accessToken
    return try {
      val firstReq = buildRequest(snap.apiBaseUrl, usedToken)
      NativeSyncAuthStore.sharedHttpClient.newCall(firstReq).execute().use { resp ->
        if (resp.code == 401) {
          when (val refreshRes = NativeSyncAuthStore.refreshTokensLocked(
            context = context,
            failedAccessToken = usedToken
          )) {
            is NativeSyncAuthStore.RefreshOutcome.AuthRejected -> return HttpCallResult.AuthRejected
            is NativeSyncAuthStore.RefreshOutcome.TransientFailure -> return HttpCallResult.TransientError
            is NativeSyncAuthStore.RefreshOutcome.Success -> {
              val retryReq = buildRequest(snap.apiBaseUrl, refreshRes.accessToken)
              NativeSyncAuthStore.sharedHttpClient.newCall(retryReq).execute().use { retryResp ->
                mapResponse(retryResp)
              }
            }
          }
        } else {
          mapResponse(resp)
        }
      }
    } catch (_: Exception) {
      HttpCallResult.TransientError
    }
  }

  private fun mapResponse(resp: Response): HttpCallResult = when {
    resp.isSuccessful -> HttpCallResult.Ok(resp.code, resp.body?.string() ?: "")
    resp.code == 401 -> HttpCallResult.AuthRejected
    resp.code >= 500 || resp.code == 429 || resp.code == 408 -> HttpCallResult.TransientError
    else -> HttpCallResult.ClientError(resp.code)
  }

  private fun readBatterySnapshot(context: Context): BatterySnapshot {
    val batteryIntent = runCatching {
      context.registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED))
    }.getOrNull()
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
    return BatterySnapshot(percent, charging)
  }

  private fun collectUsageReports(
    context: Context,
    daysBack: Int,
    endUtcMs: Long,
    timezoneId: String,
    expectedBedtime: String?,
    expectedWakeTime: String?
  ): List<AggregatedDailyUsage> {
    return try {
      val usageStatsManager = context.getSystemService(Context.USAGE_STATS_SERVICE) as? UsageStatsManager
        ?: return emptyList()
      val safeDays = daysBack.coerceIn(1, 14)
      val startUtcMs = endUtcMs - (safeDays + 1L) * MAX_DAY_MS
      val rawEvents = mutableListOf<UsageEventRecord>()
      val query = usageStatsManager.queryEvents(startUtcMs, endUtcMs)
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
      UsageEventsAggregator.aggregate(
        events = rawEvents,
        startUtcMs = startUtcMs,
        endUtcMs = endUtcMs,
        timezoneId = timezoneId,
        expectedBedtime = expectedBedtime,
        expectedWakeTime = expectedWakeTime,
        metadataProvider = { pkg -> AppLabelResolver.resolveAppMetadata(context, pkg) }
      ).takeLast(safeDays)
    } catch (_: Exception) {
      emptyList()
    }
  }

  private fun hasLocationPermissionForCurrentState(context: Context): Boolean {
    val fineGranted = ContextCompat.checkSelfPermission(
      context,
      Manifest.permission.ACCESS_FINE_LOCATION
    ) == PackageManager.PERMISSION_GRANTED
    val coarseGranted = ContextCompat.checkSelfPermission(
      context,
      Manifest.permission.ACCESS_COARSE_LOCATION
    ) == PackageManager.PERMISSION_GRANTED
    if (!fineGranted && !coarseGranted) {
      return false
    }
    if (
      Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q &&
      !BedtimeAlarmHelper.isUserActivelyViewingApp(context)
    ) {
      val bgGranted = ContextCompat.checkSelfPermission(
        context,
        Manifest.permission.ACCESS_BACKGROUND_LOCATION
      ) == PackageManager.PERMISSION_GRANTED
      if (!bgGranted) {
        return false
      }
    }
    return true
  }

  @SuppressLint("MissingPermission")
  private fun acquireBestEffortLocation(context: Context): Location? {
    val fusedClient = runCatching { LocationServices.getFusedLocationProviderClient(context) }.getOrNull()
    if (fusedClient != null) {
      val cts = CancellationTokenSource()
      val fresh = try {
        Tasks.await(
          fusedClient.getCurrentLocation(Priority.PRIORITY_BALANCED_POWER_ACCURACY, cts.token),
          10,
          TimeUnit.SECONDS
        )
      } catch (_: Exception) {
        cts.cancel()
        null
      }
      if (fresh != null && isValidLocation(fresh)) {
        return fresh
      }

      val lastFused = try {
        Tasks.await(fusedClient.lastLocation, 5, TimeUnit.SECONDS)
      } catch (_: Exception) {
        null
      }
      if (lastFused != null && isValidLocation(lastFused)) {
        return lastFused
      }
    }

    val lm = context.getSystemService(Context.LOCATION_SERVICE) as? LocationManager ?: return null
    val candidates = listOf(
      LocationManager.GPS_PROVIDER,
      LocationManager.NETWORK_PROVIDER,
      LocationManager.PASSIVE_PROVIDER
    ).mapNotNull { provider ->
      runCatching { lm.getLastKnownLocation(provider) }.getOrNull()
    }.filter { isValidLocation(it) }

    return candidates.maxByOrNull { it.time }
  }

  private fun isValidLocation(location: Location): Boolean {
    val lat = location.latitude
    val lon = location.longitude
    if (!lat.isFinite() || !lon.isFinite()) return false
    if (lat < -90.0 || lat > 90.0 || lon < -180.0 || lon > 180.0) return false
    return !(lat == 0.0 && lon == 0.0)
  }
}
