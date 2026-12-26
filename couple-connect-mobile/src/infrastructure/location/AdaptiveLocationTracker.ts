import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { triggerBackgroundSyncNow } from '@modules/screen-time';

export const BACKGROUND_LOCATION_TASK = 'couple-connect-background-location';
export const GEOFENCE_TASK = 'couple-connect-geofence-task';

export type LocationTrackingPreset = 'FOREGROUND' | 'BACKGROUND_MOVING' | 'STATIONARY_LOW_BATTERY';

export interface AdaptivePresetConfig {
  accuracy: Location.LocationAccuracy;
  timeIntervalMs: number;
  distanceIntervalMeters: number;
  deferredUpdatesIntervalMs: number;
}

export const LOCATION_PRESETS: Record<LocationTrackingPreset, AdaptivePresetConfig> = {
  FOREGROUND: {
    accuracy: Location.LocationAccuracy.High,
    timeIntervalMs: 45_000,
    distanceIntervalMeters: 25,
    deferredUpdatesIntervalMs: 45_000,
  },
  BACKGROUND_MOVING: {
    accuracy: Location.LocationAccuracy.Balanced,
    timeIntervalMs: 240_000, // 4 min
    distanceIntervalMeters: 50,
    deferredUpdatesIntervalMs: 600_000, // 10 min batching
  },
  STATIONARY_LOW_BATTERY: {
    accuracy: Location.LocationAccuracy.Low,
    timeIntervalMs: 900_000, // 15 min backoff
    distanceIntervalMeters: 150,
    deferredUpdatesIntervalMs: 900_000,
  },
};

export interface CapturedLocationSample {
  latitude: number;
  longitude: number;
  accuracyMeters: number;
  altitudeMeters: number | null;
  speedMps: number | null;
  recordedAtIso: string;
  source: 'FOREGROUND' | 'BACKGROUND_FGS' | 'WORKMANAGER' | 'GEOFENCE';
}

export type LocationSampleListener = (samples: CapturedLocationSample[]) => Promise<void>;
export type GeofenceWakeListener = () => Promise<void>;

let registeredListener: LocationSampleListener | null = null;
let registeredGeofenceListener: GeofenceWakeListener | null = null;

export function setBackgroundLocationListener(listener: LocationSampleListener | null): void {
  registeredListener = listener;
}

export function setGeofenceWakeListener(listener: GeofenceWakeListener | null): void {
  registeredGeofenceListener = listener;
}

if (!TaskManager.isTaskDefined(BACKGROUND_LOCATION_TASK)) {
  TaskManager.defineTask(BACKGROUND_LOCATION_TASK, async ({ data, error }) => {
    if (error || !data) {
      return;
    }
    if (!registeredListener) {
      // Headless wake when OS killed React UI: delegate to native WorkManager sync engine
      await triggerBackgroundSyncNow('headless_location_wake').catch(() => {});
      return;
    }
    const payload = data as { locations?: Location.LocationObject[] };
    const items = payload.locations ?? [];
    if (items.length === 0) {
      return;
    }
    const samples: CapturedLocationSample[] = items.map((loc) => ({
      latitude: loc.coords.latitude,
      longitude: loc.coords.longitude,
      accuracyMeters: loc.coords.accuracy ?? 0,
      altitudeMeters: loc.coords.altitude ?? null,
      speedMps: loc.coords.speed ?? null,
      recordedAtIso: new Date(loc.timestamp).toISOString(),
      source: 'BACKGROUND_FGS',
    }));
    await registeredListener(samples);
  });
}

if (!TaskManager.isTaskDefined(GEOFENCE_TASK)) {
  TaskManager.defineTask(GEOFENCE_TASK, async ({ data, error }) => {
    if (error || !data) {
      return;
    }
    const payload = data as { eventType?: Location.GeofencingEventType };
    if (
      payload.eventType === Location.GeofencingEventType.Enter ||
      payload.eventType === Location.GeofencingEventType.Exit
    ) {
      if (!registeredGeofenceListener) {
        await triggerBackgroundSyncNow('headless_geofence_wake').catch(() => {});
        return;
      }
      await registeredGeofenceListener().catch(() => {});
    }
  });
}

export class AdaptiveLocationTracker {
  async getPermissionStatus(): Promise<{
    foregroundGranted: boolean;
    backgroundGranted: boolean;
  }> {
    const fg = await Location.getForegroundPermissionsAsync();
    const bg = await Location.getBackgroundPermissionsAsync();
    return {
      foregroundGranted: fg.status === Location.PermissionStatus.GRANTED,
      backgroundGranted: bg.status === Location.PermissionStatus.GRANTED,
    };
  }

  async requestForegroundPermission(): Promise<boolean> {
    const res = await Location.requestForegroundPermissionsAsync();
    return res.status === Location.PermissionStatus.GRANTED;
  }

  async requestBackgroundPermission(): Promise<boolean> {
    const fgGranted = await this.requestForegroundPermission();
    if (!fgGranted) {
      return false;
    }
    const bg = await Location.requestBackgroundPermissionsAsync();
    return bg.status === Location.PermissionStatus.GRANTED;
  }

