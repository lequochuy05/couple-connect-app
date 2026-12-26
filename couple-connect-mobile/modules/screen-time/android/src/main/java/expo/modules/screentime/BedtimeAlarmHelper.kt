package expo.modules.screentime

import android.app.ActivityManager
import android.app.KeyguardManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.ContentResolver
import android.content.Context
import android.content.Intent
import android.media.AudioAttributes
import android.media.AudioManager
import android.media.MediaPlayer
import android.media.RingtoneManager
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.PowerManager
import android.os.VibrationAttributes
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager

object BedtimeAlarmHelper {

  const val BEDTIME_ALARM_CHANNEL_ID = "bedtime-reminders-di-ngu-v4"
  const val WAKEUP_ALARM_CHANNEL_ID = "wakeup-calls-thuc-day-v2"
  const val LOVE_PING_ALARM_CHANNEL_ID = "love-ping-voice-v2"
  const val ALERT_HEADSUP_CHANNEL_ID = "partner-alarm-headsup-v5"
  private val LEGACY_CHANNEL_IDS = listOf(
    "bedtime-reminders-di-ngu-v3",
    "wakeup-calls-thuc-day-v1",
    "love-ping-voice-v1",
    "partner-alarm-headsup-v4"
  )
  const val GENERAL_NOTIFICATION_CHANNEL_ID = "partner-general-v1"
  const val LOVE_PING_CHANNEL_ID = "couple-love-pings-v1"
  const val GEOFENCE_ALERT_CHANNEL_ID = "partner-geofence-alerts-v1"
  private const val BEDTIME_NOTIFICATION_ID = 94021
  private const val WAKEUP_NOTIFICATION_ID = 94022
  private const val LOVE_PING_NOTIFICATION_ID = 94023
  private const val GENERAL_NOTIFICATION_BASE_ID = 94100
  private const val LOVE_PING_NOTIFICATION_BASE_ID = 94200
  private const val GEOFENCE_NOTIFICATION_BASE_ID = 94300
  private const val MAX_SEEN_IDS = 200
  private val ALARM_VIBRATION_TIMINGS = longArrayOf(0, 750, 220, 750, 220, 1000, 300)
  private val ALARM_VIBRATION_AMPLITUDES = intArrayOf(0, 255, 0, 255, 0, 255, 0)
  private val HEARTBEAT_VIBRATION = longArrayOf(0, 70, 90, 120)

  private val LOVE_PING_SOUND_KEYS = setOf(
    "ping_cho_can_cai",
    "ping_cuc_dang",
    "ping_cuc_kit_thui",
    "ping_dang_lam_gi",
    "ping_e_thuong_a",
    "ping_moaz_ly",
    "ping_moaz_huy",
    "ping_hun_cai_nho",
    "ping_nho_cuc_kit",
    "ping_nho_hon_thuong",
    "ping_do_iu_oi",
    "ping_e_ngu_ngon",
    "ping_love_kit_thui",
    "ping_love_cuc_dang",
    "ping_sao_sang",
    "ping_tung_tin",
    "ping_xuan_den"
  )

  private val mainHandler: Handler by lazy { Handler(Looper.getMainLooper()) }
  private val seenLock = Any()
  private val seenNotificationIds = LinkedHashSet<String>()
  private var mediaPlayer: MediaPlayer? = null
  private var activeVibrator: Vibrator? = null
  private var autoStopRunnable: Runnable? = null

  fun resolveLovePingDurationMs(soundKey: String): Long =
    if (soundKey == "ping_xuan_den") 28_000L else 20_000L

