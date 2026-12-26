package expo.modules.screentime

import android.app.NotificationManager
import android.media.AudioManager
import org.junit.Assert.assertEquals
import org.junit.Test

class BedtimeAlarmHelperTest {

  @Test
  fun honorsSilentVibrateDndAndVolumeLevels() {
    // DND NONE blocks both audio and vibration
    assertEquals(
      BedtimeAlarmHelper.PlaybackPolicy(allowAudio = false, allowVibration = false),
      BedtimeAlarmHelper.evaluatePlaybackPolicy(
        ringerMode = AudioManager.RINGER_MODE_NORMAL,
        mediaVolume = 10,
        ringVolume = 7,
        notificationVolume = 7,
        interruptionFilter = NotificationManager.INTERRUPTION_FILTER_NONE
      )
    )

    // DND ALARMS ONLY blocks both audio and vibration
    assertEquals(
      BedtimeAlarmHelper.PlaybackPolicy(allowAudio = false, allowVibration = false),
      BedtimeAlarmHelper.evaluatePlaybackPolicy(
        ringerMode = AudioManager.RINGER_MODE_NORMAL,
        mediaVolume = 10,
        ringVolume = 7,
        notificationVolume = 7,
        interruptionFilter = NotificationManager.INTERRUPTION_FILTER_ALARMS
      )
    )

    // Phone Silent mode blocks both audio and vibration
    assertEquals(
      BedtimeAlarmHelper.PlaybackPolicy(allowAudio = false, allowVibration = false),
      BedtimeAlarmHelper.evaluatePlaybackPolicy(
        ringerMode = AudioManager.RINGER_MODE_SILENT,
        mediaVolume = 10,
        ringVolume = 0,
        notificationVolume = 0,
        interruptionFilter = NotificationManager.INTERRUPTION_FILTER_ALL
      )
    )

    // Phone Vibrate mode allows vibration only (no voice audio)
    assertEquals(
      BedtimeAlarmHelper.PlaybackPolicy(allowAudio = false, allowVibration = true),
      BedtimeAlarmHelper.evaluatePlaybackPolicy(
        ringerMode = AudioManager.RINGER_MODE_VIBRATE,
        mediaVolume = 10,
        ringVolume = 0,
        notificationVolume = 0,
        interruptionFilter = NotificationManager.INTERRUPTION_FILTER_ALL
      )
    )

    // Normal mode with media volume muted blocks both audio and vibration
    assertEquals(
      BedtimeAlarmHelper.PlaybackPolicy(allowAudio = false, allowVibration = false),
      BedtimeAlarmHelper.evaluatePlaybackPolicy(
        ringerMode = AudioManager.RINGER_MODE_NORMAL,
        mediaVolume = 0,
        ringVolume = 7,
        notificationVolume = 7,
        interruptionFilter = NotificationManager.INTERRUPTION_FILTER_ALL
      )
    )

    // Normal mode with both ring & notification volumes muted blocks both
    assertEquals(
      BedtimeAlarmHelper.PlaybackPolicy(allowAudio = false, allowVibration = false),
      BedtimeAlarmHelper.evaluatePlaybackPolicy(
        ringerMode = AudioManager.RINGER_MODE_NORMAL,
        mediaVolume = 8,
        ringVolume = 0,
        notificationVolume = 0,
        interruptionFilter = NotificationManager.INTERRUPTION_FILTER_ALL
      )
    )

    // Normal mode with active media & notification/ring volume plays both
    assertEquals(
      BedtimeAlarmHelper.PlaybackPolicy(allowAudio = true, allowVibration = true),
      BedtimeAlarmHelper.evaluatePlaybackPolicy(
        ringerMode = AudioManager.RINGER_MODE_NORMAL,
        mediaVolume = 8,
        ringVolume = 5,
        notificationVolume = 5,
        interruptionFilter = NotificationManager.INTERRUPTION_FILTER_ALL
      )
    )
  }

  @Test
  fun resolvesAllLovePingVoicesAndDurationsWithoutCollisions() {
    val cases = mapOf(
      "Cho cắn cái nhó" to "ping_cho_can_cai",
      "Cho cắn cái" to "ping_cho_can_cai",
      "Cục Dàng ơi" to "ping_cuc_dang",
      "Cục kít thúi ơi" to "ping_cuc_kit_thui",
      "Đang làm gì đó" to "ping_dang_lam_gi",
      "Em Thương Anh" to "ping_e_thuong_a",
      "Moaz (Congchuaa)" to "ping_moaz_ly",
      "Moazz (nô tài)" to "ping_moaz_huy",
      "Moaz (Nô Tài)" to "ping_moaz_huy",
      "Hun cái nhóooo" to "ping_hun_cai_nho",
      "Nhớ cục kít" to "ping_nho_cuc_kit",
      "Nhớ hòn thựn" to "ping_nho_hon_thuong",
      "Dợ ơi" to "ping_do_iu_oi",
      "E ngủ ngon nhó" to "ping_e_ngu_ngon",
      "Love kít thúi" to "ping_love_kit_thui",
      "Love cục dàng" to "ping_love_cuc_dang",
      "Sao sáng" to "ping_sao_sang",
      "Tùng tìnn" to "ping_tung_tin",
      "Xuân đã đến bên emmm" to "ping_xuan_den",
      "unknown" to "ping_nho_cuc_kit"
    )
    for ((label, expectedKey) in cases) {
      assertEquals("Failed for label: $label", expectedKey, BedtimeAlarmHelper.resolveLovePingSoundKey(label))
    }

    assertEquals(28_000L, BedtimeAlarmHelper.resolveLovePingDurationMs("ping_xuan_den"))
    assertEquals(20_000L, BedtimeAlarmHelper.resolveLovePingDurationMs("ping_do_iu_oi"))
  }
}