  async startBackgroundTracking(preset: LocationTrackingPreset = 'BACKGROUND_MOVING'): Promise<void> {
    const perms = await this.getPermissionStatus();
    if (!perms.foregroundGranted || !perms.backgroundGranted) {
      throw new Error('Background location permission is required before starting tracking.');
    }

    const cfg = LOCATION_PRESETS[preset];
    await Location.startLocationUpdatesAsync(BACKGROUND_LOCATION_TASK, {
      accuracy: cfg.accuracy,
      timeInterval: cfg.timeIntervalMs,
      distanceInterval: cfg.distanceIntervalMeters,
      deferredUpdatesInterval: cfg.deferredUpdatesIntervalMs,
      showsBackgroundLocationIndicator: true,
      foregroundService: {
        notificationTitle: 'Couple Connect đang chia sẻ vị trí',
        notificationBody: 'Chế độ thích ứng tiết kiệm pin đang bật. Chạm để tắt bất cứ lúc nào.',
        notificationColor: '#db2777',
      },
    });
  }

  private async getCurrentWithTimeout(
    accuracy: Location.LocationAccuracy,
    timeoutMs: number,
  ): Promise<Location.LocationObject> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      return await Promise.race([
        Location.getCurrentPositionAsync({ accuracy }),
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new Error('GPS_TIMEOUT')), timeoutMs);
        }),
      ]);
    } finally {
      if (timer !== undefined) {
        clearTimeout(timer);
      }
    }
  }

  async captureCurrentLocation(): Promise<CapturedLocationSample> {
    const servicesEnabled = await Location.hasServicesEnabledAsync();
    if (!servicesEnabled) {
      throw new Error('Vui lòng bật GPS (Vị trí) trên điện thoại trước khi cập nhật.');
    }

    const fgGranted = await this.requestForegroundPermission();
    if (!fgGranted) {
      throw new Error('Cần quyền Vị trí để ghi nhận tọa độ hiện tại.');
    }

    let current: Location.LocationObject | null = null;
    try {
      current = await this.getCurrentWithTimeout(Location.LocationAccuracy.Balanced, 10_000);
    } catch {
      current = await Location.getLastKnownPositionAsync({ maxAge: 300_000 });
      if (!current) {
        try {
          current = await this.getCurrentWithTimeout(Location.LocationAccuracy.Low, 8_000);
        } catch {
          current = null;
        }
      }
    }

    if (!current) {
      throw new Error(
        'Không thể lấy tín hiệu GPS lúc này. Hãy bật Vị trí và thử lại gần cửa sổ hoặc ngoài trời.',
      );
    }

    return {
      latitude: current.coords.latitude,
      longitude: current.coords.longitude,
      accuracyMeters: current.coords.accuracy ?? 15,
      altitudeMeters: current.coords.altitude ?? null,
      speedMps: current.coords.speed ?? null,
      recordedAtIso: new Date(current.timestamp).toISOString(),
      source: 'FOREGROUND',
    };
  }

  async watchForegroundLocation(
    onSample: (sample: CapturedLocationSample) => void,
  ): Promise<() => void> {
    try {
      const servicesEnabled = await Location.hasServicesEnabledAsync();
      if (!servicesEnabled) {
        return () => {};
      }
      const fg = await Location.getForegroundPermissionsAsync();
      if (fg.status !== Location.PermissionStatus.GRANTED) {
        return () => {};
      }
      const subscription = await Location.watchPositionAsync(
        {
          accuracy: Location.LocationAccuracy.Balanced,
          timeInterval: 3_000,
          distanceInterval: 4,
        },
        (loc) => {
          onSample({
            latitude: loc.coords.latitude,
            longitude: loc.coords.longitude,
            accuracyMeters: loc.coords.accuracy ?? 15,
            altitudeMeters: loc.coords.altitude ?? null,
            speedMps: loc.coords.speed ?? null,
            recordedAtIso: new Date(loc.timestamp).toISOString(),
            source: 'FOREGROUND',
          });
        },
      );
      return () => {
        subscription.remove();
      };
    } catch {
      return () => {};
    }
  }

  async isBackgroundTrackingRunning(): Promise<boolean> {
    return Location.hasStartedLocationUpdatesAsync(BACKGROUND_LOCATION_TASK);
  }

  async stopBackgroundTracking(): Promise<void> {
    const running = await Location.hasStartedLocationUpdatesAsync(BACKGROUND_LOCATION_TASK);
    if (running) {
      await Location.stopLocationUpdatesAsync(BACKGROUND_LOCATION_TASK);
    }
  }

  async registerGeofences(
    regions: Array<{
      identifier: string;
      latitude: number;
      longitude: number;
      radius: number;
      notifyOnEnter: boolean;
      notifyOnExit: boolean;
    }>,
  ): Promise<void> {
    if (regions.length === 0) {
      const started = await Location.hasStartedGeofencingAsync(GEOFENCE_TASK);
      if (started) {
        await Location.stopGeofencingAsync(GEOFENCE_TASK);
      }
      return;
    }
    await Location.startGeofencingAsync(GEOFENCE_TASK, regions);
  }
}