  fun resolveLovePingSoundKey(body: String?): String {
    val normalized = body?.trim()?.lowercase() ?: ""
    return when {
      normalized.contains("love cục dàng") -> "ping_love_cuc_dang"
      normalized.contains("love kít thúi") -> "ping_love_kit_thui"
      normalized.contains("cho cắn cái") -> "ping_cho_can_cai"
      normalized.contains("cục dàng") -> "ping_cuc_dang"
      normalized.contains("cục kít thúi") -> "ping_cuc_kit_thui"
      normalized.contains("đang làm gì") -> "ping_dang_lam_gi"
      normalized.contains("em thương anh") -> "ping_e_thuong_a"
      normalized.contains("congchuaa") || normalized.contains("moaz (ly)") -> "ping_moaz_ly"
      normalized.contains("nô tài") || normalized.contains("moaz (huy)") -> "ping_moaz_huy"
      normalized.contains("hun cái") -> "ping_hun_cai_nho"
      normalized.contains("nhớ cục kít") -> "ping_nho_cuc_kit"
      normalized.contains("nhớ hòn thựn") || normalized.contains("hòn thương") -> "ping_nho_hon_thuong"
      normalized.contains("dợ ơi") -> "ping_do_iu_oi"
      normalized.contains("ngủ ngon") -> "ping_e_ngu_ngon"
      normalized.contains("sao sáng") -> "ping_sao_sang"
      normalized.contains("tùng tìn") -> "ping_tung_tin"
      normalized.contains("xuân đã đến") -> "ping_xuan_den"
      else -> "ping_nho_cuc_kit"
    }
  }

  private fun normalizeSoundKey(soundKey: String?): String {
    if (soundKey == "thuc_day" || soundKey == "di_ngu") {
      return soundKey
    }
    if (soundKey != null && soundKey in LOVE_PING_SOUND_KEYS) {
      return soundKey
    }
    return "di_ngu"
  }

  private fun channelIdFor(soundKey: String?): String {
    val key = normalizeSoundKey(soundKey)
    return when {
      key == "thuc_day" -> WAKEUP_ALARM_CHANNEL_ID
      key in LOVE_PING_SOUND_KEYS -> LOVE_PING_ALARM_CHANNEL_ID
      else -> BEDTIME_ALARM_CHANNEL_ID
    }
  }

  private fun channelNameFor(soundKey: String?): String {
    val key = normalizeSoundKey(soundKey)
    return when {
      key == "thuc_day" -> "Gọi dậy (Chuông to & Rung)"
      key in LOVE_PING_SOUND_KEYS -> "Nhắn iu 1 chạm (Voice & Rung)"
      else -> "Nhắc nhở đi ngủ (Chuông to & Rung)"
    }
  }

  private fun notificationIdFor(soundKey: String?): Int {
    val key = normalizeSoundKey(soundKey)
    return when {
      key == "thuc_day" -> WAKEUP_NOTIFICATION_ID
      key in LOVE_PING_SOUND_KEYS -> LOVE_PING_NOTIFICATION_ID
      else -> BEDTIME_NOTIFICATION_ID
    }
  }

  internal data class PlaybackPolicy(
    val allowAudio: Boolean,
    val allowVibration: Boolean
  )

  internal fun evaluatePlaybackPolicy(
    ringerMode: Int,
    mediaVolume: Int,
    ringVolume: Int,
    notificationVolume: Int,
    interruptionFilter: Int
  ): PlaybackPolicy {
    if (interruptionFilter == NotificationManager.INTERRUPTION_FILTER_NONE ||
      interruptionFilter == NotificationManager.INTERRUPTION_FILTER_ALARMS
    ) {
      return PlaybackPolicy(allowAudio = false, allowVibration = false)
    }
    return when (ringerMode) {
      AudioManager.RINGER_MODE_SILENT -> PlaybackPolicy(allowAudio = false, allowVibration = false)
      AudioManager.RINGER_MODE_VIBRATE -> PlaybackPolicy(allowAudio = false, allowVibration = true)
      AudioManager.RINGER_MODE_NORMAL -> {
        if (mediaVolume <= 0 || (ringVolume <= 0 && notificationVolume <= 0)) {
          PlaybackPolicy(allowAudio = false, allowVibration = false)
        } else {
          PlaybackPolicy(allowAudio = true, allowVibration = true)
        }
      }
      else -> PlaybackPolicy(allowAudio = false, allowVibration = false)
    }
  }

  private fun resolvePlaybackPolicy(context: Context): PlaybackPolicy {
    val appContext = context.applicationContext
    val audioManager = appContext.getSystemService(Context.AUDIO_SERVICE) as? AudioManager
      ?: return PlaybackPolicy(allowAudio = false, allowVibration = false)
    val notifManager = appContext.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
    val ringerMode = audioManager.ringerMode
    val mediaVol = audioManager.getStreamVolume(AudioManager.STREAM_MUSIC)
    val ringVol = audioManager.getStreamVolume(AudioManager.STREAM_RING)
    val notifVol = audioManager.getStreamVolume(AudioManager.STREAM_NOTIFICATION)
    val filter = notifManager?.currentInterruptionFilter ?: NotificationManager.INTERRUPTION_FILTER_ALL
    return evaluatePlaybackPolicy(ringerMode, mediaVol, ringVol, notifVol, filter)
  }

