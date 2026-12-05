package expo.modules.screentime

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.core.content.FileProvider
import androidx.core.content.pm.PackageInfoCompat
import okhttp3.OkHttpClient
import okhttp3.Request
import java.io.File
import java.io.FileOutputStream
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

object ApkUpdateHelper {

  private const val UPDATES_SUBDIR = "updates"
  private const val APK_FILENAME = "couple-connect-update.apk"
  private const val TMP_APK_FILENAME = "couple-connect-update.apk.tmp"

  data class DownloadProgressSnapshot(
    val status: String = "IDLE",
    val progressPercent: Int = 0,
    val downloadedBytes: Long = 0L,
    val totalBytes: Long = 0L,
    val errorMessage: String? = null
  )

  private val downloadExecutor = Executors.newSingleThreadExecutor()
  private val httpClient: OkHttpClient by lazy {
    OkHttpClient.Builder()
      .followRedirects(true)
      .followSslRedirects(true)
      .connectTimeout(20, TimeUnit.SECONDS)
      .readTimeout(60, TimeUnit.SECONDS)
      .build()
  }

  @Volatile
  private var snapshot = DownloadProgressSnapshot()

  @Volatile
  private var downloading = false

  fun getInstalledAppVersion(context: Context): Map<String, Any> {
    return try {
      val pm = context.packageManager
      val info = pm.getPackageInfo(context.packageName, 0)
      mapOf(
        "versionName" to (info.versionName ?: "0.2.0"),
        "versionCode" to PackageInfoCompat.getLongVersionCode(info).toInt()
      )
    } catch (_: Exception) {
      mapOf("versionName" to "0.2.0", "versionCode" to 2)
    }
  }

  fun canInstallUnknownApps(context: Context): Boolean {
    return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      context.packageManager.canRequestPackageInstalls()
    } else {
      true
    }
  }

  fun openUnknownAppSourcesSettings(context: Context) {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      val intent = Intent(
        Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
        Uri.parse("package:${context.packageName}")
      ).apply {
        flags = Intent.FLAG_ACTIVITY_NEW_TASK
      }
      context.startActivity(intent)
    }
  }

  fun getDownloadProgress(): Map<String, Any?> = mapOf(
    "status" to snapshot.status,
    "progressPercent" to snapshot.progressPercent,
    "downloadedBytes" to snapshot.downloadedBytes,
    "totalBytes" to snapshot.totalBytes,
    "errorMessage" to snapshot.errorMessage
  )

  @Synchronized
  fun startApkDownload(context: Context, apkUrl: String): Boolean {
    val trimmedUrl = apkUrl.trim()
    val allowed = trimmedUrl.startsWith("https://") ||
      trimmedUrl.startsWith("http://10.") ||
      trimmedUrl.startsWith("http://localhost")
    if (!allowed) {
      snapshot = DownloadProgressSnapshot(
        status = "FAILED",
        errorMessage = "Liên kết tải APK không hợp lệ."
      )
      return false
    }
    if (downloading) {
      return true
    }

    val appContext = context.applicationContext
    downloading = true
    snapshot = DownloadProgressSnapshot(status = "DOWNLOADING", progressPercent = 0)

    downloadExecutor.execute {
      try {
        val updatesDir = File(appContext.cacheDir, UPDATES_SUBDIR).apply { mkdirs() }
        val tmpFile = File(updatesDir, TMP_APK_FILENAME)
        val finalFile = File(updatesDir, APK_FILENAME)
        if (tmpFile.exists()) tmpFile.delete()

        val request = Request.Builder()
          .url(trimmedUrl)
          .header("User-Agent", "couple-connect-mobile")
          .get()
          .build()

        httpClient.newCall(request).execute().use { response ->
          if (!response.isSuccessful) {
            throw IllegalStateException("HTTP ${response.code}")
          }
          val body = response.body ?: throw IllegalStateException("Empty APK response body")
          val totalBytes = body.contentLength()
          var downloadedBytes = 0L

          body.byteStream().use { input ->
            FileOutputStream(tmpFile).use { output ->
              val buffer = ByteArray(16 * 1024)
              var bytesRead: Int
              while (input.read(buffer).also { bytesRead = it } != -1) {
                output.write(buffer, 0, bytesRead)
                downloadedBytes += bytesRead
                val pct = if (totalBytes > 0L) {
                  ((downloadedBytes * 100L) / totalBytes).toInt().coerceIn(0, 99)
                } else {
                  0
                }
                snapshot = DownloadProgressSnapshot(
                  status = "DOWNLOADING",
                  progressPercent = pct,
                  downloadedBytes = downloadedBytes,
                  totalBytes = totalBytes
                )
              }
              output.flush()
            }
          }

          if (downloadedBytes < 100_000L) {
            throw IllegalStateException("File APK tải về bị lỗi hoặc không đầy đủ.")
          }
          if (finalFile.exists()) {
            finalFile.delete()
          }
          if (!tmpFile.renameTo(finalFile)) {
            tmpFile.copyTo(finalFile, overwrite = true)
            tmpFile.delete()
          }

          snapshot = DownloadProgressSnapshot(
            status = "READY",
            progressPercent = 100,
            downloadedBytes = downloadedBytes,
            totalBytes = if (totalBytes > 0L) totalBytes else downloadedBytes
          )
        }
      } catch (ex: Exception) {
        snapshot = DownloadProgressSnapshot(
          status = "FAILED",
          progressPercent = 0,
          errorMessage = ex.message ?: "Không thể tải file APK."
        )
      } finally {
        downloading = false
      }
    }

    return true
  }

  fun installDownloadedApk(context: Context): String {
    val appContext = context.applicationContext
    val apkFile = File(File(appContext.cacheDir, UPDATES_SUBDIR), APK_FILENAME)
    if (!apkFile.exists() || apkFile.length() < 100_000L) {
      return "FAILED"
    }
    if (!canInstallUnknownApps(appContext)) {
      openUnknownAppSourcesSettings(appContext)
      return "PERMISSION_REQUIRED"
    }

    return try {
      val authority = "${appContext.packageName}.screentime.fileprovider"
      val contentUri = FileProvider.getUriForFile(appContext, authority, apkFile)
      val installIntent = Intent(Intent.ACTION_VIEW).apply {
        setDataAndType(contentUri, "application/vnd.android.package-archive")
        flags = Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK
      }
      appContext.startActivity(installIntent)
      "STARTED"
    } catch (_: Exception) {
      "FAILED"
    }
  }
}
