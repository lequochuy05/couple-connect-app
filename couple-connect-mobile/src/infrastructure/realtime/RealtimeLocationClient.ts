import {
  CaroGameState,
  DecisionWheelState,
  LocationPoint,
  LocationSource,
  NotificationItem,
  PartnerBatteryStatus,
} from '@/domain/entities/models';
import { getAppEnvironment } from '@/shared/config/env';

interface PartnerLocationEvent {
  type?: string;
  location?: {
    latitude: number;
    longitude: number;
    accuracyMeters: number;
    speedMps?: number | null;
    source?: LocationSource;
    recordedAt: string;
  };
  notification?: {
    id: string;
    type: string;
    title: string;
    body: string;
    read: boolean;
    createdAt: string;
  };
  battery?: {
    batteryPercent?: number | null;
    batteryCharging?: boolean | null;
    updatedAt?: string | null;
  };
  game?: CaroGameState;
  wheel?: DecisionWheelState;
  request?: {
    reason?: string;
    requestedAt?: string;
  };
}

export interface RealtimeLocationCallbacks {
  onPartnerLocation: (point: LocationPoint) => void;
  onPartnerNotification?: (notification: NotificationItem) => void;
  onPartnerBattery?: (battery: PartnerBatteryStatus) => void;
  onCaroUpdate?: (game: CaroGameState) => void;
  onWheelUpdate?: (wheel: DecisionWheelState) => void;
  onSyncTelemetryRequest?: (reason: string) => void;
  onConnectionChange?: (connected: boolean) => void;
  onAuthRefreshNeeded?: () => Promise<string | null>;
}

export function buildRealtimeWsUrl(wsBaseUrl: string, accessToken: string): string {
  const separator = wsBaseUrl.includes('?') ? '&' : '?';
  return `${wsBaseUrl}${separator}token=${encodeURIComponent(accessToken)}`;
}

function toLocationPoint(parsed: PartnerLocationEvent): LocationPoint | null {
  if (parsed.type !== 'PARTNER_LOCATION_UPDATE' || !parsed.location) {
    return null;
  }
  const loc = parsed.location;
  if (typeof loc.latitude !== 'number' || typeof loc.longitude !== 'number') {
    return null;
  }
  return {
    latitude: loc.latitude,
    longitude: loc.longitude,
    accuracyMeters: typeof loc.accuracyMeters === 'number' ? loc.accuracyMeters : 15,
    speedMps: typeof loc.speedMps === 'number' ? loc.speedMps : null,
    source: loc.source ?? 'FOREGROUND',
    recordedAt: loc.recordedAt,
  };
}

function toNotificationItem(parsed: PartnerLocationEvent): NotificationItem | null {
  if (parsed.type !== 'PARTNER_NOTIFICATION' || !parsed.notification) {
    return null;
  }
  const n = parsed.notification;
  if (!n.id || !n.title || !n.body) {
    return null;
  }
  return {
    id: String(n.id),
    type: n.type ?? 'GENERAL',
    title: n.title,
    body: n.body,
    read: Boolean(n.read),
    createdAt: n.createdAt ?? new Date().toISOString(),
  };
}

function toBatteryStatus(parsed: PartnerLocationEvent): PartnerBatteryStatus | null {
  if (parsed.type !== 'PARTNER_BATTERY_UPDATE' || !parsed.battery) {
    return null;
  }
  const b = parsed.battery;
  if (typeof b.batteryPercent !== 'number') {
    return null;
  }
  return {
    batteryPercent: b.batteryPercent,
    batteryCharging: typeof b.batteryCharging === 'boolean' ? b.batteryCharging : null,
    updatedAt: b.updatedAt ?? new Date().toISOString(),
  };
}

function toCaroGameState(parsed: PartnerLocationEvent): CaroGameState | null {
  if (parsed.type !== 'CARO_GAME_UPDATE' || !parsed.game || !Array.isArray(parsed.game.cells)) {
    return null;
  }
  return parsed.game;
}

function toDecisionWheelState(parsed: PartnerLocationEvent): DecisionWheelState | null {
  if (parsed.type !== 'DECISION_WHEEL_UPDATE' || !parsed.wheel || !Array.isArray(parsed.wheel.options)) {
    return null;
  }
  return parsed.wheel;
}

function toSyncTelemetryReason(parsed: PartnerLocationEvent): string | null {
  if (parsed.type !== 'SYNC_TELEMETRY_REQUEST') {
    return null;
  }
  const reason = parsed.request?.reason?.trim();
  return reason || 'partner_refresh';
}

function parseJsonEvent(raw: string): PartnerLocationEvent | null {
  if (!raw || raw === 'PONG') {
    return null;
  }
  try {
    return JSON.parse(raw) as PartnerLocationEvent;
  } catch {
    return null;
  }
}

export function parsePartnerLocationMessage(raw: string): LocationPoint | null {
  const parsed = parseJsonEvent(raw);
  return parsed ? toLocationPoint(parsed) : null;
}

export function parsePartnerNotificationMessage(raw: string): NotificationItem | null {
  const parsed = parseJsonEvent(raw);
  return parsed ? toNotificationItem(parsed) : null;
}

export function parsePartnerBatteryMessage(raw: string): PartnerBatteryStatus | null {
  const parsed = parseJsonEvent(raw);
  return parsed ? toBatteryStatus(parsed) : null;
}

