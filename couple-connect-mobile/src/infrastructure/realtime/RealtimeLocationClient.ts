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
}

export interface RealtimeLocationCallbacks {
  onPartnerLocation: (point: LocationPoint) => void;
  onPartnerNotification?: (notification: NotificationItem) => void;
  onPartnerBattery?: (battery: PartnerBatteryStatus) => void;
  onCaroUpdate?: (game: CaroGameState) => void;
  onWheelUpdate?: (wheel: DecisionWheelState) => void;
  onConnectionChange?: (connected: boolean) => void;
  onAuthRefreshNeeded?: () => Promise<string | null>;
}

export function buildRealtimeWsUrl(wsBaseUrl: string, accessToken: string): string {
  const separator = wsBaseUrl.includes('?') ? '&' : '?';
  return `${wsBaseUrl}${separator}token=${encodeURIComponent(accessToken)}`;
}

export function parsePartnerLocationMessage(raw: string): LocationPoint | null {
  if (!raw || raw === 'PONG') {
    return null;
  }
  try {
    const parsed = JSON.parse(raw) as PartnerLocationEvent;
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
  } catch {
    return null;
  }
}

export function parsePartnerNotificationMessage(raw: string): NotificationItem | null {
  if (!raw || raw === 'PONG') {
    return null;
  }
  try {
    const parsed = JSON.parse(raw) as PartnerLocationEvent;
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
  } catch {
    return null;
  }
}

export function parsePartnerBatteryMessage(raw: string): PartnerBatteryStatus | null {
  if (!raw || raw === 'PONG') {
    return null;
  }
  try {
    const parsed = JSON.parse(raw) as PartnerLocationEvent;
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
  } catch {
    return null;
  }
}

export function parseCaroGameMessage(raw: string): CaroGameState | null {
  if (!raw || raw === 'PONG') {
    return null;
  }
  try {
    const parsed = JSON.parse(raw) as PartnerLocationEvent;
    if (parsed.type !== 'CARO_GAME_UPDATE' || !parsed.game || !Array.isArray(parsed.game.cells)) {
      return null;
    }
    return parsed.game;
  } catch {
    return null;
  }
}

export function parseDecisionWheelMessage(raw: string): DecisionWheelState | null {
  if (!raw || raw === 'PONG') {
    return null;
  }
  try {
    const parsed = JSON.parse(raw) as PartnerLocationEvent;
    if (parsed.type !== 'DECISION_WHEEL_UPDATE' || !parsed.wheel || !Array.isArray(parsed.wheel.options)) {
      return null;
    }
    return parsed.wheel;
  } catch {
    return null;
  }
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
        const point = parsePartnerLocationMessage(event.data);
        if (point) {
          callbacks.onPartnerLocation(point);
          return;
        }
        const notification = parsePartnerNotificationMessage(event.data);
        if (notification) {
          callbacks.onPartnerNotification?.(notification);
          return;
        }
        const battery = parsePartnerBatteryMessage(event.data);
        if (battery) {
          callbacks.onPartnerBattery?.(battery);
          return;
        }
        const caro = parseCaroGameMessage(event.data);
        if (caro) {
          callbacks.onCaroUpdate?.(caro);
          return;
        }
        const wheel = parseDecisionWheelMessage(event.data);
        if (wheel) {
          callbacks.onWheelUpdate?.(wheel);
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
