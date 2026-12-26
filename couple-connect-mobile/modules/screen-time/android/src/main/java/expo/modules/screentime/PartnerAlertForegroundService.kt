package expo.modules.screentime

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.Response
import okhttp3.WebSocket
import okhttp3.WebSocketListener
import org.json.JSONObject
import java.net.URLEncoder
import java.time.Instant
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

class PartnerAlertForegroundService : Service() {

  companion object {
    const val ACTION_START = "expo.modules.screentime.ACTION_START_ALERT_SERVICE"
    const val ACTION_STOP = "expo.modules.screentime.ACTION_STOP_ALERT_SERVICE"

    private const val EXTRA_API_BASE_URL = "apiBaseUrl"
    private const val EXTRA_WS_BASE_URL = "wsBaseUrl"
    private const val EXTRA_ACCESS_TOKEN = "accessToken"
    private const val EXTRA_REFRESH_TOKEN = "refreshToken"

    private const val PREFS_NAME = "couple_connect_alert_service"
    private const val KEY_API_BASE_URL = "api_base_url"
    private const val KEY_WS_BASE_URL = "ws_base_url"
    private const val KEY_ACCESS_TOKEN = "access_token"
    private const val KEY_REFRESH_TOKEN = "refresh_token"

    private const val SERVICE_CHANNEL_ID = "partner-alert-listener-v1"
    private const val SERVICE_NOTIFICATION_ID = 94020
    private const val SYNC_HEARTBEAT_INTERVAL_MS = 15L * 60_000L
    private val JSON_MEDIA_TYPE = "application/json; charset=utf-8".toMediaType()

    private val sharedHttpClient: OkHttpClient
      get() = NativeSyncAuthStore.sharedHttpClient

    fun start(
      context: Context,
      apiBaseUrl: String,
      wsBaseUrl: String,
      accessToken: String,
      refreshToken: String
    ): Boolean {
      if (wsBaseUrl.isBlank() || accessToken.isBlank()) {
        return false
      }
      val appContext = context.applicationContext
      val effectiveRefresh = refreshToken.ifBlank {
        NativeSyncAuthStore.snapshot(appContext).refreshToken
      }
      NativeSyncAuthStore.saveAuthTokens(
        context = appContext,
        apiBaseUrl = apiBaseUrl,
        wsBaseUrl = wsBaseUrl,
        accessToken = accessToken,
        refreshToken = effectiveRefresh
      )
      NativeBackgroundSyncScheduler.ensurePeriodicSyncScheduled(appContext)

      val intent = Intent(appContext, PartnerAlertForegroundService::class.java).apply {
        action = ACTION_START
        putExtra(EXTRA_API_BASE_URL, apiBaseUrl.trimEnd('/'))
        putExtra(EXTRA_WS_BASE_URL, wsBaseUrl)
        putExtra(EXTRA_ACCESS_TOKEN, accessToken)
        putExtra(EXTRA_REFRESH_TOKEN, effectiveRefresh)
      }

      return try {
        appContext.startForegroundService(intent)
        true
      } catch (_: Exception) {
        false
      }
    }

    fun startFromStoredCredentials(context: Context): Boolean {
      val appContext = context.applicationContext
      val snap = NativeSyncAuthStore.snapshot(appContext)
      if (snap.sessionInvalidated || snap.wsBaseUrl.isBlank() || snap.accessToken.isBlank()) {
        return false
      }
      return start(
        context = appContext,
        apiBaseUrl = snap.apiBaseUrl,
        wsBaseUrl = snap.wsBaseUrl,
        accessToken = snap.accessToken,
        refreshToken = snap.refreshToken
      )
    }

    fun stop(context: Context) {
      val appContext = context.applicationContext
      NativeSyncAuthStore.clearAll(appContext)
      NativeBackgroundSyncScheduler.cancelAll(appContext)
      try {
        val intent = Intent(appContext, PartnerAlertForegroundService::class.java).apply {
          action = ACTION_STOP
        }
        appContext.stopService(intent)
      } catch (_: Exception) {
        // Ignore stop errors if service is not running
      }
    }

    fun getStoredTokens(context: Context): Map<String, String?> =
      NativeSyncAuthStore.getStoredTokensMap(context)

    fun markNotificationReadAsync(context: Context, notificationId: String) {
      if (notificationId.isBlank()) return
      val appContext = context.applicationContext
      val snap = NativeSyncAuthStore.snapshot(appContext)
      val apiBaseUrl = snap.apiBaseUrl.trimEnd('/')
      val accessToken = snap.accessToken
      if (apiBaseUrl.isBlank() || accessToken.isBlank()) return

      Thread {
        try {
          val request = Request.Builder()
            .url("$apiBaseUrl/api/v1/notifications/$notificationId/read")
            .header("Authorization", "Bearer $accessToken")
            .header("ngrok-skip-browser-warning", "1")
            .patch("{}".toRequestBody(JSON_MEDIA_TYPE))
            .build()
          sharedHttpClient.newCall(request).execute().use { _ -> }
        } catch (_: Exception) {
          // Best-effort read receipt
        }
      }.start()
    }
  }

