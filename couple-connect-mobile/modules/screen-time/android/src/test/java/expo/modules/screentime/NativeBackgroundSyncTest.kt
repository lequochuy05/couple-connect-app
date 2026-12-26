package expo.modules.screentime

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class NativeBackgroundSyncTest {

  @Test
  fun formatsAppDisplayNamesAndTruncatesLongLabels() {
    assertEquals("TikTok", AppLabelResolver.formatDisplayName("com.zhiliaoapp.musically", "com.zhiliaoapp.musically"))
    assertEquals("Facebook", AppLabelResolver.formatDisplayName(null, "com.facebook.katana"))
    assertEquals("My Awesome App", AppLabelResolver.formatDisplayName("My Awesome App", "com.example.foo"))
    assertEquals("Sample Tool", AppLabelResolver.formatDisplayName("com.example.sampleTool", "com.example.sampleTool"))

    val veryLong = "A".repeat(160)
    assertEquals(120, AppLabelResolver.formatDisplayName(veryLong, "com.example.long").length)
  }

  @Test
  fun resolvesBackfillDaysBasedOnLastSyncGap() {
    val now = 10_000_000_000L
    val hourMs = 60L * 60_000L

    assertEquals(7, NativeBackgroundSyncEngine.resolveCollectionDaysBack(0L, now))
    assertEquals(7, NativeBackgroundSyncEngine.resolveCollectionDaysBack(now - 24L * hourMs, now))
    assertEquals(7, NativeBackgroundSyncEngine.resolveCollectionDaysBack(now - 96L * hourMs, now))
    assertEquals(2, NativeBackgroundSyncEngine.resolveCollectionDaysBack(now - 2L * hourMs, now))
  }

  @Test
  fun buildsValidClampedPayloadsForBackendEndpoints() {
    val telemetry = JSONObject(
      NativeBackgroundSyncEngine.buildTelemetryBody(
        installationId = "inst-123",
        batteryPercent = 140,
        batteryCharging = true
      )
    )
    assertEquals("inst-123", telemetry.getString("installationId"))
    assertEquals(100, telemetry.getInt("batteryPercent"))
    assertTrue(telemetry.getBoolean("batteryCharging"))

    val location = JSONObject(
      NativeBackgroundSyncEngine.buildLocationBatchBody(
        deviceId = "dev-1",
        clientRecordId = "00000000-0000-0000-0000-000000000001",
        latitude = 10.7769,
        longitude = 106.7008,
        accuracyMeters = -5.0,
        altitudeMeters = null,
        speedMps = 1.2,
        batteryPercent = 65,
        batteryCharging = false,
        source = "INVALID_SOURCE",
        recordedAtIso = "2026-12-26T10:00:00Z"
      )
    )
    val rec = location.getJSONArray("records").getJSONObject(0)
    assertEquals("WORKMANAGER", rec.getString("source"))
    assertEquals(0.0, rec.getDouble("accuracyMeters"), 0.001)
    assertEquals(65, rec.getInt("batteryPercent"))

    val sampleDay = AggregatedDailyUsage(
      localDate = "2026-12-26",
      timezone = "Asia/Ho_Chi_Minh",
      totalForegroundMs = 99_999_999L,
      postBedtimeUsageMs = 5_000_000L,
      appLaunchCount = 12,
      telemetryStatus = "AVAILABLE",
      collectedAtMs = 1_766_743_200_000L,
      lastRecordedActivityAtMs = 1_766_700_000_000L,
      lastRecordedAppLabel = "B".repeat(150),
      apps = listOf(
        AggregatedAppUsage(
          packageName = "com.zhiliaoapp.musically",
          appLabel = "TikTok",
          appCategory = "SOCIAL",
          foregroundMs = 99_999_999L,
          nighttimeMs = 5_000_000L,
          lastUsedAtMs = 1_766_700_000_000L
        )
      )
    )
    val screenTime = JSONObject(NativeBackgroundSyncEngine.buildScreenTimeSyncBody("dev-1", listOf(sampleDay)))
    val dayJson = screenTime.getJSONArray("days").getJSONObject(0)
    assertEquals(86_400_000L, dayJson.getLong("totalForegroundMs"))
    assertEquals(120, dayJson.getString("lastRecordedAppLabel").length)
    val appJson = dayJson.getJSONArray("apps").getJSONObject(0)
    assertEquals(86_400_000L, appJson.getLong("foregroundMs"))
    assertEquals("TikTok", appJson.getString("appLabel"))
  }

  @Test
  fun classifiesRefreshStatusAndPreventsDuplicateRefresh() {
    assertEquals(
      NativeSyncAuthStore.RefreshHttpClassification.SUCCESS,
      NativeSyncAuthStore.classifyRefreshHttpStatus(200)
    )
    assertEquals(
      NativeSyncAuthStore.RefreshHttpClassification.AUTH_REJECTED,
      NativeSyncAuthStore.classifyRefreshHttpStatus(401)
    )
    assertEquals(
      NativeSyncAuthStore.RefreshHttpClassification.AUTH_REJECTED,
      NativeSyncAuthStore.classifyRefreshHttpStatus(403)
    )
    assertEquals(
      NativeSyncAuthStore.RefreshHttpClassification.TRANSIENT_FAILURE,
      NativeSyncAuthStore.classifyRefreshHttpStatus(500)
    )
    assertEquals(
      NativeSyncAuthStore.RefreshHttpClassification.TRANSIENT_FAILURE,
      NativeSyncAuthStore.classifyRefreshHttpStatus(503)
    )
    assertEquals(
      NativeSyncAuthStore.RefreshHttpClassification.TRANSIENT_FAILURE,
      NativeSyncAuthStore.classifyRefreshHttpStatus(429)
    )

    assertTrue(NativeSyncAuthStore.shouldReuseStoredAccessToken("old-acc", "new-acc", "new-ref"))
    assertFalse(NativeSyncAuthStore.shouldReuseStoredAccessToken("same-acc", "same-acc", "ref"))
    assertFalse(NativeSyncAuthStore.shouldReuseStoredAccessToken("old-acc", "new-acc", ""))
    assertFalse(NativeSyncAuthStore.shouldReuseStoredAccessToken(null, "new-acc", "ref"))
  }
}
