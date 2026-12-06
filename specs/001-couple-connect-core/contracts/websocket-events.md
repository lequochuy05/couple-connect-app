# WebSocket Event Contract: Couple Connect

**Protocol**: Raw WebSocket (`WebSocketConfigurer` at `/ws`, TLS `wss://` in production) — chosen over STOMP for lightweight React Native & Android foreground-service compatibility.

## 1. Authentication & Authorization Handshake

1. Client connects to `/ws?token=<accessToken>` (or passes `Authorization: Bearer <accessToken>` in handshake headers).
2. `WebSocketConfig.JwtHandshakeInterceptor` validates the JWT signature and expiration via `JwtTokenProvider` and binds `userId` (`UUID`) to WebSocket session attributes (`RealtimeLocationSocketHandler.ATTR_USER_ID`). Invalid or missing tokens are rejected during handshake.
3. On connection, `RealtimeLocationSocketHandler` tracks active sessions per `userId` (`ConcurrentHashMap<UUID, Set<WebSocketSession>>`).
4. Client sends `"PING"` heartbeat frames; server replies `"PONG"`.

## 2. Server-to-Client Events

Every server-pushed JSON frame uses `{ "type": "<EVENT_TYPE>", "<payloadKey>": <payload> }`:

| Event `type` | Payload Key | Permission Gate | Payload Summary |
| --- | --- | --- | --- |
| `PARTNER_LOCATION_UPDATE` | `location` | Active couple + sender `locationSharingEnabled == true` | `{ latitude, longitude, accuracyMeters, speedMps, recordedAt, source }` |
| `PARTNER_NOTIFICATION` | `notification` | Active couple + recipient ownership | `{ id, type, title, body, isRead, createdAt }` (includes `LOVE_PING`, `BEDTIME_NUDGE`, `WAKEUP_CALL`, geofence/permission alerts) |
| `PARTNER_BATTERY_UPDATE` | `battery` | Active couple | `{ batteryPercent, batteryCharging, updatedAt }` |
| `CARO_GAME_UPDATE` | `game` | Active couple | `CaroGameResponse` (`couplePairId`, `boardSize`, `playerXUserId`, `playerOUserId`, `currentTurnUserId`, `status`, `winnerUserId`, `cells`, `lastMoveRow`, `lastMoveCol`, `winningCells`, `roundNumber`, `scores`, `draws`, `lastMoveAt`) |
| `DECISION_WHEEL_UPDATE` | `wheel` | Active couple | `DecisionWheelResponse` (`couplePairId`, `title`, `options`, `lastSpinId`, `lastWinningIndex`, `lastWinningOption`, `lastSpunByUserId`, `lastSpunAt`) |

## 3. Reconnection & Fallback Rules

- Client (`RealtimeLocationClient.ts` and `PartnerAlertForegroundService.kt`) uses backoff (`2s` -> `5s` -> `15s` -> `30s`) while active; on handshake failure (`onclose` before `onopen`), mobile triggers `refreshAccessToken()` before reconnecting.
- WebSocket is an optimization for foreground/service freshness; TanStack Query invalidation, `refetchInterval` fallback on active games, and periodic REST sync guarantee consistency when disconnected.
