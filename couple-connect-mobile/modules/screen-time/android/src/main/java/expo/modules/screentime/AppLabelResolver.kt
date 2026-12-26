package expo.modules.screentime

import android.content.Context
import android.content.pm.ApplicationInfo
import android.content.pm.PackageManager

internal object AppLabelResolver {

  private val KNOWN_APP_LABELS = mapOf(
    "com.facebook.katana" to "Facebook",
    "com.facebook.lite" to "Facebook Lite",
    "com.facebook.orca" to "Messenger",
    "com.facebook.mlite" to "Messenger Lite",
    "com.zing.zalo" to "Zalo",
    "com.zing.mp3" to "Zing MP3",
    "com.instagram.android" to "Instagram",
    "com.instagram.barcelona" to "Threads",
    "com.ss.android.ugc.trill" to "TikTok",
    "com.zhiliaoapp.musically" to "TikTok",
    "com.ss.android.ugc.aweme" to "Douyin / TikTok",
    "org.telegram.messenger" to "Telegram",
    "org.telegram.messenger.web" to "Telegram",
    "com.whatsapp" to "WhatsApp",
    "com.discord" to "Discord",
    "com.snapchat.android" to "Snapchat",
    "com.twitter.android" to "X (Twitter)",
    "com.reddit.frontpage" to "Reddit",
    "com.pinterest" to "Pinterest",
    "com.linkedin.android" to "LinkedIn",
    "jp.naver.line.android" to "LINE",
    "com.viber.voip" to "Viber",
    "com.skype.raider" to "Skype",
    "com.google.android.youtube" to "YouTube",
    "com.google.android.apps.youtube.music" to "YouTube Music",
    "com.google.android.apps.youtube.kids" to "YouTube Kids",
    "com.spotify.music" to "Spotify",
    "com.netflix.mediaclient" to "Netflix",
    "tv.twitch.android.app" to "Twitch",
    "com.fpt.play" to "FPT Play",
    "vn.vieon.app" to "VieON",
    "com.nhaccuatui" to "NhacCuaTui",
    "com.bilibili.app.in" to "Bilibili",
    "com.android.chrome" to "Chrome",
    "com.google.android.googlequicksearchbox" to "Google",
    "com.google.android.gm" to "Gmail",
    "com.google.android.apps.maps" to "Google Maps",
    "com.google.android.apps.docs" to "Google Drive",
    "com.google.android.apps.photos" to "Google Photos",
    "com.google.android.calendar" to "Google Lịch",
    "com.google.android.apps.meetings" to "Google Meet",
    "com.microsoft.emmx" to "Edge",
    "org.mozilla.firefox" to "Firefox",
    "com.coccoc.trinhduyet" to "Cốc Cốc",
    "com.brave.browser" to "Brave",
    "com.shopee.vn" to "Shopee",
    "com.lazada.android" to "Lazada",
    "vn.tiki.app.tikiandroid" to "Tiki",
    "com.grabtaxi.passenger" to "Grab",
    "com.gojek.app" to "Gojek",
    "com.be.app" to "be",
    "com.mservice.momotransfer" to "MoMo",
    "vn.com.vng.zalopay" to "ZaloPay",
    "com.vnpay.mb" to "VNPAY",
    "com.vcb" to "Vietcombank",
    "com.mbmobile" to "MB Bank",
    "vn.com.techcombank.bb.app" to "Techcombank",
    "com.garena.game.kgvn" to "Liên Quân Mobile",
    "com.garena.game.fctw" to "FC Online",
    "com.vng.pubgmobile" to "PUBG Mobile VN",
    "com.tencent.ig" to "PUBG Mobile",
    "com.dts.freefireth" to "Free Fire",
    "com.dts.freefiremax" to "Free Fire MAX",
    "com.mihoyo.genshinimpact" to "Genshin Impact",
    "com.hoyoverse.hkrpgoversea" to "Honkai: Star Rail",
    "com.roblox.client" to "Roblox",
    "com.mojang.minecraftpe" to "Minecraft",
    "com.coupleconnect.app" to "Couple Connect",
    "com.miui.home" to "Màn hình chính",
    "com.sec.android.app.launcher" to "Màn hình chính",
    "com.google.android.apps.nexuslauncher" to "Màn hình chính",
    "com.android.settings" to "Cài đặt",
    "com.android.camera" to "Máy ảnh",
    "com.sec.android.app.camera" to "Máy ảnh",
    "com.android.gallery3d" to "Thư viện",
    "com.miui.gallery" to "Thư viện",
    "com.whatsapp.w4b" to "WhatsApp Business",
    "com.ss.android.ugc.capcut" to "CapCut",
    "com.lemon.lvoverseas" to "CapCut",
    "com.duolingo" to "Duolingo",
    "com.openai.chatgpt" to "ChatGPT",
    "com.google.android.apps.bard" to "Gemini"
  )

