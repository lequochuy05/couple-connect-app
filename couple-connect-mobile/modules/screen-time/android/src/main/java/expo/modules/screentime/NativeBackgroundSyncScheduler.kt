package expo.modules.screentime

import android.content.Context
import androidx.work.BackoffPolicy
import androidx.work.Constraints
import androidx.work.Data
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequest
import androidx.work.PeriodicWorkRequest
import androidx.work.WorkManager
import java.util.concurrent.TimeUnit

object NativeBackgroundSyncScheduler {

  const val PERIODIC_WORK_NAME = "couple_connect_periodic_sync_v1"
  const val IMMEDIATE_WORK_NAME = "couple_connect_immediate_sync_v1"

  private fun connectedConstraints(): Constraints = Constraints.Builder()
    .setRequiredNetworkType(NetworkType.CONNECTED)
    .build()

  fun ensurePeriodicSyncScheduled(context: Context): Boolean {
    return try {
      val request = PeriodicWorkRequest.Builder(
        NativeBackgroundSyncWorker::class.java,
        15,
        TimeUnit.MINUTES
      )
        .setConstraints(connectedConstraints())
        .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 2, TimeUnit.MINUTES)
        .setInputData(
          Data.Builder()
            .putString(NativeBackgroundSyncWorker.KEY_REASON, "periodic")
            .putBoolean(NativeBackgroundSyncWorker.KEY_FORCE, false)
            .build()
        )
        .build()

      WorkManager.getInstance(context.applicationContext).enqueueUniquePeriodicWork(
        PERIODIC_WORK_NAME,
        ExistingPeriodicWorkPolicy.KEEP,
        request
      )
      true
    } catch (_: Exception) {
      false
    }
  }

  fun enqueueImmediateSync(
    context: Context,
    reason: String = "manual_trigger",
    force: Boolean = true
  ): Boolean {
    return try {
      val request = OneTimeWorkRequest.Builder(NativeBackgroundSyncWorker::class.java)
        .setConstraints(connectedConstraints())
        .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 1, TimeUnit.MINUTES)
        .setInputData(
          Data.Builder()
            .putString(NativeBackgroundSyncWorker.KEY_REASON, reason)
            .putBoolean(NativeBackgroundSyncWorker.KEY_FORCE, force)
            .build()
        )
        .build()

      WorkManager.getInstance(context.applicationContext).enqueueUniqueWork(
        IMMEDIATE_WORK_NAME,
        ExistingWorkPolicy.REPLACE,
        request
      )
      true
    } catch (_: Exception) {
      false
    }
  }

  fun cancelAll(context: Context) {
    try {
      val wm = WorkManager.getInstance(context.applicationContext)
      wm.cancelUniqueWork(PERIODIC_WORK_NAME)
      wm.cancelUniqueWork(IMMEDIATE_WORK_NAME)
    } catch (_: Exception) {
      // Ignore if WorkManager not initialized
    }
  }
}
