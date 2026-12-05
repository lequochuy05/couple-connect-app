import { Platform } from 'react-native';
import Constants from 'expo-constants';
import { getBatteryStatus } from '@modules/screen-time';
import { SecureTokenStorage } from '@/infrastructure/native/SecureTokenStorage';

export interface DeviceDescriptor {
  installationId: string;
  deviceName: string;
  manufacturer: string;
  model: string;
  androidSdk: number;
  appVersion: string;
  timezone: string;
}

export interface LocalBatteryStatus {
  batteryPercent: number | null;
  batteryCharging: boolean | null;
}

export class DeviceInfoAdapter {
  constructor(private readonly tokenStorage: SecureTokenStorage) {}

  async getBatteryStatus(): Promise<LocalBatteryStatus> {
    if (Platform.OS !== 'android') {
      return { batteryPercent: null, batteryCharging: null };
    }
    return getBatteryStatus();
  }

  async getDeviceDescriptor(): Promise<DeviceDescriptor> {
    const installationId = await this.tokenStorage.getOrCreateInstallationId();
    const sdkRaw = typeof Platform.Version === 'number' ? Platform.Version : Number.parseInt(String(Platform.Version), 10);
    const androidSdk = Number.isFinite(sdkRaw) && sdkRaw >= 26 ? sdkRaw : 34;
    const constantsRecord = Constants.platform?.android as { model?: string } | undefined;
    const model = Constants.deviceName || constantsRecord?.model || 'Android Device';
    const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Ho_Chi_Minh';

    return {
      installationId,
      deviceName: model,
      manufacturer: 'Android',
      model,
      androidSdk,
      appVersion: Constants.expoConfig?.version ?? '0.1.0',
      timezone,
    };
  }
}