  private val PACKAGE_LIKE_REGEX = Regex("^[a-z0-9_]+(\\.[a-z0-9_]+)+$", RegexOption.IGNORE_CASE)

  private val NOISE_PACKAGE_TOKENS = setOf(
    "com", "vn", "org", "net", "io", "app", "apps", "android",
    "google", "mobile", "client", "activity", "global", "lite", "free", "plus"
  )

  fun resolveAppMetadata(context: Context, packageName: String): AppMetadata {
    return try {
      val pm = context.packageManager
      val appInfo = pm.getApplicationInfo(packageName, PackageManager.GET_META_DATA)
      val rawLabel = pm.getApplicationLabel(appInfo).toString()
      val label = formatDisplayName(rawLabel, packageName)
      val category = mapAndroidCategory(appInfo.category)
      AppMetadata(label = label, category = category)
    } catch (_: Exception) {
      AppMetadata(label = formatDisplayName(null, packageName), category = "OTHER")
    }
  }

  fun formatDisplayName(rawLabel: String?, packageName: String?): String {
    val label = rawLabel?.trim() ?: ""
    val pkg = packageName?.trim() ?: ""

    if (pkg.isNotEmpty()) {
      KNOWN_APP_LABELS[pkg.lowercase()]?.let { return it.take(120) }
    }

    if (label.isNotEmpty() && label != pkg && !PACKAGE_LIKE_REGEX.matches(label)) {
      KNOWN_APP_LABELS[label.lowercase()]?.let { return it.take(120) }
      return label.take(120)
    }

    if (pkg.isNotEmpty()) {
      return deriveNameFromPackage(pkg).take(120)
    }
    if (label.isNotEmpty()) {
      return (if (PACKAGE_LIKE_REGEX.matches(label)) deriveNameFromPackage(label) else label).take(120)
    }
    return "Ứng dụng"
  }

  private fun deriveNameFromPackage(packageId: String): String {
    val trimmed = packageId.trim()
    KNOWN_APP_LABELS[trimmed.lowercase()]?.let { return it }

    val parts = trimmed.split('.').filter { it.isNotBlank() }
    val meaningful = parts.filter { it.lowercase() !in NOISE_PACKAGE_TOKENS }
    val chosen = meaningful.lastOrNull() ?: parts.lastOrNull() ?: trimmed
    val spaced = chosen
      .replace(Regex("([a-z])([A-Z])"), "$1 $2")
      .replace(Regex("[_-]+"), " ")
      .trim()
    if (spaced.isEmpty()) return trimmed
    return spaced.split(Regex("\\s+")).joinToString(" ") { word ->
      word.replaceFirstChar { ch -> if (ch.isLowerCase()) ch.titlecase() else ch.toString() }
    }
  }

  private fun mapAndroidCategory(category: Int): String = when (category) {
    ApplicationInfo.CATEGORY_SOCIAL -> "SOCIAL"
    ApplicationInfo.CATEGORY_VIDEO -> "VIDEO"
    ApplicationInfo.CATEGORY_AUDIO -> "AUDIO"
    ApplicationInfo.CATEGORY_GAME -> "GAME"
    ApplicationInfo.CATEGORY_PRODUCTIVITY -> "PRODUCTIVITY"
    ApplicationInfo.CATEGORY_NEWS -> "NEWS"
    ApplicationInfo.CATEGORY_MAPS -> "MAPS"
    else -> "OTHER"
  }
}
