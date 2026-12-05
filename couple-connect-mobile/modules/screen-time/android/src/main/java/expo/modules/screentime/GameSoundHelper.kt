package expo.modules.screentime

import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioTrack
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import kotlin.math.PI
import kotlin.math.exp
import kotlin.math.roundToInt
import kotlin.math.sin

object GameSoundHelper {

  const val SAMPLE_RATE = 22_050

  private val cache = ConcurrentHashMap<String, ShortArray>()
  private val scheduler = Executors.newSingleThreadScheduledExecutor { r ->
    Thread(r, "cc-game-sound").apply { isDaemon = true }
  }

  fun playEffect(effect: String): Boolean {
    return try {
      val pcm = cache.computeIfAbsent(effect) { synthesizePcm(it) }
      if (pcm.isEmpty()) return false

      val bufferBytes = pcm.size * 2
      val track = AudioTrack.Builder()
        .setAudioAttributes(
          AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_GAME)
            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
            .build()
        )
        .setAudioFormat(
          AudioFormat.Builder()
            .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
            .setSampleRate(SAMPLE_RATE)
            .setChannelMask(AudioFormat.CHANNEL_OUT_MONO)
            .build()
        )
        .setBufferSizeInBytes(bufferBytes)
        .setTransferMode(AudioTrack.MODE_STATIC)
        .build()

      track.write(pcm, 0, pcm.size)
      track.play()

      val durationMs = (pcm.size * 1000L) / SAMPLE_RATE
      scheduler.schedule(
        {
          try {
            if (track.playState == AudioTrack.PLAYSTATE_PLAYING) {
              track.stop()
            }
          } catch (_: Exception) {
            // Track already stopped
          } finally {
            try {
              track.release()
            } catch (_: Exception) {
              // Ignore cleanup failure
            }
          }
        },
        durationMs + 80L,
        TimeUnit.MILLISECONDS
      )
      true
    } catch (_: Exception) {
      false
    }
  }

  internal fun synthesizePcm(effect: String): ShortArray {
    return when (effect) {
      "caro_aim" -> synthSweep(durationMs = 38, f0 = 920.0, f1 = 1220.0, volume = 0.24, decay = 75.0)
      "caro_place" -> synthStoneClack()
      "caro_win" -> synthArpeggio(doubleArrayOf(523.25, 659.25, 783.99, 1046.50), noteMs = 110, tailMs = 190, volume = 0.42)
      "caro_lose" -> synthArpeggio(doubleArrayOf(392.00, 329.63, 261.63), noteMs = 120, tailMs = 160, volume = 0.32)
      "caro_reset" -> synthSweep(durationMs = 140, f0 = 440.0, f1 = 680.0, volume = 0.28, decay = 22.0)
      "wheel_tick" -> synthWheelTick()
      "wheel_win" -> synthArpeggio(doubleArrayOf(659.25, 783.99, 987.77, 1318.51), noteMs = 105, tailMs = 240, volume = 0.45)
      else -> synthSweep(durationMs = 40, f0 = 660.0, f1 = 660.0, volume = 0.22, decay = 65.0)
    }
  }

  private fun synthStoneClack(): ShortArray {
    val count = (SAMPLE_RATE * 90) / 1000
    val out = ShortArray(count)
    var phaseBody = 0.0
    var phaseClick = 0.0
    for (i in 0 until count) {
      val t = i.toDouble() / SAMPLE_RATE
      val env = exp(-t * 44.0) * attack(t, 0.002)
      val freqBody = 280.0 - 135.0 * (i.toDouble() / count)
      phaseBody += 2.0 * PI * freqBody / SAMPLE_RATE
      phaseClick += 2.0 * PI * 1420.0 / SAMPLE_RATE
      val body = sin(phaseBody) * 0.72
      val click = if (t < 0.014) sin(phaseClick) * exp(-t * 240.0) * 0.55 else 0.0
      out[i] = toSample((body + click) * env * 0.48)
    }
    return out
  }

  private fun synthWheelTick(): ShortArray {
    val count = (SAMPLE_RATE * 24) / 1000
    val out = ShortArray(count)
    for (i in 0 until count) {
      val t = i.toDouble() / SAMPLE_RATE
      val env = exp(-t * 175.0) * attack(t, 0.001)
      val wood = sin(2.0 * PI * 540.0 * t) * 0.45 + sin(2.0 * PI * 1480.0 * t) * 0.55
      out[i] = toSample(wood * env * 0.36)
    }
    return out
  }

  private fun synthSweep(
    durationMs: Int,
    f0: Double,
    f1: Double,
    volume: Double,
    decay: Double
  ): ShortArray {
    val count = (SAMPLE_RATE * durationMs) / 1000
    val out = ShortArray(count)
    var phase = 0.0
    for (i in 0 until count) {
      val t = i.toDouble() / SAMPLE_RATE
      val progress = i.toDouble() / count
      val freq = f0 + (f1 - f0) * progress
      phase += 2.0 * PI * freq / SAMPLE_RATE
      val env = exp(-t * decay) * attack(t, 0.003)
      out[i] = toSample(sin(phase) * env * volume)
    }
    return out
  }

  private fun synthArpeggio(
    notes: DoubleArray,
    noteMs: Int,
    tailMs: Int,
    volume: Double
  ): ShortArray {
    val stepSamples = (SAMPLE_RATE * noteMs) / 1000
    val tailSamples = (SAMPLE_RATE * tailMs) / 1000
    val totalSamples = (notes.size - 1) * stepSamples + tailSamples
    val mix = DoubleArray(totalSamples)

    for (nIdx in notes.indices) {
      val freq = notes[nIdx]
      val start = nIdx * stepSamples
      val len = if (nIdx == notes.lastIndex) tailSamples else stepSamples + tailSamples / 2
      for (j in 0 until len) {
        val pos = start + j
        if (pos >= totalSamples) break
        val t = j.toDouble() / SAMPLE_RATE
        val env = exp(-t * 11.0) * attack(t, 0.004)
        val bell = sin(2.0 * PI * freq * t) + 0.25 * sin(4.0 * PI * freq * t)
        mix[pos] += bell * env * volume * 0.72
      }
    }

    return ShortArray(totalSamples) { idx -> toSample(mix[idx]) }
  }

  private fun attack(t: Double, rampSec: Double): Double {
    return if (t >= rampSec) 1.0 else (t / rampSec)
  }

  private fun toSample(value: Double): Short {
    val clamped = value.coerceIn(-0.98, 0.98)
    return (clamped * Short.MAX_VALUE).roundToInt().toShort()
  }
}
