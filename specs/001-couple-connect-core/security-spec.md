# Security, Privacy & Compliance Specification: Couple Connect

**Feature**: `001-couple-connect-core` | **Date**: 2026-12-04

## 1. Threat Model & Mitigations

| Threat | Mitigation |
| --- | --- |
| **IDOR / Cross-couple data access** | Every query scopes by `principal.userId`; partner IDs are NEVER accepted from client request params — always derived server-side from `couple_pairs WHERE status = 'ACTIVE'`. |
| **Stale partner access after disconnect or revocation** | Disconnecting or toggling sharing off updates PostgreSQL transactionally and notifies via WebSocket; every REST & WebSocket read re-evaluates `CoupleAuthorizationService` against current DB state. |
| **Refresh token theft / replay** | Refresh tokens are 256-bit random opaque tokens stored SHA-256 hashed in `refresh_tokens`, grouped by `token_family_id`. Presenting an already-rotated token revokes the entire `token_family_id`. Mobile stores tokens exclusively in `Expo Secure Store`. |
| **Brute-force login / invite code guessing** | `AuthRateLimitFilter` limits `/api/v1/auth/login`, `/api/v1/auth/password-reset/*`, and `/api/v1/couples/invitations/accept` per IP + account; invite codes use 8 uppercase alphanumeric chars from a `SecureRandom` source (~41 bits entropy) + 24h TTL + max 5 failed attempts lockout. |
| **Privilege escalation / hidden tracking** | Zero `AccessibilityService`; foreground service notification required whenever background GPS runs; Android OS permission states tracked in `device_permissions` and changes surfaced to both partners. |
| **Secret leakage** | All JWT keys, DB passwords, Firebase service account JSON, and Google Maps keys loaded via env vars/CI secrets; structured logs redact `Authorization`, `password`, `refreshToken`, `inviteCode`, and raw coordinates. |

## 2. Authorization & Couple-Permission Matrix

| Endpoint / Action | Auth | Active Couple Required | Partner Sharing Toggle Required |
| --- | --- | --- | --- |
| `/api/v1/auth/*` (except logout) | Public (rate-limited) | No | No |
| `/api/v1/users/me`, `/devices/register`, `/privacy/*` | JWT | No | Self-only |
| `/api/v1/couples/invitations*` | JWT | Must be **unpaired** to create/accept | No |
| `/api/v1/couples/me` (GET/DELETE) | JWT | Yes | No |
| `/api/v1/locations` (POST), `/geofences` | JWT | No (queues self only) | Self consent on device |
| `/api/v1/locations/latest`, `/history?target=PARTNER` | JWT | Yes | Partner `locationSharingEnabled == true` |
| `/api/v1/screen-time/sync`, `/activity/sleep-schedule` | JWT | No | Self OS Usage Access |
| `/api/v1/screen-time/*` (partner slice), `/activity/*` | JWT | Yes | Partner `screenTimeSharingEnabled == true` |
| `/api/v1/dashboard` | JWT | Handles paired/unpaired | Masks disabled partner slices with status |

## 3. Google Play Sensitive Permission Compliance

- **`PACKAGE_USAGE_STATS`**: Prominent in-app disclosure explaining daily & nighttime app duration sharing with a consenting partner; explicit button launching `Settings.ACTION_USAGE_ACCESS_SETTINGS`; never collected without pairing/user activation intent.
- **`ACCESS_BACKGROUND_LOCATION`**: Two-step permission request (foreground first, then dedicated prominent disclosure screen explaining partner map & geofencing before `ACCESS_BACKGROUND_LOCATION` prompt) + permanent foreground service notification + one-tap kill switch in Privacy Settings.
- **Account & Data Deletion**: Available directly inside the mobile app (`Settings -> Privacy & Data -> Delete Account`, `DELETE /api/v1/privacy/account`), meeting Google Play User Data deletion requirements.
