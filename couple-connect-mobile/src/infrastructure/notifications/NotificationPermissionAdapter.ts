import * as Notifications from 'expo-notifications';
import { AppState, Platform, Vibration } from 'react-native';
import {
  AlarmSoundKey,
  markNotificationSeen,
  postInsistentBedtimeNotification,
  startBedtimeAlarm,
  startPartnerAlertService,
  stopBedtimeAlarm as stopNativeBedtimeAlarm,
  stopPartnerAlertService,
} from '@modules/screen-time';
import { PartnerAlarmKind } from '@/domain/entities/models';
import { OsPermissionStatus } from '@/shared/constants/telemetry';

export const BEDTIME_CHANNEL_ID = 'bedtime-reminders-di-ngu-v3';
export const WAKEUP_CHANNEL_ID = 'wakeup-calls-thuc-day-v1';
export const BEDTIME_SOUND_FILE = 'di_ngu.m4a';
export const WAKEUP_SOUND_FILE = 'thuc_day.m4a';
export const BEDTIME_VIBRATION_PATTERN = [0, 750, 220, 750, 220, 1000, 300];
let handlerConfigured = false;
const readyChannels = new Set<string>();

function resolveAlarmSpec(kind: PartnerAlarmKind): {
  channelId: string;
  channelName: string;
  soundFile: string;
  soundKey: AlarmSoundKey;
  defaultDurationMs: number;
} {
  if (kind === 'WAKEUP') {
    return {
      channelId: WAKEUP_CHANNEL_ID,
      channelName: 'Gọi dậy (Chuông to & Rung)',
      soundFile: WAKEUP_SOUND_FILE,
      soundKey: 'thuc_day',
      defaultDurationMs: 45_000,
    };
  }
  return {
    channelId: BEDTIME_CHANNEL_ID,
    channelName: 'Nhắc nhở đi ngủ (Chuông to & Rung)',
    soundFile: BEDTIME_SOUND_FILE,
    soundKey: 'di_ngu',
    defaultDurationMs: 30_000,
  };
}

function ensureNotificationHandler(): void {
  if (handlerConfigured) return;
  handlerConfigured = true;
  if (typeof Notifications.setNotificationHandler === 'function') {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowAlert: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
      }),
    });
  }
}

export class NotificationPermissionAdapter {
  constructor() {
    ensureNotificationHandler();
  }

  async getStatus(): Promise<OsPermissionStatus> {
    try {
      const current = await Notifications.getPermissionsAsync();
      return current.status === 'granted' ? 'GRANTED' : 'DENIED';
    } catch {
      return 'UNKNOWN';
    }
  }

  async requestPermission(): Promise<boolean> {
    try {
      const result = await Notifications.requestPermissionsAsync();
      return result.status === 'granted';
    } catch {
      return false;
    }
  }

  async ensureAlarmChannel(kind: PartnerAlarmKind = 'BEDTIME'): Promise<void> {
    const spec = resolveAlarmSpec(kind);
    if (readyChannels.has(spec.channelId) || Platform.OS !== 'android') {
      return;
    }
    if (typeof Notifications.setNotificationChannelAsync === 'function') {
      await Notifications.setNotificationChannelAsync(spec.channelId, {
        name: spec.channelName,
        importance: Notifications.AndroidImportance.MAX,
        vibrationPattern: BEDTIME_VIBRATION_PATTERN,
        enableVibrate: true,
        enableLights: true,
        lightColor: '#db2777',
        sound: spec.soundFile,
        bypassDnd: true,
        lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
        audioAttributes: {
          usage: Notifications.AndroidAudioUsage.ALARM,
          contentType: Notifications.AndroidAudioContentType.SONIFICATION,
        },
      });
      readyChannels.add(spec.channelId);
    }
  }

  async ensureBedtimeChannel(): Promise<void> {
    await this.ensureAlarmChannel('BEDTIME');
  }

  async presentLocalNotification(
    title: string,
    body: string,
    kind: PartnerAlarmKind = 'BEDTIME',
  ): Promise<void> {
    ensureNotificationHandler();
    const spec = resolveAlarmSpec(kind);
    try {
      const current = await Notifications.getPermissionsAsync();
      if (current.status !== 'granted') {
        return;
      }
      await this.ensureAlarmChannel(kind);
      if (typeof Notifications.scheduleNotificationAsync === 'function') {
        await Notifications.scheduleNotificationAsync({
          content: {
            title,
            body,
            sound: Platform.OS === 'android' ? spec.soundFile : true,
            ...(Platform.OS === 'android' ? { channelId: spec.channelId } : {}),
          },
          trigger: null,
        });
      }
    } catch {
      // Non-fatal on emulators/mock environments
    }
  }

  async triggerBedtimeAlarm(
    title: string,
    body: string,
    kind: PartnerAlarmKind = 'BEDTIME',
    durationMs?: number,
    notificationId?: string,
  ): Promise<void> {
    ensureNotificationHandler();
    const spec = resolveAlarmSpec(kind);
    const effectiveDurationMs = durationMs ?? spec.defaultDurationMs;

    if (Platform.OS === 'android' && notificationId) {
      try {
        const isNew = await markNotificationSeen(notificationId);
        if (!isNew) {
          return;
        }
      } catch {
        // Proceed if native dedupe check is unavailable
      }
    }

    const isForeground = AppState?.currentState === 'active';

    if (isForeground) {
      if (Platform.OS === 'android') {
        try {
          const started = await startBedtimeAlarm(effectiveDurationMs, spec.soundKey);
          if (started) {
            return;
          }
        } catch {
          // Fall back to React Native Vibration + notification below
        }
      }
      try {
        Vibration?.vibrate?.(BEDTIME_VIBRATION_PATTERN, true);
      } catch {
        // Non-fatal if vibrator unavailable
      }
      await this.presentLocalNotification(title, body, kind);
      return;
    }

    try {
      const current = await Notifications.getPermissionsAsync();
      if (current.status === 'granted') {
        await this.ensureAlarmChannel(kind);
        if (Platform.OS === 'android') {
          try {
            const posted = await postInsistentBedtimeNotification(
              title,
              body,
              effectiveDurationMs,
              spec.soundKey,
            );
            if (posted) {
              return;
            }
          } catch {
            // Fall back to standard Expo local notification below
          }
        }
        await this.presentLocalNotification(title, body, kind);
      }
      Vibration?.vibrate?.(BEDTIME_VIBRATION_PATTERN, false);
    } catch {
      // Non-fatal on emulators/mock environments
    }
  }

  async stopBedtimeAlarm(): Promise<void> {
    try {
      await stopNativeBedtimeAlarm();
    } catch {
      // Non-fatal
    }
    try {
      Vibration?.cancel?.();
    } catch {
      // Non-fatal
    }
  }

  async startBackgroundAlertListener(
    apiBaseUrl: string,
    wsBaseUrl: string,
    accessToken: string,
    refreshToken: string,
  ): Promise<boolean> {
    if (Platform.OS !== 'android') {
      return false;
    }
    try {
      return await startPartnerAlertService(
        apiBaseUrl,
        wsBaseUrl,
        accessToken,
        refreshToken,
      );
    } catch {
      return false;
    }
  }

  async stopBackgroundAlertListener(): Promise<void> {
    if (Platform.OS !== 'android') {
      return;
    }
    try {
      await stopPartnerAlertService();
    } catch {
      // Non-fatal
    }
  }
}