export function parseCaroGameMessage(raw: string): CaroGameState | null {
  const parsed = parseJsonEvent(raw);
  return parsed ? toCaroGameState(parsed) : null;
}

export function parseDecisionWheelMessage(raw: string): DecisionWheelState | null {
  const parsed = parseJsonEvent(raw);
  return parsed ? toDecisionWheelState(parsed) : null;
}

export function parseSyncTelemetryRequestMessage(raw: string): string | null {
  const parsed = parseJsonEvent(raw);
  return parsed ? toSyncTelemetryReason(parsed) : null;
}

export class RealtimeLocationClient {
  connect(
    tokenOrProvider: string | (() => Promise<string | null>),
    callbacks: RealtimeLocationCallbacks,
  ): () => void {
    let closedByCaller = false;
    let socket: WebSocket | null = null;
    let pingTimer: ReturnType<typeof setInterval> | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let retryDelayMs = 2_000;
    let openedThisAttempt = false;
    let authRefreshInFlight = false;
    let overrideToken: string | null = null;

    const clearTimers = () => {
      if (pingTimer !== null) {
        clearInterval(pingTimer);
        pingTimer = null;
      }
      if (reconnectTimer !== null) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
    };

    const connectWithToken = (token: string) => {
      if (closedByCaller || typeof WebSocket === 'undefined') {
        return;
      }

      openedThisAttempt = false;
      const url = buildRealtimeWsUrl(getAppEnvironment().wsBaseUrl, token);
      try {
        socket = new WebSocket(url);
      } catch {
        scheduleReconnect();
        return;
      }

      socket.onopen = () => {
        openedThisAttempt = true;
        retryDelayMs = 2_000;
        callbacks.onConnectionChange?.(true);
        if (pingTimer !== null) {
          clearInterval(pingTimer);
        }
        pingTimer = setInterval(() => {
          if (socket && socket.readyState === WebSocket.OPEN) {
            socket.send('PING');
          }
        }, 25_000);
      };

      socket.onmessage = (event) => {
        if (typeof event.data !== 'string') {
          return;
        }
        const parsed = parseJsonEvent(event.data);
        if (!parsed) {
          return;
        }
        switch (parsed.type) {
          case 'PARTNER_LOCATION_UPDATE': {
            const point = toLocationPoint(parsed);
            if (point) callbacks.onPartnerLocation(point);
            break;
          }
          case 'PARTNER_NOTIFICATION': {
            const notification = toNotificationItem(parsed);
            if (notification) callbacks.onPartnerNotification?.(notification);
            break;
          }
          case 'PARTNER_BATTERY_UPDATE': {
            const battery = toBatteryStatus(parsed);
            if (battery) callbacks.onPartnerBattery?.(battery);
            break;
          }
          case 'CARO_GAME_UPDATE': {
            const caro = toCaroGameState(parsed);
            if (caro) callbacks.onCaroUpdate?.(caro);
            break;
          }
          case 'DECISION_WHEEL_UPDATE': {
            const wheel = toDecisionWheelState(parsed);
            if (wheel) callbacks.onWheelUpdate?.(wheel);
            break;
          }
          case 'SYNC_TELEMETRY_REQUEST': {
            const reason = toSyncTelemetryReason(parsed);
            if (reason) callbacks.onSyncTelemetryRequest?.(reason);
            break;
          }
          default:
            break;
        }
      };

      socket.onerror = () => {
        // Close handler handles cleanup and reconnect backoff
      };

      socket.onclose = () => {
        callbacks.onConnectionChange?.(false);
        if (pingTimer !== null) {
          clearInterval(pingTimer);
          pingTimer = null;
        }
        socket = null;
        if (closedByCaller) {
          return;
        }
        if (!openedThisAttempt && callbacks.onAuthRefreshNeeded && !authRefreshInFlight) {
          authRefreshInFlight = true;
          callbacks
            .onAuthRefreshNeeded()
            .then((fresh) => {
              if (fresh) {
                overrideToken = fresh;
              }
            })
            .catch(() => {})
            .finally(() => {
              authRefreshInFlight = false;
              if (!closedByCaller) {
                scheduleReconnect();
              }
            });
          return;
        }
        scheduleReconnect();
      };
    };

    const openSocket = () => {
      if (closedByCaller || typeof WebSocket === 'undefined') {
        return;
      }
      if (overrideToken !== null) {
        const next = overrideToken;
        overrideToken = null;
        connectWithToken(next);
        return;
      }
      if (typeof tokenOrProvider === 'string') {
        connectWithToken(tokenOrProvider);
        return;
      }
      tokenOrProvider()
        .then((resolved) => {
          if (closedByCaller) {
            return;
          }
          if (!resolved) {
            scheduleReconnect();
            return;
          }
          connectWithToken(resolved);
        })
        .catch(() => {
          if (!closedByCaller) {
            scheduleReconnect();
          }
        });
    };

    const scheduleReconnect = () => {
      if (closedByCaller || reconnectTimer !== null) {
        return;
      }
      const delay = retryDelayMs;
      retryDelayMs = Math.min(15_000, retryDelayMs * 2);
      reconnectTimer = setTimeout(() => {
        reconnectTimer = null;
        openSocket();
      }, delay);
    };

    openSocket();

    return () => {
      closedByCaller = true;
      clearTimers();
      if (socket) {
        try {
          socket.close();
        } catch {
          // Ignore close errors during teardown
        }
        socket = null;
      }
      callbacks.onConnectionChange?.(false);
    };
  }
}
