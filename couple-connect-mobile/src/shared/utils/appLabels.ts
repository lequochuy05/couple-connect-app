const KNOWN_APP_LABELS: Record<string, string> = {
  // Social & Messaging
  'com.facebook.katana': 'Facebook',
  'com.facebook.lite': 'Facebook Lite',
  'com.facebook.orca': 'Messenger',
  'com.facebook.mlite': 'Messenger Lite',
  'com.zing.zalo': 'Zalo',
  'com.zing.mp3': 'Zing MP3',
  'com.instagram.android': 'Instagram',
  'com.instagram.barcelona': 'Threads',
  'com.ss.android.ugc.trill': 'TikTok',
  'com.zhiliaoapp.musically': 'TikTok',
  'com.ss.android.ugc.aweme': 'Douyin / TikTok',
  'org.telegram.messenger': 'Telegram',
  'org.telegram.messenger.web': 'Telegram',
  'com.whatsapp': 'WhatsApp',
  'com.discord': 'Discord',
  'com.snapchat.android': 'Snapchat',
  'com.twitter.android': 'X (Twitter)',
  'com.reddit.frontpage': 'Reddit',
  'com.pinterest': 'Pinterest',
  'com.linkedin.android': 'LinkedIn',
  'jp.naver.line.android': 'LINE',
  'com.viber.voip': 'Viber',
  'com.skype.raider': 'Skype',

  // Video, Music & Entertainment
  'com.google.android.youtube': 'YouTube',
  'com.google.android.apps.youtube.music': 'YouTube Music',
  'com.google.android.apps.youtube.kids': 'YouTube Kids',
  'com.spotify.music': 'Spotify',
  'com.netflix.mediaclient': 'Netflix',
  'tv.twitch.android.app': 'Twitch',
  'com.fpt.play': 'FPT Play',
  'vn.vieon.app': 'VieON',
  'com.nhaccuatui': 'NhacCuaTui',
  'com.bilibili.app.in': 'Bilibili',

  // Google & Browsers
  'com.android.chrome': 'Chrome',
  'com.google.android.googlequicksearchbox': 'Google',
  'com.google.android.gm': 'Gmail',
  'com.google.android.apps.maps': 'Google Maps',
  'com.google.android.apps.docs': 'Google Drive',
  'com.google.android.apps.photos': 'Google Photos',
  'com.google.android.calendar': 'Google Lịch',
  'com.google.android.apps.meetings': 'Google Meet',
  'com.microsoft.emmx': 'Edge',
  'org.mozilla.firefox': 'Firefox',
  'com.coccoc.trinhduyet': 'Cốc Cốc',
  'com.brave.browser': 'Brave',

  // Shopping, Ride-hailing, Food & Finance (VN)
  'com.shopee.vn': 'Shopee',
  'com.lazada.android': 'Lazada',
  'vn.tiki.app.tikiandroid': 'Tiki',
  'com.grabtaxi.passenger': 'Grab',
  'com.gojek.app': 'Gojek',
  'com.be.app': 'be',
  'com.mservice.momotransfer': 'MoMo',
  'vn.com.vng.zalopay': 'ZaloPay',
  'com.vnpay.mb': 'VNPAY',
  'com.VCB': 'Vietcombank',
  'com.mbmobile': 'MB Bank',
  'vn.com.techcombank.bb.app': 'Techcombank',

  // Games
  'com.garena.game.kgvn': 'Liên Quân Mobile',
  'com.garena.game.fctw': 'FC Online',
  'com.vng.pubgmobile': 'PUBG Mobile VN',
  'com.tencent.ig': 'PUBG Mobile',
  'com.dts.freefireth': 'Free Fire',
  'com.dts.freefiremax': 'Free Fire MAX',
  'com.miHoYo.GenshinImpact': 'Genshin Impact',
  'com.HoYoverse.hkrpgoversea': 'Honkai: Star Rail',
  'com.roblox.client': 'Roblox',
  'com.mojang.minecraftpe': 'Minecraft',

  // Utilities, Camera, System & Our App
  'com.coupleconnect.app': 'Couple Connect',
  'com.miui.home': 'Màn hình chính',
  'com.sec.android.app.launcher': 'Màn hình chính',
  'com.google.android.apps.nexuslauncher': 'Màn hình chính',
  'com.android.settings': 'Cài đặt',
  'com.android.camera': 'Máy ảnh',
  'com.sec.android.app.camera': 'Máy ảnh',
  'com.android.gallery3d': 'Thư viện',
  'com.miui.gallery': 'Thư viện',
  'com.whatsapp.w4b': 'WhatsApp Business',
  'com.ss.android.ugc.capcut': 'CapCut',
  'com.lemon.lvoverseas': 'CapCut',
  'com.duolingo': 'Duolingo',
  'com.openai.chatgpt': 'ChatGPT',
  'com.google.android.apps.bard': 'Gemini',
};

const PACKAGE_LIKE_REGEX = /^[a-z0-9_]+(\.[a-z0-9_]+)+$/i;

const NOISE_PACKAGE_TOKENS = new Set([
  'com',
  'vn',
  'org',
  'net',
  'io',
  'app',
  'apps',
  'android',
  'google',
  'mobile',
  'client',
  'activity',
  'global',
  'lite',
  'free',
  'plus',
]);

function humanizeToken(raw: string): string {
  const spaced = raw
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .trim();
  if (!spaced) return raw;
  return spaced
    .split(/\s+/)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

function deriveNameFromPackage(packageId: string): string {
  const trimmed = packageId.trim();
  const mapped = KNOWN_APP_LABELS[trimmed] ?? KNOWN_APP_LABELS[trimmed.toLowerCase()];
  if (mapped) {
    return mapped;
  }

  const parts = trimmed.split('.').filter(Boolean);
  const meaningful = parts.filter((part) => !NOISE_PACKAGE_TOKENS.has(part.toLowerCase()));
  const chosen = meaningful[meaningful.length - 1] ?? parts[parts.length - 1] ?? trimmed;
  return humanizeToken(chosen);
}

/**
 * Resolves a human-friendly app name instead of exposing raw Android package names
 * such as "com.facebook.katana".
 */
export function formatAppDisplayName(
  appLabel?: string | null,
  packageName?: string | null,
): string {
  const label = appLabel?.trim() ?? '';
  const pkg = packageName?.trim() ?? '';

  if (pkg) {
    const mappedPkg = KNOWN_APP_LABELS[pkg] ?? KNOWN_APP_LABELS[pkg.toLowerCase()];
    if (mappedPkg) {
      return mappedPkg;
    }
  }

  if (label && label !== pkg && !PACKAGE_LIKE_REGEX.test(label)) {
    const mappedLabel = KNOWN_APP_LABELS[label] ?? KNOWN_APP_LABELS[label.toLowerCase()];
    return mappedLabel ?? label;
  }

  if (pkg) {
    return deriveNameFromPackage(pkg);
  }
  if (label) {
    return PACKAGE_LIKE_REGEX.test(label) ? deriveNameFromPackage(label) : label;
  }
  return 'Ứng dụng';
}
