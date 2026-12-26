import {
  buildRealtimeWsUrl,
  parseCaroGameMessage,
  parseDecisionWheelMessage,
  parsePartnerBatteryMessage,
  parsePartnerLocationMessage,
  parsePartnerNotificationMessage,
  parseSyncTelemetryRequestMessage,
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
      const onSyncTelemetryRequest = jest.fn();
      const onConnectionChange = jest.fn();

      const disconnect = client.connect('jwt-token', {
        onPartnerLocation,
        onPartnerNotification,
        onPartnerBattery,
        onSyncTelemetryRequest,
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

      const syncRaw = JSON.stringify({
        type: 'SYNC_TELEMETRY_REQUEST',
        request: {
          reason: 'partner_manual_refresh',
          requestedAt: '2026-12-26T12:00:00Z',
        },
      });
      expect(parseSyncTelemetryRequestMessage(syncRaw)).toBe('partner_manual_refresh');
      expect(parseSyncTelemetryRequestMessage(JSON.stringify({ type: 'OTHER' }))).toBeNull();
      createdInstance.onmessage?.({ data: syncRaw });
      expect(onSyncTelemetryRequest).toHaveBeenCalledWith('partner_manual_refresh');

      disconnect();
      expect(closeMock).toHaveBeenCalledTimes(1);
      expect(onConnectionChange).toHaveBeenLastCalledWith(false);
    } finally {
      (global as unknown as { WebSocket: unknown }).WebSocket = OriginalWs;
    }
  });

  it('refreshes expired token on failed-before-open close and reconnects with new token', async () => {
    jest.useFakeTimers();
    const instances: Array<{
      onopen?: () => void;
      onclose?: () => void;
      close: () => void;
      readyState: number;
    }> = [];

    const OriginalWs = global.WebSocket;
    (global as unknown as { WebSocket: unknown }).WebSocket = jest.fn(() => {
      const inst = { readyState: 0, close: jest.fn() };
      instances.push(inst);
      return inst;
    });

    try {
      const client = new RealtimeLocationClient();
      const onAuthRefreshNeeded = jest.fn().mockResolvedValue('fresh-jwt-2');
      const tokenProvider = jest.fn().mockResolvedValue('expired-jwt-1');

      const disconnect = client.connect(tokenProvider, {
        onPartnerLocation: jest.fn(),
        onAuthRefreshNeeded,
      });

      await Promise.resolve();
      expect(global.WebSocket).toHaveBeenCalledWith(expect.stringContaining('token=expired-jwt-1'));

      // Simulate handshake failure before onopen
      instances[0]?.onclose?.();
      expect(onAuthRefreshNeeded).toHaveBeenCalledTimes(1);

      for (let i = 0; i < 6; i += 1) {
        await Promise.resolve();
      }
      jest.advanceTimersByTime(2_100);

      expect(global.WebSocket).toHaveBeenCalledWith(expect.stringContaining('token=fresh-jwt-2'));
      disconnect();
    } finally {
      jest.useRealTimers();
      (global as unknown as { WebSocket: unknown }).WebSocket = OriginalWs;
    }
  });

  it('parses CARO_GAME_UPDATE and DECISION_WHEEL_UPDATE frames', () => {
    const caroRaw = JSON.stringify({
      type: 'CARO_GAME_UPDATE',
      game: {
        couplePairId: 'pair-1',
        boardSize: 15,
        playerXUserId: 'u1',
        playerOUserId: 'u2',
        currentTurnUserId: 'u2',
        status: 'PLAYING',
        winnerUserId: null,
        cells: Array(225).fill(''),
        lastMoveRow: 7,
        lastMoveCol: 7,
        winningCells: [],
        roundNumber: 1,
        scores: { u1: 0, u2: 0 },
        draws: 0,
        lastMoveAt: '2026-12-05T03:00:00Z',
      },
    });
    const caro = parseCaroGameMessage(caroRaw);
    expect(caro?.couplePairId).toBe('pair-1');
    expect(caro?.lastMoveRow).toBe(7);
    expect(parseCaroGameMessage(JSON.stringify({ type: 'OTHER' }))).toBeNull();

    const wheelRaw = JSON.stringify({
      type: 'DECISION_WHEEL_UPDATE',
      wheel: {
        couplePairId: 'pair-1',
        title: 'Hôm nay ăn gì?',
        options: ['Bún bò', 'Trà sữa'],
        lastSpinId: 'spin-1',
        lastWinningIndex: 1,
        lastWinningOption: 'Trà sữa',
        lastSpunByUserId: 'u1',
        lastSpunAt: '2026-12-05T03:01:00Z',
      },
    });
    const wheel = parseDecisionWheelMessage(wheelRaw);
    expect(wheel?.lastWinningOption).toBe('Trà sữa');
    expect(wheel?.options).toEqual(['Bún bò', 'Trà sữa']);
    expect(parseDecisionWheelMessage(JSON.stringify({ type: 'OTHER' }))).toBeNull();
  });
});
