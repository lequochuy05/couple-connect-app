package expo.modules.screentime

import android.content.Context
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONObject
import java.util.concurrent.TimeUnit

object NativeSyncAuthStore {

  const val PREFS_NAME = "couple_connect_sync_context"
  private const val LEGACY_ALERT_PREFS_NAME = "couple_connect_alert_service"
  private const val LEGACY_FCM_PREFS_NAME = "couple_connect_fcm"

  private const val KEY_API_BASE_URL = "api_base_url"
  private const val KEY_WS_BASE_URL = "ws_base_url"
  private const val KEY_ACCESS_TOKEN = "access_token"
  private const val KEY_REFRESH_TOKEN = "refresh_token"
  private const val KEY_DEVICE_ID = "device_id"
  private const val KEY_INSTALLATION_ID = "installation_id"
  private const val KEY_EXPECTED_BEDTIME = "expected_bedtime"
  private const val KEY_EXPECTED_WAKE_TIME = "expected_wake_time"
  private const val KEY_TIMEZONE = "timezone"
  private const val KEY_LOCATION_SHARING_ENABLED = "location_sharing_enabled"
  private const val KEY_SCREEN_TIME_SHARING_ENABLED = "screen_time_sharing_enabled"
  private const val KEY_LAST_SYNC_AT_MS = "last_sync_at_ms"
  private const val KEY_LAST_SCREEN_TIME_SYNC_AT_MS = "last_screen_time_sync_at_ms"
  private const val KEY_LAST_SLEEP_SCHEDULE_FETCH_AT_MS = "last_sleep_schedule_fetch_at_ms"
  private const val KEY_LAST_LOCATION_SENT_AT_MS = "last_location_sent_at_ms"
  private const val KEY_LAST_LOCATION_FIX_TIME_MS = "last_location_fix_time_ms"
  private const val KEY_SESSION_INVALIDATED = "session_invalidated"

  private val JSON_MEDIA_TYPE = "application/json; charset=utf-8".toMediaType()
  private val refreshLock = Any()

  val sharedHttpClient: OkHttpClient by lazy {
    OkHttpClient.Builder()
      .connectTimeout(15, TimeUnit.SECONDS)
      .readTimeout(20, TimeUnit.SECONDS)
      .writeTimeout(20, TimeUnit.SECONDS)
      .build()
  }

  sealed class RefreshOutcome {
    data class Success(val accessToken: String, val refreshToken: String) : RefreshOutcome()
    object AuthRejected : RefreshOutcome()
    object TransientFailure : RefreshOutcome()
  }

  enum class RefreshHttpClassification {
    SUCCESS,
    AUTH_REJECTED,
    TRANSIENT_FAILURE
  }

  data class SyncContextSnapshot(
    val apiBaseUrl: String,
    val wsBaseUrl: String,
    val accessToken: String,
    val refreshToken: String,
    val deviceId: String?,
    val installationId: String?,
    val expectedBedtime: String?,
    val expectedWakeTime: String?,
    val timezone: String?,
    val locationSharingEnabled: Boolean,
    val screenTimeSharingEnabled: Boolean,
    val lastSyncAtMs: Long,
    val lastScreenTimeSyncAtMs: Long,
    val lastSleepScheduleFetchAtMs: Long,
    val lastLocationSentAtMs: Long,
    val lastLocationFixTimeMs: Long,
    val sessionInvalidated: Boolean
  )

  internal fun classifyRefreshHttpStatus(code: Int): RefreshHttpClassification = when {
    code in 200..299 -> RefreshHttpClassification.SUCCESS
    code == 401 || code == 403 -> RefreshHttpClassification.AUTH_REJECTED
    else -> RefreshHttpClassification.TRANSIENT_FAILURE
  }

  internal fun shouldReuseStoredAccessToken(
    failedAccessToken: String?,
    storedAccessToken: String?,
    storedRefreshToken: String?
  ): Boolean {
    return !failedAccessToken.isNullOrBlank() &&
      !storedAccessToken.isNullOrBlank() &&
      storedAccessToken != failedAccessToken &&
      !storedRefreshToken.isNullOrBlank()
  }

  private fun prefs(context: Context) =
    context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

  private fun legacyAlertPrefs(context: Context) =
    context.applicationContext.getSharedPreferences(LEGACY_ALERT_PREFS_NAME, Context.MODE_PRIVATE)

