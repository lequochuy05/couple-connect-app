package expo.modules.screentime

import android.content.Context
import androidx.work.Worker
import androidx.work.WorkerParameters

class NativeBackgroundSyncWorker(
  appContext: Context,
  workerParams: WorkerParameters
) : Worker(appContext, workerParams) {

  override fun doWork(): Result {
    val reason = inputData.getString(KEY_REASON) ?: "periodic"
    val force = inputData.getBoolean(KEY_FORCE, false)

    return when (
      NativeBackgroundSyncEngine.runSync(
        context = applicationContext,
        force = force,
        reason = reason,
        locationSource = "WORKMANAGER"
      )
    ) {
      NativeBackgroundSyncEngine.SyncOutcome.AUTH_REJECTED -> {
        NativeBackgroundSyncScheduler.cancelAll(applicationContext)
        Result.success()
      }

      NativeBackgroundSyncEngine.SyncOutcome.TRANSIENT_FAILURE -> {
        if (runAttemptCount < 4) Result.retry() else Result.success()
      }

      NativeBackgroundSyncEngine.SyncOutcome.SYNCED,
      NativeBackgroundSyncEngine.SyncOutcome.THROTTLED,
      NativeBackgroundSyncEngine.SyncOutcome.SKIPPED_UNAUTHENTICATED -> Result.success()
    }
  }

  companion object {
    const val KEY_REASON = "reason"
    const val KEY_FORCE = "force"
  }
}
