package expo.modules.screentime

import android.app.Activity
import android.app.KeyguardManager
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.Bundle
import android.view.Gravity
import android.view.WindowManager
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView

class AlarmAlertActivity : Activity() {

  companion object {
    const val EXTRA_NOTIFICATION_ID = "notificationId"
    const val EXTRA_TYPE = "type"
    const val EXTRA_TITLE = "title"
    const val EXTRA_BODY = "body"
  }

  private var currentNotificationId: String? = null

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    applyLockScreenFlags()
    renderAlarmCard(intent)
  }

  override fun onNewIntent(intent: Intent?) {
    super.onNewIntent(intent)
    setIntent(intent)
    renderAlarmCard(intent)
  }

  @Suppress("DEPRECATION")
  private fun applyLockScreenFlags() {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
      setShowWhenLocked(true)
      setTurnScreenOn(true)
    } else {
      window.addFlags(
        WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED or
          WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON
      )
    }
    window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
  }

  private fun renderAlarmCard(intent: Intent?) {
    currentNotificationId = intent?.getStringExtra(EXTRA_NOTIFICATION_ID)
    val type = intent?.getStringExtra(EXTRA_TYPE) ?: "BEDTIME_REMINDER"
    val isWakeUp = type == "WAKEUP_CALL"
    val title = intent?.getStringExtra(EXTRA_TITLE)
      ?: if (isWakeUp) "Gọi dậy từ người thương ☀️" else "Nhắc đi ngủ từ người thương 🌙"
    val body = intent?.getStringExtra(EXTRA_BODY)
      ?: if (isWakeUp) "Dậy thôi nào! Trễ giờ rồi đó ☀️" else "Khuya rồi, tắt điện thoại nghỉ ngơi sớm nha! 🌙"

    val root = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      gravity = Gravity.CENTER
      setBackgroundColor(Color.parseColor("#CC1F0F19"))
      setPadding(dp(24), dp(36), dp(24), dp(36))
    }

    val card = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      setPadding(dp(24), dp(26), dp(24), dp(26))
      background = GradientDrawable().apply {
        setColor(Color.parseColor("#3B1D2E"))
        cornerRadius = dp(28).toFloat()
        setStroke(dp(1), Color.parseColor("#6B3A56"))
      }
    }

    val headerRow = LinearLayout(this).apply {
      orientation = LinearLayout.HORIZONTAL
      gravity = Gravity.CENTER_VERTICAL
    }

    val iconBadge = TextView(this).apply {
      text = if (isWakeUp) "☀️" else "🌙"
      textSize = 24f
      gravity = Gravity.CENTER
      background = GradientDrawable().apply {
        setColor(Color.parseColor("#26FFFFFF"))
        cornerRadius = dp(16).toFloat()
      }
      layoutParams = LinearLayout.LayoutParams(dp(52), dp(52))
    }

    val statusBadge = TextView(this).apply {
      text = if (isWakeUp) "🔔 Đang gọi dậy & rung..." else "🔔 Đang reo chuông & rung..."
      textSize = 12f
      setTextColor(Color.WHITE)
      setPadding(dp(12), dp(6), dp(12), dp(6))
      background = GradientDrawable().apply {
        setColor(Color.parseColor("#26FFFFFF"))
        cornerRadius = dp(99).toFloat()
      }
      layoutParams = LinearLayout.LayoutParams(
        LinearLayout.LayoutParams.WRAP_CONTENT,
        LinearLayout.LayoutParams.WRAP_CONTENT
      ).apply {
        marginStart = dp(12)
      }
    }

    headerRow.addView(iconBadge)
    headerRow.addView(statusBadge)

    val subtitleText = TextView(this).apply {
      text = if (isWakeUp) "CUỘC GỌI ĐÁNH THỨC TỪ NGƯỜI THƯƠNG" else "LỜI NHẮC TỪ NGƯỜI THƯƠNG"
      textSize = 11f
      setTypeface(null, Typeface.BOLD)
      setTextColor(Color.parseColor("#CCFFFFFF"))
      layoutParams = LinearLayout.LayoutParams(
        LinearLayout.LayoutParams.MATCH_PARENT,
        LinearLayout.LayoutParams.WRAP_CONTENT
      ).apply {
        topMargin = dp(18)
      }
    }

    val titleText = TextView(this).apply {
      text = title
      textSize = 22f
      setTypeface(null, Typeface.BOLD)
      setTextColor(Color.WHITE)
      layoutParams = LinearLayout.LayoutParams(
        LinearLayout.LayoutParams.MATCH_PARENT,
        LinearLayout.LayoutParams.WRAP_CONTENT
      ).apply {
        topMargin = dp(6)
      }
    }

    val bodyText = TextView(this).apply {
      text = body
      textSize = 16f
      setTextColor(Color.WHITE)
      setPadding(dp(16), dp(16), dp(16), dp(16))
      background = GradientDrawable().apply {
        setColor(Color.parseColor("#1AFFFFFF"))
        cornerRadius = dp(18).toFloat()
      }
      layoutParams = LinearLayout.LayoutParams(
        LinearLayout.LayoutParams.MATCH_PARENT,
        LinearLayout.LayoutParams.WRAP_CONTENT
      ).apply {
        topMargin = dp(14)
      }
    }

    val primaryButton = Button(this).apply {
      text = if (isWakeUp) "Okie, mình dậy liền ☀️" else "Okie, đi ngủ liền 😴"
      isAllCaps = false
      textSize = 16f
      setTypeface(null, Typeface.BOLD)
      setTextColor(Color.WHITE)
      background = GradientDrawable().apply {
        setColor(Color.parseColor("#DB2777"))
        cornerRadius = dp(18).toFloat()
      }
      setPadding(dp(16), dp(14), dp(16), dp(14))
      layoutParams = LinearLayout.LayoutParams(
        LinearLayout.LayoutParams.MATCH_PARENT,
        LinearLayout.LayoutParams.WRAP_CONTENT
      ).apply {
        topMargin = dp(22)
      }
      setOnClickListener {
        stopAndMarkRead()
        finish()
      }
    }

    val secondaryButton = Button(this).apply {
      text = "Tắt chuông & Mở Couple Connect"
      isAllCaps = false
      textSize = 14f
      setTypeface(null, Typeface.BOLD)
      setTextColor(Color.parseColor("#FCE7F3"))
      background = GradientDrawable().apply {
        setColor(Color.parseColor("#26FFFFFF"))
        cornerRadius = dp(18).toFloat()
      }
      setPadding(dp(16), dp(12), dp(16), dp(12))
      layoutParams = LinearLayout.LayoutParams(
        LinearLayout.LayoutParams.MATCH_PARENT,
        LinearLayout.LayoutParams.WRAP_CONTENT
      ).apply {
        topMargin = dp(10)
      }
      setOnClickListener {
        stopAndMarkRead()
        openMainAppAfterDismissKeyguard()
      }
    }

    card.addView(headerRow)
    card.addView(subtitleText)
    card.addView(titleText)
    card.addView(bodyText)
    card.addView(primaryButton)
    card.addView(secondaryButton)
    root.addView(
      card,
      LinearLayout.LayoutParams(
        LinearLayout.LayoutParams.MATCH_PARENT,
        LinearLayout.LayoutParams.WRAP_CONTENT
      )
    )
    setContentView(root)
  }

  private fun stopAndMarkRead() {
    BedtimeAlarmHelper.stopAlarm(this)
    val id = currentNotificationId
    if (!id.isNullOrBlank()) {
      PartnerAlertForegroundService.markNotificationReadAsync(this, id)
    }
  }

  private fun openMainAppAfterDismissKeyguard() {
    val launchMain = {
      packageManager.getLaunchIntentForPackage(packageName)?.apply {
        flags = Intent.FLAG_ACTIVITY_NEW_TASK or
          Intent.FLAG_ACTIVITY_SINGLE_TOP or
          Intent.FLAG_ACTIVITY_CLEAR_TOP
      }?.let { startActivity(it) }
      finish()
    }

    val keyguard = getSystemService(Context.KEYGUARD_SERVICE) as? KeyguardManager
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && keyguard?.isKeyguardLocked == true) {
      keyguard.requestDismissKeyguard(
        this,
        object : KeyguardManager.KeyguardDismissCallback() {
          override fun onDismissSucceeded() {
            launchMain()
          }

          override fun onDismissCancelled() {
            finish()
          }

          override fun onDismissError() {
            launchMain()
          }
        }
      )
    } else {
      launchMain()
    }
  }

  @Deprecated("Deprecated in Java")
  override fun onBackPressed() {
    BedtimeAlarmHelper.stopAlarm(this)
    super.onBackPressed()
  }

  private fun dp(value: Int): Int =
    (value * resources.displayMetrics.density).toInt()
}