  private fun voiceMediaAudioAttributes(): AudioAttributes =
    AudioAttributes.Builder()
      .setUsage(AudioAttributes.USAGE_MEDIA)
      .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
      .build()

  private fun notificationAudioAttributes(): AudioAttributes =
    AudioAttributes.Builder()
      .setUsage(AudioAttributes.USAGE_NOTIFICATION)
      .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
      .build()

  private fun deleteLegacyChannels(manager: NotificationManager) {
    for (oldId in LEGACY_CHANNEL_IDS) {
      runCatching { manager.deleteNotificationChannel(oldId) }
    }
  }

  fun markNotificationSeenIfNew(notificationId: String?): Boolean {
    if (notificationId.isNullOrBlank()) {
      return true
    }
    synchronized(seenLock) {
      if (seenNotificationIds.contains(notificationId)) {
        return false
      }
      seenNotificationIds.add(notificationId)
      if (seenNotificationIds.size > MAX_SEEN_IDS) {
        val oldest = seenNotificationIds.iterator()
        if (oldest.hasNext()) {
          oldest.next()
          oldest.remove()
        }
      }
      return true
    }
  }

  fun isUserActivelyViewingApp(context: Context): Boolean {
    val appContext = context.applicationContext
    val powerManager = appContext.getSystemService(Context.POWER_SERVICE) as? PowerManager
    if (powerManager != null && !powerManager.isInteractive) {
      return false
    }
    val keyguardManager = appContext.getSystemService(Context.KEYGUARD_SERVICE) as? KeyguardManager
    if (keyguardManager != null && keyguardManager.isKeyguardLocked) {
      return false
    }
    val activityManager = appContext.getSystemService(Context.ACTIVITY_SERVICE) as? ActivityManager
      ?: return false
    val myPackage = appContext.packageName
    return activityManager.runningAppProcesses?.any { proc ->
      proc.processName == myPackage &&
        proc.importance == ActivityManager.RunningAppProcessInfo.IMPORTANCE_FOREGROUND
    } == true
  }

  @Suppress("DEPRECATION")
  fun wakeScreenBriefly(context: Context) {
    try {
      val powerManager = context.applicationContext.getSystemService(Context.POWER_SERVICE) as? PowerManager
        ?: return
      if (!powerManager.isInteractive) {
        val wakeLock = powerManager.newWakeLock(
          PowerManager.SCREEN_BRIGHT_WAKE_LOCK or
            PowerManager.ACQUIRE_CAUSES_WAKEUP or
            PowerManager.ON_AFTER_RELEASE,
          "coupleconnect:PartnerAlarmWakeLock"
        )
        wakeLock.acquire(8_000L)
      }
    } catch (_: Exception) {
      // Ignore if OEM blocks wake lock acquisition
    }
  }