  private val mainHandler = Handler(Looper.getMainLooper())
  private val ioExecutor = Executors.newSingleThreadExecutor()
  private val wsClient: OkHttpClient by lazy {
    OkHttpClient.Builder()
      .pingInterval(20, TimeUnit.SECONDS)
      .connectTimeout(15, TimeUnit.SECONDS)
      .readTimeout(0, TimeUnit.MILLISECONDS)
      .build()
  }

  @Volatile
  private var apiBaseUrl: String = ""

  @Volatile
  private var wsBaseUrl: String = ""

  @Volatile
  private var accessToken: String = ""

  @Volatile
  private var refreshToken: String = ""

  @Volatile
  private var stoppedByUser = false

  @Volatile
  private var activeSocket: WebSocket? = null

  private var retryDelayMs = 2_000L
  private var consecutiveFailures = 0
  private var pingRunnable: Runnable? = null
  private var reconnectRunnable: Runnable? = null
  private var syncHeartbeatRunnable: Runnable? = null
  private var networkCallback: ConnectivityManager.NetworkCallback? = null

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onCreate() {
    super.onCreate()
    registerNetworkListener()
  }

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    if (intent?.action == ACTION_STOP) {
      stoppedByUser = true
      NativeSyncAuthStore.clearAll(applicationContext)
      NativeBackgroundSyncScheduler.cancelAll(applicationContext)
      closeSocketAndTimers()
      stopForegroundCompat()
      stopSelf()
      return START_NOT_STICKY
    }

    ensureForegroundNotification()
    stoppedByUser = false

    val snap = NativeSyncAuthStore.snapshot(applicationContext)
    val nextApi = intent?.getStringExtra(EXTRA_API_BASE_URL)?.takeIf { it.isNotBlank() } ?: snap.apiBaseUrl
    val nextWs = intent?.getStringExtra(EXTRA_WS_BASE_URL)?.takeIf { it.isNotBlank() } ?: snap.wsBaseUrl
    val nextAccess = intent?.getStringExtra(EXTRA_ACCESS_TOKEN)?.takeIf { it.isNotBlank() } ?: snap.accessToken
    val nextRefresh = intent?.getStringExtra(EXTRA_REFRESH_TOKEN)?.takeIf { it.isNotBlank() } ?: snap.refreshToken

    if (snap.sessionInvalidated || nextWs.isBlank() || nextAccess.isBlank()) {
      stopForegroundCompat()
      stopSelf()
      return START_NOT_STICKY
    }

    val credentialsChanged = nextWs != wsBaseUrl || nextAccess != accessToken
    apiBaseUrl = nextApi.trimEnd('/')
    wsBaseUrl = nextWs
    accessToken = nextAccess
    refreshToken = nextRefresh

    NativeBackgroundSyncScheduler.ensurePeriodicSyncScheduled(applicationContext)
    scheduleSyncHeartbeat()

    if (credentialsChanged || activeSocket == null) {
      retryDelayMs = 2_000L
      consecutiveFailures = 0
      connectWebSocket()
    }