  private fun legacyFcmPrefs(context: Context) =
    context.applicationContext.getSharedPreferences(LEGACY_FCM_PREFS_NAME, Context.MODE_PRIVATE)

  fun snapshot(context: Context): SyncContextSnapshot {
    val p = prefs(context)
    val alert = legacyAlertPrefs(context)
    val fcm = legacyFcmPrefs(context)

    val apiBaseUrl = p.getString(KEY_API_BASE_URL, null)?.takeIf { it.isNotBlank() }
      ?: alert.getString(KEY_API_BASE_URL, null)?.takeIf { it.isNotBlank() }
      ?: fcm.getString(KEY_API_BASE_URL, null)?.takeIf { it.isNotBlank() }
      ?: ""

    val wsBaseUrl = p.getString(KEY_WS_BASE_URL, null)?.takeIf { it.isNotBlank() }
      ?: alert.getString(KEY_WS_BASE_URL, null)?.takeIf { it.isNotBlank() }
      ?: ""

    val accessToken = p.getString(KEY_ACCESS_TOKEN, null)?.takeIf { it.isNotBlank() }
      ?: alert.getString(KEY_ACCESS_TOKEN, null)?.takeIf { it.isNotBlank() }
      ?: fcm.getString(KEY_ACCESS_TOKEN, null)?.takeIf { it.isNotBlank() }
      ?: ""

    val refreshToken = p.getString(KEY_REFRESH_TOKEN, null)?.takeIf { it.isNotBlank() }
      ?: alert.getString(KEY_REFRESH_TOKEN, null)?.takeIf { it.isNotBlank() }
      ?: ""

    val installationId = p.getString(KEY_INSTALLATION_ID, null)?.takeIf { it.isNotBlank() }
      ?: fcm.getString(KEY_INSTALLATION_ID, null)?.takeIf { it.isNotBlank() }

    return SyncContextSnapshot(
      apiBaseUrl = apiBaseUrl.trimEnd('/'),
      wsBaseUrl = wsBaseUrl,
      accessToken = accessToken,
      refreshToken = refreshToken,
      deviceId = p.getString(KEY_DEVICE_ID, null)?.takeIf { it.isNotBlank() },
      installationId = installationId,
      expectedBedtime = p.getString(KEY_EXPECTED_BEDTIME, null)?.takeIf { it.isNotBlank() },
      expectedWakeTime = p.getString(KEY_EXPECTED_WAKE_TIME, null)?.takeIf { it.isNotBlank() },
      timezone = p.getString(KEY_TIMEZONE, null)?.takeIf { it.isNotBlank() },
      locationSharingEnabled = p.getBoolean(KEY_LOCATION_SHARING_ENABLED, true),
      screenTimeSharingEnabled = p.getBoolean(KEY_SCREEN_TIME_SHARING_ENABLED, true),
      lastSyncAtMs = p.getLong(KEY_LAST_SYNC_AT_MS, 0L),
      lastScreenTimeSyncAtMs = p.getLong(KEY_LAST_SCREEN_TIME_SYNC_AT_MS, 0L),
      lastSleepScheduleFetchAtMs = p.getLong(KEY_LAST_SLEEP_SCHEDULE_FETCH_AT_MS, 0L),
      lastLocationSentAtMs = p.getLong(KEY_LAST_LOCATION_SENT_AT_MS, 0L),
      lastLocationFixTimeMs = p.getLong(KEY_LAST_LOCATION_FIX_TIME_MS, 0L),
      sessionInvalidated = p.getBoolean(KEY_SESSION_INVALIDATED, false)
    )
  }

  fun hasValidAuth(context: Context): Boolean {
    val snap = snapshot(context)
    return !snap.sessionInvalidated &&
      snap.apiBaseUrl.isNotBlank() &&
      snap.accessToken.isNotBlank() &&
      snap.refreshToken.isNotBlank()
  }

  fun getAccessToken(context: Context): String? =
    snapshot(context).accessToken.takeIf { it.isNotBlank() }

  fun getStoredTokensMap(context: Context): Map<String, String?> {
    val snap = snapshot(context)
    return mapOf(
      "accessToken" to snap.accessToken.takeIf { it.isNotBlank() },
      "refreshToken" to snap.refreshToken.takeIf { it.isNotBlank() }
    )
  }

