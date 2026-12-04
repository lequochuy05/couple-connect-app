# WebSocket STOMP Event Contract: Couple Connect

**Protocol**: STOMP over WebSocket (`/ws` endpoint; SockJS fallback disabled for React Native native WebSocket, TLS `wss://` in production)

## 1. Authentication & Authorization Handshake

1. Client connects to `/ws` passing `Authorization: Bearer <accessToken>` in the STOMP `CONNECT` frame headers.
2. `WebSocketAuthChannelInterceptor` validates the JWT signature, expiration, and `account_status == ACTIVE`, binding the `UserPrincipal` to the STOMP session.
3. On `SUBSCRIBE`:
   - User-scoped destinations `/user/queue/events` are permitted only for the authenticated `UserPrincipal`.
   - Couple-scoped topics `/topic/couples/{pairId}` verify that `{pairId}` is an `ACTIVE` `couple_pairs` row where `user_a_id == principal.id || user_b_id == principal.id`; unauthorized subscriptions are rejected immediately with a STOMP `ERROR` frame.

## 2. Server-to-Client Events

Every event envelope has the uniform shape:
```json
{
  "eventId": "uuid",
  "eventType": "PARTNER_LOCATION_UPDATED",
  "occurredAt": "2026-12-04T15:30:00Z",
  "payload": {}
}
```

| Event Type | Destination | Permission Gate | Payload Summary |
| --- | --- | --- | --- |
| `PARTNER_LOCATION_UPDATED` | `/user/queue/events` (recipient = partner) | Active couple + sender `location_sharing_enabled == true` | `{ latitude, longitude, accuracyMeters, recordedAt, source, distanceMeters }` |
| `PARTNER_SCREEN_TIME_SYNCED` | `/user/queue/events` (recipient = partner) | Active couple + sender `screen_time_sharing_enabled == true` | `{ localDate, totalForegroundMs, postBedtimeUsageMs, lastRecordedActivityAt, telemetryStatus }` |
| `PARTNER_PERMISSION_CHANGED` | `/user/queue/events` (recipient = partner) | Active couple | `{ locationSharingEnabled, screenTimeSharingEnabled, osLocationStatus, osUsageAccessStatus, changedAt }` |
| `GEOFENCE_TRANSITION` | `/user/queue/events` (recipient = partner) | Active couple + `location_sharing_enabled` + `geofence_alerts_enabled` | `{ geofenceLabel, transition, occurredAt }` |
| `COUPLE_INVITATION_RECEIVED` | `/user/queue/events` (recipient = target user) | Valid target email match | `{ invitationId, inviterDisplayName, expiresAt }` |
| `COUPLE_STATUS_CHANGED` | `/user/queue/events` (both users) | Membership in pair | `{ pairId, status: "ACTIVE" \| "DISCONNECTED", changedAt }` |
| `NOTIFICATION_CREATED` | `/user/queue/events` (recipient) | Recipient ownership | `{ notificationId, type, title, body, createdAt }` |

## 3. Reconnection & Fallback Rules

- Client uses exponential backoff (`2s`, `5s`, `15s`, `30s`, capped at `60s`) while app is in foreground, refreshing expired access tokens before reconnecting.
- WebSocket is strictly an optimization for foreground freshness; TanStack Query invalidation + periodic REST polling/pull-to-refresh guarantees consistency whenever WebSocket is disconnected or backgrounded.
