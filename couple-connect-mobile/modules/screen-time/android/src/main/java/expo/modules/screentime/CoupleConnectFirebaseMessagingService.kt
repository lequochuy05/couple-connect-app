package expo.modules.screentime

import android.content.Context
import android.os.Handler
import android.os.Looper
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONObject
import java.util.concurrent.TimeUnit

class CoupleConnectFirebaseMessagingService : FirebaseMessagingService() {

  companion object {
    private const val PREFS_NAME = "couple_connect_fcm"
    private const val KEY_FCM_TOKEN = "fcm_token"
    private const val KEY_API_BASE_URL = "api_base_url"
    private const val KEY_ACCESS_TOKEN = "access_token"
    private const val KEY_INSTALLATION_ID = "installation_id"
    private val JSON_MEDIA_TYPE = "application/json; charset=utf-8".toMediaType()
    private val mainHandler = Handler(Looper.getMainLooper())

    @Volatile
    private var foregroundListener: ((Map<String, String>) -> Unit)? = null

    private val httpClient: OkHttpClient by lazy {
      OkHttpClient.Builder()
        .connectTimeout(12, TimeUnit.SECONDS)
        .readTimeout(12, TimeUnit.SECONDS)
        .build()
    }

    fun setForegroundListener(listener: ((Map<String, String>) -> Unit)?) {
      foregroundListener = listener
    }

    fun syncAuthContext(
      context: Context,
      apiBaseUrl: String,
      accessToken: String,
      installationId: String
    ) {
      val appContext = context.applicationContext
      appContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE).edit()
        .putString(KEY_API_BASE_URL, apiBaseUrl.trimEnd('/'))
        .putString(KEY_ACCESS_TOKEN, accessToken)
        .putString(KEY_INSTALLATION_ID, installationId)
        .apply()
    }

