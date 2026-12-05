package expo.modules.screentime

import org.junit.Assert.assertTrue
import org.junit.Test

class GameSoundHelperTest {

  @Test
  fun synthesizesValidNonEmptyPcmForAllEffects() {
    val effects = listOf(
      "caro_aim",
      "caro_place",
      "caro_win",
      "caro_lose",
      "caro_reset",
      "wheel_tick",
      "wheel_win",
      "unknown_fallback"
    )

    for (effect in effects) {
      val pcm = GameSoundHelper.synthesizePcm(effect)
      assertTrue("PCM for $effect must be non-empty", pcm.isNotEmpty())
      val peak = pcm.maxOf { kotlin.math.abs(it.toInt()) }
      assertTrue("PCM peak for $effect must be > 0", peak > 0)
      assertTrue("PCM peak for $effect must stay below clipping", peak <= Short.MAX_VALUE)
    }
  }
}
