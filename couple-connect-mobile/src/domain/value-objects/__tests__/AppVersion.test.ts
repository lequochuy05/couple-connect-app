import { compareSemver, isUpdateAvailable } from '../AppVersion';

describe('AppVersion value object', () => {
  it('compares semver strings accurately across major, minor, patch, and prefixes', () => {
    expect(compareSemver('v0.2.0', '0.1.9')).toBeGreaterThan(0);
    expect(compareSemver('0.2.0+2', '0.2.0')).toBe(0);
    expect(compareSemver('0.2.0', '0.3.0')).toBeLessThan(0);
    expect(compareSemver('1.0.0', '0.9.9')).toBeGreaterThan(0);
  });

  it('detects updates only when apkUrl exists and versionCode or versionName is newer', () => {
    const current = { versionName: '0.2.0', versionCode: 2 };

    expect(
      isUpdateAvailable(current, {
        latestVersionCode: 3,
        latestVersionName: '0.2.0',
        apkUrl: 'https://github.com/lequochuy05/couple-connect-app/releases/download/v0.2.0+3/app.apk',
        releaseNotes: null,
        mandatory: false,
        publishedAt: null,
      }),
    ).toBe(true);

    expect(
      isUpdateAvailable(current, {
        latestVersionCode: 2,
        latestVersionName: '0.2.1',
        apkUrl: 'https://github.com/lequochuy05/couple-connect-app/releases/download/v0.2.1/app.apk',
        releaseNotes: null,
        mandatory: false,
        publishedAt: null,
      }),
    ).toBe(true);

    expect(
      isUpdateAvailable(current, {
        latestVersionCode: 2,
        latestVersionName: '0.2.0',
        apkUrl: 'https://github.com/lequochuy05/couple-connect-app/releases/download/v0.2.0/app.apk',
        releaseNotes: null,
        mandatory: false,
        publishedAt: null,
      }),
    ).toBe(false);

    expect(
      isUpdateAvailable(current, {
        latestVersionCode: 5,
        latestVersionName: '0.5.0',
        apkUrl: null,
        releaseNotes: null,
        mandatory: false,
        publishedAt: null,
      }),
    ).toBe(false);
  });
});