    fun clearAuthContext(context: Context) {
      context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE).edit()
        .remove(KEY_API_BASE_URL)
        .remove(KEY_ACCESS_TOKEN)
        .apply()
    }

    fun saveLatestToken(context: Context, token: String) {
      context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE).edit()
        .putString(KEY_FCM_TOKEN, token)
        .apply()
    }

    fun getStoredToken(context: Context): String? =
      context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        .getString(KEY_FCM_TOKEN, null)

    private fun pushTokenToBackendAsync(context: Context, token: String) {
      if (token.isBlank()) return
      val prefs = context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
      val snap = NativeSyncAuthStore.snapshot(context)
      val apiBaseUrl = (prefs.getString(KEY_API_BASE_URL, null) ?: snap.apiBaseUrl).trimEnd('/')
      val accessToken = prefs.getString(KEY_ACCESS_TOKEN, null)?.takeIf { it.isNotBlank() }
        ?: snap.accessToken.takeIf { it.isNotBlank() }
        ?: return
      val installationId = prefs.getString(KEY_INSTALLATION_ID, null)?.takeIf { it.isNotBlank() }
        ?: snap.installationId?.takeIf { it.isNotBlank() }
        ?: return
      if (apiBaseUrl.isBlank()) return

      Thread {
        try {
          val payload = JSONObject()
            .put("installationId", installationId)
            .put("fcmToken", token)
            .toString()
          val req = Request.Builder()
            .url("$apiBaseUrl/api/v1/devices/fcm-token")
            .header("Authorization", "Bearer $accessToken")
            .header("ngrok-skip-browser-warning", "1")
            .put(payload.toRequestBody(JSON_MEDIA_TYPE))
            .build()
          httpClient.newCall(req).execute().use { _ -> }
        } catch (_: Exception) {
          // Next foreground launch will also re-sync FCM token via registerCurrentDevice
        }
      }.start()
    }
  }

  override fun onNewToken(token: String) {
    super.onNewToken(token)
    saveLatestToken(applicationContext, token)
    pushTokenToBackendAsync(applicationContext, token)
  }

  override fun onMessageReceived(remoteMessage: RemoteMessage) {
    super.onMessageReceived(remoteMessage)
    val data = remoteMessage.data
    val type = data["type"] ?: "GENERAL"

    if (type == "SYNC_TELEMETRY_NOW") {
      val reason = data["reason"] ?: "fcm_wakeup"
      NativeBackgroundSyncScheduler.ensurePeriodicSyncScheduled(applicationContext)
      val outcome = NativeBackgroundSyncEngine.runSync(
        context = applicationContext,
        force = true,
        reason = reason,
        locationSource = "WORKMANAGER"
      )
      if (outcome == NativeBackgroundSyncEngine.SyncOutcome.TRANSIENT_FAILURE) {
        NativeBackgroundSyncScheduler.enqueueImmediateSync(
          context = applicationContext,
          reason = "fcm_retry",
          force = true
        )
      } else if (outcome == NativeBackgroundSyncEngine.SyncOutcome.AUTH_REJECTED) {
        NativeBackgroundSyncScheduler.cancelAll(applicationContext)
      }
      return
    }

    val notifId = data["notificationId"] ?: remoteMessage.messageId
    val title = (data["title"] ?: remoteMessage.notification?.title ?: "").trim()
    val body = (data["body"] ?: remoteMessage.notification?.body ?: "").trim()
    val createdAt = data["createdAt"] ?: ""

    val appActive = BedtimeAlarmHelper.isUserActivelyViewingApp(applicationContext)
    val listener = foregroundListener

    if (type == "BEDTIME_REMINDER" || type == "WAKEUP_CALL") {
      val isWakeUp = type == "WAKEUP_CALL"
      val soundKey = if (isWakeUp) "thuc_day" else "di_ngu"
      val durationMs = if (isWakeUp) 45_000L else 30_000L
      val safeTitle = title.ifBlank {
        if (isWakeUp) "Gọi dậy từ người thương ☀️" else "Nhắc đi ngủ từ người thương 🌙"
      }
      val safeBody = body.ifBlank {
        if (isWakeUp) "Dậy thôi nào! Trễ giờ rồi đó ☀️" else "Khuya rồi, tắt điện thoại nghỉ ngơi sớm nha! 🌙"
      }

      if (appActive && listener != null) {
        val eventMap = mapOf(
          "id" to (notifId ?: ""),
          "type" to type,
          "title" to safeTitle,
          "body" to safeBody,
          "createdAt" to createdAt
        )
        mainHandler.post { listener.invoke(eventMap) }
      } else {
        BedtimeAlarmHelper.triggerBackgroundOrLockscreenAlarm(
          context = applicationContext,
          notificationId = notifId,
          type = type,
          title = safeTitle,
          body = safeBody,
          durationMs = durationMs,
          soundKey = soundKey
        )
      }
      return
    }

    if (appActive && listener != null) {
      val eventMap = mapOf(
        "id" to (notifId ?: ""),
        "type" to type,
        "title" to title,
        "body" to body,
        "createdAt" to createdAt
      )
      mainHandler.post { listener.invoke(eventMap) }
    } else if (title.isNotBlank()) {
      when (type) {
        "LOVE_PING" -> {
          val safeBody = body.ifBlank { title }
          val soundKey = BedtimeAlarmHelper.resolveLovePingSoundKey(safeBody)
          BedtimeAlarmHelper.triggerBackgroundOrLockscreenAlarm(
            context = applicationContext,
            notificationId = notifId,
            type = type,
            title = title,
            body = safeBody,
            durationMs = BedtimeAlarmHelper.resolveLovePingDurationMs(soundKey),
            soundKey = soundKey
          )
        }

        "GEOFENCE_ENTER", "GEOFENCE_EXIT" -> {
          BedtimeAlarmHelper.showGeofenceHeadsUpNotification(
            context = applicationContext,
            notificationId = notifId,
            title = title,
            body = body.ifBlank { title }
          )
        }

        else -> {
          BedtimeAlarmHelper.showGeneralNotification(
            context = applicationContext,
            notificationId = notifId,
            title = title,
            body = body.ifBlank { title }
          )
        }
      }
    }
  }
}
