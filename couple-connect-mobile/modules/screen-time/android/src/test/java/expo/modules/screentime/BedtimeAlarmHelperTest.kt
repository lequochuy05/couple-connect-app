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
}
