jest.mock('expo-notifications', () => ({
  setNotificationHandler: jest.fn(),
  getPermissionsAsync: jest.fn(),
  requestPermissionsAsync: jest.fn(),
  setNotificationChannelAsync: jest.fn(),
  scheduleNotificationAsync: jest.fn(),
  AndroidImportance: {
    MAX: 7,
  },
  AndroidNotificationVisibility: {
    PUBLIC: 1,
  },
  AndroidAudioUsage: {
    ALARM: 4,
  },
  AndroidAudioContentType: {
    SONIFICATION: 4,
  },
}));

jest.mock('react-native', () => ({
  AppState: { currentState: 'active' },
  Platform: { OS: 'android' },
  Vibration: {
    vibrate: jest.fn(),
    cancel: jest.fn(),
  },
}));

jest.mock('@modules/screen-time', () => ({
  startBedtimeAlarm: jest.fn(),
  postInsistentBedtimeNotification: jest.fn(),
  stopBedtimeAlarm: jest.fn(),
  startPartnerAlertService: jest.fn(),
  stopPartnerAlertService: jest.fn(),
  markNotificationSeen: jest.fn(),
}));

import * as Notifications from 'expo-notifications';
import { AppState, Platform, Vibration } from 'react-native';
import {
  markNotificationSeen,
  postInsistentBedtimeNotification,
  startBedtimeAlarm,
  startPartnerAlertService,
  stopBedtimeAlarm,
  stopPartnerAlertService,
} from '@modules/screen-time';
import {
  BEDTIME_CHANNEL_ID,
  BEDTIME_SOUND_FILE,
  BEDTIME_VIBRATION_PATTERN,
  NotificationPermissionAdapter,
  WAKEUP_CHANNEL_ID,
  WAKEUP_SOUND_FILE,
} from '../NotificationPermissionAdapter';

