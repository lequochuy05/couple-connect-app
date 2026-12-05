import {
  buildRealtimeWsUrl,
  parsePartnerBatteryMessage,
  parsePartnerLocationMessage,
  parsePartnerNotificationMessage,
  RealtimeLocationClient,
} from '@/infrastructure/realtime/RealtimeLocationClient';

describe('RealtimeLocationClient', () => {
  it('builds WebSocket URL with encoded JWT token query parameter', () => {
    expect(buildRealtimeWsUrl('wss://example.com/ws', 'abc.def+123')).toBe(
      'wss://example.com/ws?token=abc.def%2B123',
    );
  });

  it('parses PARTNER_LOCATION_UPDATE frames including speedMps and ignores PONG/invalid payloads', () => {
    expect(parsePartnerLocationMessage('PONG')).toBeNull();
    expect(parsePartnerLocationMessage('not-json')).toBeNull();

    const point = parsePartnerLocationMessage(
      JSON.stringify({
        type: 'PARTNER_LOCATION_UPDATE',
        location: {
          latitude: 10.7769,
          longitude: 106.7009,
          accuracyMeters: 9,
          speedMps: 5.4,
          source: 'BACKGROUND_FGS',
          recordedAt: '2026-12-04T11:30:00Z',
        },
      }),
    );

    expect(point).toEqual({
      latitude: 10.7769,
      longitude: 106.7009,
      accuracyMeters: 9,
      speedMps: 5.4,
      source: 'BACKGROUND_FGS',
      recordedAt: '2026-12-04T11:30:00Z',
    });
  });

  it('dispatches updates through WebSocket and cleans up on unsubscribe', () => {
    const closeMock = jest.fn();
    const createdInstance: {
      onopen?: () => void;
      onmessage?: (evt: { data: string }) => void;
      onclose?: () => void;
      close: () => void;
      readyState: number;
    } = {
      readyState: 1,
      close: closeMock,
    };

    const OriginalWs = global.WebSocket;
    (global as unknown as { WebSocket: unknown }).WebSocket = jest.fn(() => createdInstance);

    try {
      const client = new RealtimeLocationClient();
      const onPartnerLocation = jest.fn();
      const onPartnerNotification = jest.fn();
      const onPartnerBattery = jest.fn();
      const onConnectionChange = jest.fn();

      const disconnect = client.connect('jwt-token', {
        onPartnerLocation,
        onPartnerNotification,
        onPartnerBattery,
        onConnectionChange,
      });
      expect(global.WebSocket).toHaveBeenCalledWith(expect.stringContaining('token=jwt-token'));

      createdInstance.onopen?.();
      expect(onConnectionChange).toHaveBeenCalledWith(true);

      createdInstance.onmessage?.({
        data: JSON.stringify({
          type: 'PARTNER_LOCATION_UPDATE',
          location: {
            latitude: 10.78,
            longitude: 106.7,
            accuracyMeters: 10,
            speedMps: 2.1,
            source: 'FOREGROUND',
            recordedAt: '2026-12-04T11:31:00Z',
          },
        }),
      });
      expect(onPartnerLocation).toHaveBeenCalledTimes(1);

      const notifRaw = JSON.stringify({
        type: 'PARTNER_NOTIFICATION',
        notification: {
          id: 'notif-1',
          type: 'BEDTIME_REMINDER',
          title: 'Nhắc đi ngủ từ Huy',
          body: 'Ngủ sớm nha',
          read: false,
          createdAt: '2026-12-04T13:00:00Z',
        },
      });
      expect(parsePartnerNotificationMessage(notifRaw)?.title).toBe('Nhắc đi ngủ từ Huy');
      createdInstance.onmessage?.({ data: notifRaw });
      expect(onPartnerNotification).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'notif-1', type: 'BEDTIME_REMINDER' }),
      );

      const batteryRaw = JSON.stringify({
        type: 'PARTNER_BATTERY_UPDATE',
        battery: {
          batteryPercent: 72,
          batteryCharging: true,
          updatedAt: '2026-12-05T02:15:00Z',
        },
      });
      expect(parsePartnerBatteryMessage(batteryRaw)).toEqual({
        batteryPercent: 72,
        batteryCharging: true,
        updatedAt: '2026-12-05T02:15:00Z',
      });
      createdInstance.onmessage?.({ data: batteryRaw });
      expect(onPartnerBattery).toHaveBeenCalledWith({
        batteryPercent: 72,
        batteryCharging: true,
        updatedAt: '2026-12-05T02:15:00Z',
      });

      disconnect();
      expect(closeMock).toHaveBeenCalledTimes(1);
      expect(onConnectionChange).toHaveBeenLastCalledWith(false);
    } finally {
      (global as unknown as { WebSocket: unknown }).WebSocket = OriginalWs;
    }
  });
});
