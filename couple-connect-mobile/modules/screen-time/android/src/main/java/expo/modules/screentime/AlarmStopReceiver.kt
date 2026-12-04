package expo.modules.screentime

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

class AlarmStopReceiver : BroadcastReceiver() {

  companion object {
    const val ACTION_STOP_ALARM = "expo.modules.screentime.ACTION_STOP_ALARM"
    const val EXTRA_NOTIFICATION_ID = "notificationId"
  }

  override fun onReceive(context: Context, intent: Intent?) {
    BedtimeAlarmHelper.stopAlarm(context)
    val notificationId = intent?.getStringExtra(EXTRA_NOTIFICATION_ID)
    if (!notificationId.isNullOrBlank()) {
      PartnerAlertForegroundService.markNotificationReadAsync(context, notificationId)
    }
  }
}