describe('NotificationPermissionAdapter', () => {
  const mutablePlatform = Platform as { OS: string };
  const mutableAppState = AppState as { currentState: string };

  beforeEach(() => {
    jest.clearAllMocks();
    mutablePlatform.OS = 'android';
    mutableAppState.currentState = 'active';
    (Notifications.getPermissionsAsync as jest.Mock).mockResolvedValue({ status: 'granted' });
    (Notifications.setNotificationChannelAsync as jest.Mock).mockResolvedValue(null);
    (Notifications.scheduleNotificationAsync as jest.Mock).mockResolvedValue('notif-1');
    (startBedtimeAlarm as jest.Mock).mockResolvedValue(true);
    (postInsistentBedtimeNotification as jest.Mock).mockResolvedValue(true);
    (stopBedtimeAlarm as jest.Mock).mockResolvedValue(undefined);
    (startPartnerAlertService as jest.Mock).mockResolvedValue(true);
    (stopPartnerAlertService as jest.Mock).mockResolvedValue(undefined);
    (markNotificationSeen as jest.Mock).mockResolvedValue(true);
  });

  it('configures Android alarm channels for both BEDTIME (di_ngu.m4a) and WAKEUP (thuc_day.m4a)', async () => {
    const adapter = new NotificationPermissionAdapter();
    await adapter.ensureAlarmChannel('BEDTIME');
    await adapter.ensureAlarmChannel('WAKEUP');

    expect(BEDTIME_CHANNEL_ID).toBe('bedtime-reminders-di-ngu-v3');
    expect(BEDTIME_SOUND_FILE).toBe('di_ngu.m4a');
    expect(WAKEUP_CHANNEL_ID).toBe('wakeup-calls-thuc-day-v1');
    expect(WAKEUP_SOUND_FILE).toBe('thuc_day.m4a');

    expect(Notifications.setNotificationChannelAsync).toHaveBeenCalledWith(
      'bedtime-reminders-di-ngu-v3',
      expect.objectContaining({
        name: 'Nhắc nhở đi ngủ (Chuông to & Rung)',
        importance: 7,
        sound: 'di_ngu.m4a',
        vibrationPattern: BEDTIME_VIBRATION_PATTERN,
        enableVibrate: true,
        bypassDnd: true,
        lockscreenVisibility: 1,
        audioAttributes: {
          usage: 4,
          contentType: 4,
        },
      }),
    );

    expect(Notifications.setNotificationChannelAsync).toHaveBeenCalledWith(
      'wakeup-calls-thuc-day-v1',
      expect.objectContaining({
        name: 'Gọi dậy (Chuông to & Rung)',
        importance: 7,
        sound: 'thuc_day.m4a',
        vibrationPattern: BEDTIME_VIBRATION_PATTERN,
        enableVibrate: true,
        bypassDnd: true,
        lockscreenVisibility: 1,
        audioAttributes: {
          usage: 4,
          contentType: 4,
        },
      }),
    );
  });

  it('plays foreground native alarm with di_ngu (30s) or thuc_day (45s) without duplicating local notifications', async () => {
    const adapter = new NotificationPermissionAdapter();

    await adapter.triggerBedtimeAlarm('Đi ngủ thôi', 'Khuya rồi nè!', 'BEDTIME', undefined, 'n-1');
    expect(markNotificationSeen).toHaveBeenCalledWith('n-1');
    expect(startBedtimeAlarm).toHaveBeenCalledWith(30_000, 'di_ngu');

    await adapter.triggerBedtimeAlarm('Gọi dậy', 'Dậy thôi nào!', 'WAKEUP', undefined, 'n-2');
    expect(markNotificationSeen).toHaveBeenCalledWith('n-2');
    expect(startBedtimeAlarm).toHaveBeenCalledWith(45_000, 'thuc_day');

    expect(postInsistentBedtimeNotification).not.toHaveBeenCalled();
    expect(Notifications.scheduleNotificationAsync).not.toHaveBeenCalled();
  });

  it('skips ringing if native service already processed notificationId', async () => {
    (markNotificationSeen as jest.Mock).mockResolvedValueOnce(false);
    const adapter = new NotificationPermissionAdapter();

    await adapter.triggerBedtimeAlarm('Gọi dậy', 'Dậy thôi!', 'WAKEUP', undefined, 'already-seen');

    expect(startBedtimeAlarm).not.toHaveBeenCalled();
    expect(postInsistentBedtimeNotification).not.toHaveBeenCalled();
    expect(Notifications.scheduleNotificationAsync).not.toHaveBeenCalled();
  });

  it('posts insistent Android notification in background and falls back to scheduleNotificationAsync if native fails', async () => {
    mutableAppState.currentState = 'background';
    const adapter = new NotificationPermissionAdapter();

    await adapter.triggerBedtimeAlarm('Đi ngủ thôi', 'Ngủ sớm nhé!', 'BEDTIME');
    expect(postInsistentBedtimeNotification).toHaveBeenCalledWith(
      'Đi ngủ thôi',
      'Ngủ sớm nhé!',
      30_000,
      'di_ngu',
    );

    await adapter.triggerBedtimeAlarm('Gọi dậy', 'Dậy thôi!', 'WAKEUP');
    expect(postInsistentBedtimeNotification).toHaveBeenCalledWith(
      'Gọi dậy',
      'Dậy thôi!',
      45_000,
      'thuc_day',
    );
    expect(Notifications.scheduleNotificationAsync).not.toHaveBeenCalled();

    (postInsistentBedtimeNotification as jest.Mock).mockResolvedValueOnce(false);
    await adapter.triggerBedtimeAlarm('Gọi dậy', 'Dậy đi nào!', 'WAKEUP', 20_000);
    expect(Notifications.scheduleNotificationAsync).toHaveBeenCalledWith({
      content: {
        title: 'Gọi dậy',
        body: 'Dậy đi nào!',
        sound: 'thuc_day.m4a',
        channelId: 'wakeup-calls-thuc-day-v1',
      },
      trigger: null,
    });
    expect(Vibration.vibrate).toHaveBeenCalledWith(BEDTIME_VIBRATION_PATTERN, false);
  });

  it('delegates startBackgroundAlertListener, stopBackgroundAlertListener, and stopBedtimeAlarm to native module', async () => {
    const adapter = new NotificationPermissionAdapter();

    const started = await adapter.startBackgroundAlertListener(
      'https://example.com',
      'wss://example.com/ws',
      'acc-tok',
      'ref-tok',
    );
    expect(started).toBe(true);
    expect(startPartnerAlertService).toHaveBeenCalledWith(
      'https://example.com',
      'wss://example.com/ws',
      'acc-tok',
      'ref-tok',
    );

    await adapter.stopBackgroundAlertListener();
    expect(stopPartnerAlertService).toHaveBeenCalledTimes(1);

    await adapter.stopBedtimeAlarm();
    expect(stopBedtimeAlarm).toHaveBeenCalledTimes(1);
    expect(Vibration.cancel).toHaveBeenCalledTimes(1);
  });
});