  fun saveAuthTokens(
    context: Context,
    apiBaseUrl: String? = null,
    wsBaseUrl: String? = null,
    accessToken: String,
    refreshToken: String,
    commitSync: Boolean = false
  ) {
    val normalizedApi = apiBaseUrl?.trimEnd('/')?.takeIf { it.isNotBlank() }
    val normalizedWs = wsBaseUrl?.takeIf { it.isNotBlank() }

    val mainEditor = prefs(context).edit()
      .putString(KEY_ACCESS_TOKEN, accessToken)
      .putString(KEY_REFRESH_TOKEN, refreshToken)
      .putBoolean(KEY_SESSION_INVALIDATED, false)
    if (normalizedApi != null) mainEditor.putString(KEY_API_BASE_URL, normalizedApi)
    if (normalizedWs != null) mainEditor.putString(KEY_WS_BASE_URL, normalizedWs)
    if (commitSync) mainEditor.commit() else mainEditor.apply()

    val alertEditor = legacyAlertPrefs(context).edit()
      .putString(KEY_ACCESS_TOKEN, accessToken)
      .putString(KEY_REFRESH_TOKEN, refreshToken)
    if (normalizedApi != null) alertEditor.putString(KEY_API_BASE_URL, normalizedApi)
    if (normalizedWs != null) alertEditor.putString(KEY_WS_BASE_URL, normalizedWs)
    if (commitSync) alertEditor.commit() else alertEditor.apply()

    val fcmEditor = legacyFcmPrefs(context).edit()
      .putString(KEY_ACCESS_TOKEN, accessToken)
    if (normalizedApi != null) fcmEditor.putString(KEY_API_BASE_URL, normalizedApi)
    if (commitSync) fcmEditor.commit() else fcmEditor.apply()
  }

  fun updateMetadata(
    context: Context,
    apiBaseUrl: String? = null,
    wsBaseUrl: String? = null,
    deviceId: String? = null,
    installationId: String? = null,
    expectedBedtime: String? = null,
    expectedWakeTime: String? = null,
    timezone: String? = null,
    locationSharingEnabled: Boolean? = null,
    screenTimeSharingEnabled: Boolean? = null
  ) {
    val editor = prefs(context).edit()
    if (!apiBaseUrl.isNullOrBlank()) editor.putString(KEY_API_BASE_URL, apiBaseUrl.trimEnd('/'))
    if (!wsBaseUrl.isNullOrBlank()) editor.putString(KEY_WS_BASE_URL, wsBaseUrl)
    if (!deviceId.isNullOrBlank()) editor.putString(KEY_DEVICE_ID, deviceId)
    if (!installationId.isNullOrBlank()) editor.putString(KEY_INSTALLATION_ID, installationId)
    if (!expectedBedtime.isNullOrBlank()) editor.putString(KEY_EXPECTED_BEDTIME, expectedBedtime)
    if (!expectedWakeTime.isNullOrBlank()) editor.putString(KEY_EXPECTED_WAKE_TIME, expectedWakeTime)
    if (!timezone.isNullOrBlank()) editor.putString(KEY_TIMEZONE, timezone)
    if (locationSharingEnabled != null) editor.putBoolean(KEY_LOCATION_SHARING_ENABLED, locationSharingEnabled)
    if (screenTimeSharingEnabled != null) editor.putBoolean(KEY_SCREEN_TIME_SHARING_ENABLED, screenTimeSharingEnabled)
    editor.apply()

    if (!apiBaseUrl.isNullOrBlank() || !installationId.isNullOrBlank()) {
      val fcmEditor = legacyFcmPrefs(context).edit()
      if (!apiBaseUrl.isNullOrBlank()) fcmEditor.putString(KEY_API_BASE_URL, apiBaseUrl.trimEnd('/'))
      if (!installationId.isNullOrBlank()) fcmEditor.putString(KEY_INSTALLATION_ID, installationId)
      fcmEditor.apply()
    }
  }

  fun markSyncSuccess(context: Context, timestampMs: Long) {
    prefs(context).edit().putLong(KEY_LAST_SYNC_AT_MS, timestampMs).apply()
  }

  fun markScreenTimeSyncSuccess(context: Context, timestampMs: Long) {
    prefs(context).edit().putLong(KEY_LAST_SCREEN_TIME_SYNC_AT_MS, timestampMs).apply()
  }

