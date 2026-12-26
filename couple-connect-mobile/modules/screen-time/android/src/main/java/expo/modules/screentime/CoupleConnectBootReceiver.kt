package expo.modules.screentime

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.UserManager

class CoupleConnectBootReceiver : BroadcastReceiver() {

  override fun onReceive(context: Context, intent: Intent?) {
    val action = intent?.action ?: return
    if (
      action != Intent.ACTION_BOOT_COMPLETED &&
      action != Intent.ACTION_LOCKED_BOOT_COMPLETED &&
      action != Intent.ACTION_MY_PACKAGE_REPLACED &&
      action != ACTION_QUICKBOOT_POWERON
    ) {
      return
    }

    val userManager = context.getSystemService(Context.USER_SERVICE) as? UserManager
    if (userManager != null && !userManager.isUserUnlocked) {
      // Credential-encrypted SharedPreferences are unavailable during Direct Boot before first unlock
      return
    }

    try {
      if (!NativeSyncAuthStore.hasValidAuth(context)) {
        return
      }
      NativeBackgroundSyncScheduler.ensurePeriodicSyncScheduled(context)
      NativeBackgroundSyncScheduler.enqueueImmediateSync(context, "boot_completed", force = false)
      PartnerAlertForegroundService.startFromStoredCredentials(context)
    } catch (_: Exception) {
      // Never crash system boot broadcast on OEM/Android 14+ background start restrictions
    }
  }

  companion object {
    private const val ACTION_QUICKBOOT_POWERON = "android.intent.action.QUICKBOOT_POWERON"
  }
}
