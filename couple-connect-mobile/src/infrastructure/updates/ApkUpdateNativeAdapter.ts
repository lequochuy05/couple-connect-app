import {
  getApkDownloadProgress,
  getInstalledAppVersion,
  installDownloadedApk,
  startApkDownload,
} from '@modules/screen-time';
import { ApkDownloadProgress, InstalledAppVersion } from '@/domain/entities/models';

export class ApkUpdateNativeAdapter {
  async getInstalledVersion(): Promise<InstalledAppVersion> {
    return getInstalledAppVersion();
  }

  async startDownload(apkUrl: string): Promise<boolean> {
    return startApkDownload(apkUrl);
  }

  async getDownloadProgress(): Promise<ApkDownloadProgress> {
    return getApkDownloadProgress();
  }

  async installDownloadedApk(): Promise<'STARTED' | 'PERMISSION_REQUIRED' | 'FAILED'> {
    return installDownloadedApk();
  }
}