  fun markSleepScheduleFetched(context: Context, timestampMs: Long) {
    prefs(context).edit().putLong(KEY_LAST_SLEEP_SCHEDULE_FETCH_AT_MS, timestampMs).apply()
  }

  fun markLocationSent(context: Context, sentAtMs: Long, fixTimeMs: Long) {
    prefs(context).edit()
      .putLong(KEY_LAST_LOCATION_SENT_AT_MS, sentAtMs)
      .putLong(KEY_LAST_LOCATION_FIX_TIME_MS, fixTimeMs)
      .apply()
  }

  fun clearTokensOnly(context: Context, markInvalidated: Boolean) {
    prefs(context).edit()
      .remove(KEY_ACCESS_TOKEN)
      .remove(KEY_REFRESH_TOKEN)
      .putBoolean(KEY_SESSION_INVALIDATED, markInvalidated)
      .commit()

    legacyAlertPrefs(context).edit()
      .remove(KEY_ACCESS_TOKEN)
      .remove(KEY_REFRESH_TOKEN)
      .commit()

    legacyFcmPrefs(context).edit()
      .remove(KEY_ACCESS_TOKEN)
      .commit()
  }

  fun clearAll(context: Context) {
    prefs(context).edit().clear().commit()
    legacyAlertPrefs(context).edit().clear().commit()
    legacyFcmPrefs(context).edit()
      .remove(KEY_API_BASE_URL)
      .remove(KEY_ACCESS_TOKEN)
      .commit()
  }

  fun refreshTokensLocked(
    context: Context,
    failedAccessToken: String? = null,
    fallbackRefreshToken: String? = null,
    fallbackApiBaseUrl: String? = null,
    httpClient: OkHttpClient = sharedHttpClient
  ): RefreshOutcome {
    synchronized(refreshLock) {
      val current = snapshot(context)
      if (
        !current.sessionInvalidated &&
        shouldReuseStoredAccessToken(failedAccessToken, current.accessToken, current.refreshToken)
      ) {
        return RefreshOutcome.Success(current.accessToken, current.refreshToken)
      }

      val activeRefresh = current.refreshToken.takeIf { it.isNotBlank() }
        ?: fallbackRefreshToken?.takeIf { it.isNotBlank() }
        ?: return RefreshOutcome.TransientFailure

      val activeApiBase = current.apiBaseUrl.takeIf { it.isNotBlank() }
        ?: fallbackApiBaseUrl?.trimEnd('/')?.takeIf { it.isNotBlank() }
        ?: return RefreshOutcome.TransientFailure

      return try {
        val payload = JSONObject().put("refreshToken", activeRefresh).toString()
        val req = Request.Builder()
          .url("$activeApiBase/api/v1/auth/refresh")
          .header("ngrok-skip-browser-warning", "1")
          .post(payload.toRequestBody(JSON_MEDIA_TYPE))
          .build()

        httpClient.newCall(req).execute().use { resp ->
          when (classifyRefreshHttpStatus(resp.code)) {
            RefreshHttpClassification.AUTH_REJECTED -> {
              clearTokensOnly(context, markInvalidated = true)
              RefreshOutcome.AuthRejected
            }

            RefreshHttpClassification.TRANSIENT_FAILURE -> RefreshOutcome.TransientFailure

            RefreshHttpClassification.SUCCESS -> {
              val bodyStr = resp.body?.string() ?: return RefreshOutcome.TransientFailure
              val json = JSONObject(bodyStr)
              val nextAccess = json.optString("accessToken", "")
              val nextRefresh = json.optString("refreshToken", "")
              if (nextAccess.isBlank() || nextRefresh.isBlank()) {
                return RefreshOutcome.TransientFailure
              }
              saveAuthTokens(
                context = context,
                apiBaseUrl = activeApiBase,
                wsBaseUrl = current.wsBaseUrl.takeIf { it.isNotBlank() },
                accessToken = nextAccess,
                refreshToken = nextRefresh,
                commitSync = true
              )
              RefreshOutcome.Success(nextAccess, nextRefresh)
            }
          }
        }
      } catch (_: Exception) {
        // Network error / timeout / DNS failure: keep stored tokens intact so sync can retry later
        RefreshOutcome.TransientFailure
      }
    }
  }
}
