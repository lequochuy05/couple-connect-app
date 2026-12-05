import { AppVersionRelease, InstalledAppVersion } from '@/domain/entities/models';

function parseSemverParts(version: string): [number, number, number] {
  const cleaned = version.trim().replace(/^v/i, '').split(/[+-]/)[0] ?? '';
  const segments = cleaned.split('.');
  const toNum = (part: string | undefined): number => {
    const digits = (part ?? '').replace(/\D+/g, '');
    const parsed = digits ? Number.parseInt(digits, 10) : 0;
    return Number.isFinite(parsed) ? parsed : 0;
  };
  return [toNum(segments[0]), toNum(segments[1]), toNum(segments[2])];
}

export function compareSemver(a: string, b: string): number {
  const pa = parseSemverParts(a);
  const pb = parseSemverParts(b);
  for (let i = 0; i < 3; i += 1) {
    const va = pa[i] ?? 0;
    const vb = pb[i] ?? 0;
    if (va !== vb) {
      return va - vb;
    }
  }
  return 0;
}

export function isUpdateAvailable(
  current: InstalledAppVersion,
  latest: AppVersionRelease,
): boolean {
  if (!latest.apkUrl || !latest.apkUrl.trim()) {
    return false;
  }
  if (latest.latestVersionCode > current.versionCode) {
    return true;
  }
  return compareSemver(latest.latestVersionName, current.versionName) > 0;
}