  fun resolveSoundUri(context: Context, soundKey: String? = "di_ngu"): Uri {
    val resName = normalizeSoundKey(soundKey)
    val resId = context.resources.getIdentifier(resName, "raw", context.packageName)
    if (resId != 0) {
      return Uri.parse(
        "${ContentResolver.SCHEME_ANDROID_RESOURCE}://${context.packageName}/raw/$resName"
      )
    }
    return RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM)
      ?: RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE)
      ?: RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION)
  }

  fun ensureAlarmChannel(
    context: Context,
    manager: NotificationManager,
    soundKey: String? = "di_ngu"
  ) {
    deleteLegacyChannels(manager)
    val soundUri = resolveSoundUri(context, soundKey)
    val channel = NotificationChannel(
      channelIdFor(soundKey),
      channelNameFor(soundKey),
      NotificationManager.IMPORTANCE_HIGH
    ).apply {
      setSound(soundUri, notificationAudioAttributes())
      enableVibration(true)
      vibrationPattern = ALARM_VIBRATION_TIMINGS
      enableLights(true)
      lightColor = 0xFFDB2777.toInt()
      setBypassDnd(false)
      lockscreenVisibility = Notification.VISIBILITY_PUBLIC
    }
    manager.createNotificationChannel(channel)
  }

  fun ensureHeadsUpChannel(manager: NotificationManager) {
    deleteLegacyChannels(manager)
    val channel = NotificationChannel(
      ALERT_HEADSUP_CHANNEL_ID,
      "Nhắc nhở đi ngủ & Voice (Nổi & Màn hình khóa)",
      NotificationManager.IMPORTANCE_HIGH
    ).apply {
      setSound(null, null)
      enableVibration(false)
      enableLights(true)
      lightColor = 0xFFDB2777.toInt()
      setBypassDnd(false)
      lockscreenVisibility = Notification.VISIBILITY_PUBLIC
    }
    manager.createNotificationChannel(channel)
  }

  @Synchronized
  fun startAlarm(
    context: Context,
    durationMs: Long = 30_000L,
    soundKey: String? = "di_ngu"
  ): Boolean {
    val appContext = context.applicationContext
    stopAlarm(appContext)
    val safeDurationMs = durationMs.coerceIn(3_000L, 60_000L)
    val policy = resolvePlaybackPolicy(appContext)

    if (!policy.allowAudio && !policy.allowVibration) {
      // Intentionally muted to honor phone Silent / DND / zero volume settings.
      return true
    }

    var audioStarted = false
    if (policy.allowAudio) {
      try {
        val soundUri = resolveSoundUri(appContext, soundKey)
        val player = MediaPlayer().apply {
          setAudioAttributes(voiceMediaAudioAttributes())
          setDataSource(appContext, soundUri)
          isLooping = true
          setVolume(1.0f, 1.0f)
          prepare()
          start()
        }
        mediaPlayer = player
        audioStarted = true
      } catch (_: Exception) {
        mediaPlayer?.release()
        mediaPlayer = null
      }
    }

    var vibrationStarted = false
    if (policy.allowVibration) {
      try {
        val vibrator = resolveVibrator(appContext)
        if (vibrator != null && vibrator.hasVibrator()) {
          val effect = if (vibrator.hasAmplitudeControl()) {
            VibrationEffect.createWaveform(ALARM_VIBRATION_TIMINGS, ALARM_VIBRATION_AMPLITUDES, 0)
          } else {
            VibrationEffect.createWaveform(ALARM_VIBRATION_TIMINGS, 0)
          }
          if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            val vibAttrs = VibrationAttributes.Builder()
              .setUsage(VibrationAttributes.USAGE_NOTIFICATION)
              .build()
            vibrator.vibrate(effect, vibAttrs)
          } else {
            @Suppress("DEPRECATION")
            vibrator.vibrate(effect, notificationAudioAttributes())
          }
          activeVibrator = vibrator
          vibrationStarted = true
        }
      } catch (_: Exception) {
        activeVibrator = null
      }
    }

    if (audioStarted || vibrationStarted) {
      val stopTask = Runnable { stopAlarm(appContext) }
      autoStopRunnable = stopTask
      mainHandler.postDelayed(stopTask, safeDurationMs)
    }

    return audioStarted || vibrationStarted
  }

  @Synchronized
  fun triggerBackgroundOrLockscreenAlarm(
    context: Context,
    notificationId: String?,
    type: String,
    title: String,
    body: String,
    durationMs: Long = 30_000L,
    soundKey: String? = "di_ngu"
  ): Boolean {
    if (!markNotificationSeenIfNew(notificationId)) {
      return true
    }

    val appContext = context.applicationContext
    val safeDurationMs = durationMs.coerceIn(5_000L, 60_000L)
    wakeScreenBriefly(appContext)

    // startAlarm clears previous notifications first and schedules stopAlarm after safeDurationMs
    val alarmStarted = startAlarm(appContext, safeDurationMs, soundKey)

    val notificationManager =
      appContext.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
        ?: return alarmStarted

    return try {
      ensureHeadsUpChannel(notificationManager)
      val notifIntId = notificationIdFor(soundKey)

      val alertIntent = Intent(appContext, AlarmAlertActivity::class.java).apply {
        flags = Intent.FLAG_ACTIVITY_NEW_TASK or
          Intent.FLAG_ACTIVITY_SINGLE_TOP or
          Intent.FLAG_ACTIVITY_CLEAR_TOP
        putExtra(AlarmAlertActivity.EXTRA_NOTIFICATION_ID, notificationId)
        putExtra(AlarmAlertActivity.EXTRA_TYPE, type)
        putExtra(AlarmAlertActivity.EXTRA_TITLE, title)
        putExtra(AlarmAlertActivity.EXTRA_BODY, body)
      }
      val fullScreenPendingIntent = PendingIntent.getActivity(
        appContext,
        notifIntId,
        alertIntent,
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
      )

      val stopIntent = Intent(appContext, AlarmStopReceiver::class.java).apply {
        action = AlarmStopReceiver.ACTION_STOP_ALARM
        putExtra(AlarmStopReceiver.EXTRA_NOTIFICATION_ID, notificationId)
      }
      val stopPendingIntent = PendingIntent.getBroadcast(
        appContext,
        notifIntId,
        stopIntent,
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
      )

      val notification = Notification.Builder(appContext, ALERT_HEADSUP_CHANNEL_ID)
        .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
        .setContentTitle(title)
        .setContentText(body)
        .setStyle(Notification.BigTextStyle().bigText(body))
        .setCategory(Notification.CATEGORY_MESSAGE)
        .setVisibility(Notification.VISIBILITY_PUBLIC)
        .setColor(0xFFDB2777.toInt())
        .setAutoCancel(true)
        .setContentIntent(fullScreenPendingIntent)
        .setFullScreenIntent(fullScreenPendingIntent, true)
        .setDeleteIntent(stopPendingIntent)
        .addAction(
          Notification.Action.Builder(
            null,
            "Tắt chuông",
            stopPendingIntent
          ).build()
        )
        .build()

      notificationManager.notify(notifIntId, notification)

      if (!alarmStarted) {
        val stopTask = Runnable { stopAlarm(appContext) }
        autoStopRunnable = stopTask
        mainHandler.postDelayed(stopTask, safeDurationMs)
      }
      true
    } catch (_: SecurityException) {
      alarmStarted
    } catch (_: Exception) {
      alarmStarted
    }
  }

  @Synchronized
  fun postInsistentNotification(
    context: Context,
    title: String,
    body: String,
    autoCancelMs: Long = 30_000L,
    soundKey: String? = "di_ngu"
  ): Boolean {
    val type = if (normalizeSoundKey(soundKey) == "thuc_day") "WAKEUP_CALL" else "BEDTIME_REMINDER"
    return triggerBackgroundOrLockscreenAlarm(
      context = context,
      notificationId = null,
      type = type,
      title = title,
      body = body,
      durationMs = autoCancelMs,
      soundKey = soundKey
    )
  }

  @Synchronized
  fun stopAlarm(context: Context?) {
    autoStopRunnable?.let { mainHandler.removeCallbacks(it) }
    autoStopRunnable = null

    mediaPlayer?.let { player ->
      try {
        if (player.isPlaying) {
          player.stop()
        }
      } catch (_: Exception) {
        // Ignore player state exceptions
      }
      try {
        player.release()
      } catch (_: Exception) {
        // Ignore release exceptions
      }
    }
    mediaPlayer = null

    activeVibrator?.let { vibrator ->
      try {
        vibrator.cancel()
      } catch (_: Exception) {
        // Ignore cancel exceptions
      }
    }
    activeVibrator = null

    if (context != null) {
      try {
        val manager = context.applicationContext.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
        manager?.cancel(BEDTIME_NOTIFICATION_ID)
        manager?.cancel(WAKEUP_NOTIFICATION_ID)
        manager?.cancel(LOVE_PING_NOTIFICATION_ID)
      } catch (_: Exception) {
        // Ignore notification cancel exceptions
      }
    }
  }

  fun showGeneralNotification(
    context: Context,
    notificationId: String?,
    title: String,
    body: String
  ) {
    postStandardNotification(
      context = context,
      channelId = GENERAL_NOTIFICATION_CHANNEL_ID,
      channelName = "Thông báo cặp đôi",
      importance = NotificationManager.IMPORTANCE_DEFAULT,
      notificationId = notificationId,
      baseId = GENERAL_NOTIFICATION_BASE_ID,
      title = title,
      body = body,
      silent = false,
      wakeScreen = false,
      pulseHeartbeat = false
    )
  }

  /**
   * Gentle heartbeat vibration + silent non-intrusive tray card for 1-tap love pings.
   */
  fun triggerGentleLovePing(
    context: Context,
    notificationId: String?,
    title: String,
    body: String
  ) {
    postStandardNotification(
      context = context,
      channelId = LOVE_PING_CHANNEL_ID,
      channelName = "Nhắn yêu nhẹ nhàng",
      importance = NotificationManager.IMPORTANCE_DEFAULT,
      notificationId = notificationId,
      baseId = LOVE_PING_NOTIFICATION_BASE_ID,
      title = title,
      body = body,
      silent = true,
      wakeScreen = false,
      pulseHeartbeat = true
    )
  }

  /**
   * Prominent heads-up notification + brief screen wake when partner enters/exits a safe zone.
   */
  fun showGeofenceHeadsUpNotification(
    context: Context,
    notificationId: String?,
    title: String,
    body: String
  ) {
    postStandardNotification(
      context = context,
      channelId = GEOFENCE_ALERT_CHANNEL_ID,
      channelName = "Cảnh báo Vùng an toàn",
      importance = NotificationManager.IMPORTANCE_HIGH,
      notificationId = notificationId,
      baseId = GEOFENCE_NOTIFICATION_BASE_ID,
      title = title,
      body = body,
      silent = false,
      wakeScreen = true,
      pulseHeartbeat = false
    )
  }

  private fun postStandardNotification(
    context: Context,
    channelId: String,
    channelName: String,
    importance: Int,
    notificationId: String?,
    baseId: Int,
    title: String,
    body: String,
    silent: Boolean,
    wakeScreen: Boolean,
    pulseHeartbeat: Boolean
  ) {
    if (!markNotificationSeenIfNew(notificationId)) {
      return
    }
    val appContext = context.applicationContext
    if (wakeScreen) {
      wakeScreenBriefly(appContext)
    }
    if (pulseHeartbeat && resolvePlaybackPolicy(appContext).allowVibration) {
      try {
        resolveVibrator(appContext)?.vibrate(
          VibrationEffect.createWaveform(HEARTBEAT_VIBRATION, -1)
        )
      } catch (_: Exception) {
        // Ignore if vibrator unavailable or restricted in Doze
      }
    }
    val manager = appContext.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
    try {
      val channel = NotificationChannel(channelId, channelName, importance).apply {
        enableLights(true)
        lightColor = 0xFFDB2777.toInt()
        lockscreenVisibility = Notification.VISIBILITY_PUBLIC
        if (silent) {
          setSound(null, null)
          enableVibration(false)
        } else if (importance == NotificationManager.IMPORTANCE_HIGH) {
          enableVibration(true)
        }
      }
      manager.createNotificationChannel(channel)

      val launchIntent = appContext.packageManager.getLaunchIntentForPackage(appContext.packageName)?.apply {
        flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
      }
      val intId = baseId + ((notificationId?.hashCode() ?: title.hashCode()) and 0x0FFF)
      val pendingIntent = launchIntent?.let {
        PendingIntent.getActivity(
          appContext,
          intId,
          it,
          PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
      }

      val builder = Notification.Builder(appContext, channelId)
        .setSmallIcon(android.R.drawable.ic_dialog_info)
        .setContentTitle(title)
        .setContentText(body)
        .setStyle(Notification.BigTextStyle().bigText(body))
        .setVisibility(Notification.VISIBILITY_PUBLIC)
        .setColor(0xFFDB2777.toInt())
        .setAutoCancel(true)
      if (pendingIntent != null) {
        builder.setContentIntent(pendingIntent)
      }
      manager.notify(intId, builder.build())
    } catch (_: SecurityException) {
      // Missing POST_NOTIFICATIONS permission
    } catch (_: Exception) {
      // Non-fatal
    }
  }

  private fun resolveVibrator(context: Context): Vibrator? {
    return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
      val manager = context.getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as? VibratorManager
      manager?.defaultVibrator
    } else {
      @Suppress("DEPRECATION")
      context.getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator
    }
  }
}