    return START_STICKY
  }

  override fun onDestroy() {
    stoppedByUser = true
    unregisterNetworkListener()
    closeSocketAndTimers()
    ioExecutor.shutdownNow()
    super.onDestroy()
  }

  private fun ensureForegroundNotification() {
    val manager = getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
    if (manager != null) {
      val channel = NotificationChannel(
        SERVICE_CHANNEL_ID,
        "Kết nối thông báo nền",
        NotificationManager.IMPORTANCE_MIN
      ).apply {
        setSound(null, null)
        enableVibration(false)
        setShowBadge(false)
      }
      manager.createNotificationChannel(channel)
    }

    val launchIntent = packageManager.getLaunchIntentForPackage(packageName)?.apply {
      flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
    }
    val pendingIntent = launchIntent?.let {
      PendingIntent.getActivity(
        this,
        SERVICE_NOTIFICATION_ID,
        it,
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
      )
    }

    val smallIconRes = if (applicationInfo.icon != 0) {
      applicationInfo.icon
    } else {
      android.R.drawable.ic_lock_idle_alarm
    }

    val builder = Notification.Builder(this, SERVICE_CHANNEL_ID)
      .setSmallIcon(smallIconRes)
      .setContentTitle("Couple Connect")
      .setContentText("Đang đồng bộ nền & lắng nghe thông báo")
      .setOngoing(true)
      .setColor(0xFFDB2777.toInt())

    if (pendingIntent != null) {
      builder.setContentIntent(pendingIntent)
    }

    val notification = builder.build()
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
      startForeground(
        SERVICE_NOTIFICATION_ID,
        notification,
        ServiceInfo.FOREGROUND_SERVICE_TYPE_REMOTE_MESSAGING
      )
    } else {
      startForeground(SERVICE_NOTIFICATION_ID, notification)
    }
  }

  private fun stopForegroundCompat() {
    stopForeground(STOP_FOREGROUND_REMOVE)
  }

  private fun buildSocketUrl(base: String, token: String): String {
    val encodedToken = URLEncoder.encode(token, "UTF-8")
    val sep = if (base.contains("?")) "&" else "?"
    return "$base${sep}token=$encodedToken"
  }

  @Synchronized
  private fun connectWebSocket() {
    if (stoppedByUser || wsBaseUrl.isBlank() || accessToken.isBlank()) {
      return
    }
    clearTimers()
    activeSocket?.let { existing ->
      activeSocket = null
      try {
        existing.close(1000, "reconnecting")
      } catch (_: Exception) {
        // Ignore
      }
    }

    val request = Request.Builder()
      .url(buildSocketUrl(wsBaseUrl, accessToken))
      .header("ngrok-skip-browser-warning", "1")
      .build()

    var socketRef: WebSocket? = null
    socketRef = wsClient.newWebSocket(
      request,
      object : WebSocketListener() {
        override fun onOpen(webSocket: WebSocket, response: Response) {
          if (stoppedByUser || activeSocket !== socketRef) return
          retryDelayMs = 2_000L
          consecutiveFailures = 0
          schedulePingLoop(webSocket)
          runOnIo {
            catchUpRecentNotificationsSync()
            NativeBackgroundSyncEngine.runSync(
              context = applicationContext,
              force = false,
              reason = "fgs_ws_open",
              locationSource = "BACKGROUND_FGS"
            )
          }
        }

        override fun onMessage(webSocket: WebSocket, text: String) {
          if (stoppedByUser) return
          handleIncomingSocketText(text)
        }

        override fun onClosing(webSocket: WebSocket, code: Int, reason: String) {
          webSocket.close(1000, null)
        }

        override fun onClosed(webSocket: WebSocket, code: Int, reason: String) {
          handleSocketDisconnect(socketRef, code == 1008 || code == 4401)
        }

        override fun onFailure(webSocket: WebSocket, t: Throwable, response: Response?) {
          val authRejected = response?.code == 401 || response?.code == 403
          handleSocketDisconnect(socketRef, authRejected)
        }
      }
    )
    activeSocket = socketRef
  }

  private fun handleSocketDisconnect(failedSocket: WebSocket?, likelyAuthError: Boolean) {
    if (activeSocket !== failedSocket) {
      return
    }
    activeSocket = null
    clearPingTimer()
    if (stoppedByUser) {
      return
    }
    consecutiveFailures += 1
    if (likelyAuthError || consecutiveFailures >= 2) {
      val failedToken = accessToken
      runOnIo {
        when (refreshTokensWithStore(failedToken)) {
          is NativeSyncAuthStore.RefreshOutcome.AuthRejected -> {
            stoppedByUser = true
            NativeBackgroundSyncScheduler.cancelAll(applicationContext)
            mainHandler.post {
              closeSocketAndTimers()
              stopForegroundCompat()
              stopSelf()
            }
          }
          is NativeSyncAuthStore.RefreshOutcome.Success,
          is NativeSyncAuthStore.RefreshOutcome.TransientFailure -> {
            scheduleReconnect()
          }
        }
      }
    } else {
      scheduleReconnect()
    }
  }

  private fun runOnIo(task: () -> Unit) {
    if (stoppedByUser || ioExecutor.isShutdown) {
      return
    }
    try {
      ioExecutor.execute(task)
    } catch (_: Exception) {
      // Executor shut down during service teardown
    }
  }

  private fun schedulePingLoop(socket: WebSocket) {
    clearPingTimer()
    val task = object : Runnable {
      override fun run() {
        if (stoppedByUser || activeSocket !== socket) return
        socket.send("PING")
        mainHandler.postDelayed(this, 25_000L)
      }
    }
    pingRunnable = task
    mainHandler.postDelayed(task, 25_000L)
  }

  private fun scheduleReconnect() {
    if (stoppedByUser || reconnectRunnable != null) {
      return
    }
    val delay = retryDelayMs
    retryDelayMs = (retryDelayMs * 2).coerceAtMost(15_000L)
    val task = Runnable {
      reconnectRunnable = null
      connectWebSocket()
    }
    reconnectRunnable = task
    mainHandler.postDelayed(task, delay)
  }

  private fun scheduleSyncHeartbeat() {
    clearSyncHeartbeatTimer()
    val task = object : Runnable {
      override fun run() {
        if (stoppedByUser) return
        runOnIo {
          val outcome = NativeBackgroundSyncEngine.runSync(
            context = applicationContext,
            force = false,
            reason = "fgs_heartbeat",
            locationSource = "BACKGROUND_FGS"
          )
          if (outcome == NativeBackgroundSyncEngine.SyncOutcome.AUTH_REJECTED) {
            stoppedByUser = true
            NativeBackgroundSyncScheduler.cancelAll(applicationContext)
            mainHandler.post {
              closeSocketAndTimers()
              stopForegroundCompat()
              stopSelf()
            }
          }
        }
        mainHandler.postDelayed(this, SYNC_HEARTBEAT_INTERVAL_MS)
      }
    }
    syncHeartbeatRunnable = task
    mainHandler.postDelayed(task, SYNC_HEARTBEAT_INTERVAL_MS)
  }

  private fun clearSyncHeartbeatTimer() {
    syncHeartbeatRunnable?.let { mainHandler.removeCallbacks(it) }
    syncHeartbeatRunnable = null
  }

  private fun clearPingTimer() {
    pingRunnable?.let { mainHandler.removeCallbacks(it) }
    pingRunnable = null
  }

  private fun clearTimers() {
    clearPingTimer()
    reconnectRunnable?.let { mainHandler.removeCallbacks(it) }
    reconnectRunnable = null
  }

  private fun closeSocketAndTimers() {
    clearTimers()
    clearSyncHeartbeatTimer()
    activeSocket?.let { socket ->
      activeSocket = null
      try {
        socket.close(1000, "service_stopped")
      } catch (_: Exception) {
        // Ignore
      }
    }
  }

  private fun handleIncomingSocketText(raw: String) {
    if (raw.isBlank() || raw == "PONG") return
    try {
      val root = JSONObject(raw)
      when (root.optString("type")) {
        "PARTNER_NOTIFICATION" -> {
          val notif = root.optJSONObject("notification") ?: return
          dispatchAlertIfNeeded(
            id = notif.optString("id", ""),
            type = notif.optString("type", ""),
            title = notif.optString("title", ""),
            body = notif.optString("body", "")
          )
        }
        "SYNC_TELEMETRY_REQUEST" -> {
          val reqObj = root.optJSONObject("request")
          val reason = reqObj?.optString("reason", "ws_sync_request") ?: "ws_sync_request"
          runOnIo {
            NativeBackgroundSyncEngine.runSync(
              context = applicationContext,
              force = true,
              reason = reason,
              locationSource = "BACKGROUND_FGS"
            )
          }
        }
      }
    } catch (_: Exception) {
      // Ignore malformed payloads
    }
  }

  private fun dispatchAlertIfNeeded(id: String, type: String, title: String, body: String) {
    if (BedtimeAlarmHelper.isUserActivelyViewingApp(applicationContext)) {
      return
    }
    when (type) {
      "BEDTIME_REMINDER", "WAKEUP_CALL" -> {
        val isWakeUp = type == "WAKEUP_CALL"
        val soundKey = if (isWakeUp) "thuc_day" else "di_ngu"
        val durationMs = if (isWakeUp) 45_000L else 30_000L
        val safeTitle = title.ifBlank {
          if (isWakeUp) "Gọi dậy từ người thương ☀️" else "Nhắc đi ngủ từ người thương 🌙"
        }
        val safeBody = body.ifBlank {
          if (isWakeUp) "Dậy thôi nào! Trễ giờ rồi đó ☀️" else "Khuya rồi, tắt điện thoại nghỉ ngơi sớm nha! 🌙"
        }

        BedtimeAlarmHelper.triggerBackgroundOrLockscreenAlarm(
          context = applicationContext,
          notificationId = id.ifBlank { null },
          type = type,
          title = safeTitle,
          body = safeBody,
          durationMs = durationMs,
          soundKey = soundKey
        )
      }

      "LOVE_PING" -> {
        val safeTitle = title.ifBlank { "Nhắn iu từ người thương 💕" }
        val safeBody = body.ifBlank { "Nhớ cục kít" }
        val soundKey = BedtimeAlarmHelper.resolveLovePingSoundKey(safeBody)
        BedtimeAlarmHelper.triggerBackgroundOrLockscreenAlarm(
          context = applicationContext,
          notificationId = id.ifBlank { null },
          type = type,
          title = safeTitle,
          body = safeBody,
          durationMs = BedtimeAlarmHelper.resolveLovePingDurationMs(soundKey),
          soundKey = soundKey
        )
      }

      "GEOFENCE_ENTER", "GEOFENCE_EXIT" -> {
        val safeTitle = title.ifBlank { "Cập nhật Vùng an toàn 📍" }
        val safeBody = body.ifBlank { safeTitle }
        BedtimeAlarmHelper.showGeofenceHeadsUpNotification(
          context = applicationContext,
          notificationId = id.ifBlank { null },
          title = safeTitle,
          body = safeBody
        )
      }
    }
  }

  private fun refreshTokensWithStore(failedAccessToken: String?): NativeSyncAuthStore.RefreshOutcome {
    val outcome = NativeSyncAuthStore.refreshTokensLocked(
      context = applicationContext,
      failedAccessToken = failedAccessToken,
      fallbackRefreshToken = refreshToken,
      fallbackApiBaseUrl = apiBaseUrl
    )
    if (outcome is NativeSyncAuthStore.RefreshOutcome.Success) {
      accessToken = outcome.accessToken
      refreshToken = outcome.refreshToken
    }
    return outcome
  }

  private fun refreshTokensSync(): Boolean =
    refreshTokensWithStore(accessToken) is NativeSyncAuthStore.RefreshOutcome.Success

  private fun catchUpRecentNotificationsSync() {
    if (stoppedByUser || apiBaseUrl.isBlank() || accessToken.isBlank()) {
      return
    }
    try {
      val fetch = { token: String ->
        val req = Request.Builder()
          .url("$apiBaseUrl/api/v1/notifications?page=0&size=5")
          .header("Authorization", "Bearer $token")
          .header("ngrok-skip-browser-warning", "1")
          .get()
          .build()
        sharedHttpClient.newCall(req).execute()
      }

      fetch(accessToken).use { resp ->
        if (resp.code == 401 && refreshTokensSync()) {
          fetch(accessToken).use { retryResp ->
            processCatchUpResponse(retryResp)
          }
          return
        }
        processCatchUpResponse(resp)
      }
    } catch (_: Exception) {
      // Non-fatal; WebSocket stays active
    }
  }

  private fun processCatchUpResponse(resp: Response) {
    if (!resp.isSuccessful) return
    val bodyStr = resp.body?.string() ?: return
    val json = JSONObject(bodyStr)
    val items = json.optJSONArray("items") ?: return
    val cutoffMs = System.currentTimeMillis() - 180_000L

    for (i in 0 until items.length()) {
      val item = items.optJSONObject(i) ?: continue
      if (item.optBoolean("read", true)) continue
      val type = item.optString("type", "")
      if (
        type != "BEDTIME_REMINDER" &&
        type != "WAKEUP_CALL" &&
        type != "LOVE_PING" &&
        type != "GEOFENCE_ENTER" &&
        type != "GEOFENCE_EXIT"
      ) continue
      val createdAt = item.optString("createdAt", "")
      val createdMs = runCatching { Instant.parse(createdAt).toEpochMilli() }.getOrNull() ?: continue
      if (createdMs < cutoffMs) continue

      dispatchAlertIfNeeded(
        id = item.optString("id", ""),
        type = type,
        title = item.optString("title", ""),
        body = item.optString("body", "")
      )
    }
  }

  private fun registerNetworkListener() {
    val cm = getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager ?: return
    val callback = object : ConnectivityManager.NetworkCallback() {
      override fun onAvailable(network: Network) {
        if (stoppedByUser) return
        val caps = cm.getNetworkCapabilities(network) ?: return
        if (caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)) {
          mainHandler.post {
            if (!stoppedByUser && activeSocket == null) {
              retryDelayMs = 2_000L
              connectWebSocket()
            }
          }
        }
      }
    }
    networkCallback = callback
    try {
      cm.registerDefaultNetworkCallback(callback)
    } catch (_: Exception) {
      networkCallback = null
    }
  }

  private fun unregisterNetworkListener() {
    val cb = networkCallback ?: return
    networkCallback = null
    val cm = getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager ?: return
    try {
      cm.unregisterNetworkCallback(cb)
    } catch (_: Exception) {
      // Ignore
    }
  }
}
