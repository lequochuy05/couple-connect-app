import { MotionState } from '@/domain/entities/models';

const EARTH_RADIUS_METERS = 6_371_000;

function toRadians(deg: number): number {
  return (deg * Math.PI) / 180;
}

/**
 * Computes straight-line Haversine distance in meters between two WGS-84 coordinates.
 */
export function calculateDistanceMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const dLat = toRadians(lat2 - lat1);
  const dLon = toRadians(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRadians(lat1)) *
      Math.cos(toRadians(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_METERS * c;
}

export function formatDistanceLabel(distanceMeters: number): string {
  if (distanceMeters < 1000) {
    return `${Math.round(distanceMeters)} m`;
  }
  return `${(distanceMeters / 1000).toFixed(1).replace('.', ',')} km`;
}

export const TILE_SIZE = 256;
const MAX_MERCATOR_LAT = 85.05112878;
const EARTH_CIRCUMFERENCE_METERS = 40_075_016.686;
const CARTO_SUBDOMAINS = ['a', 'b', 'c', 'd'] as const;

export interface MapTileDescriptor {
  key: string;
  url: string;
  left: number;
  top: number;
  size: number;
}

export function latLonToWorldPixel(
  lat: number,
  lon: number,
  zoom: number,
): { x: number; y: number } {
  const clampedLat = Math.max(-MAX_MERCATOR_LAT, Math.min(MAX_MERCATOR_LAT, lat));
  const worldSize = TILE_SIZE * Math.pow(2, zoom);
  const x = ((lon + 180) / 360) * worldSize;
  const latRad = toRadians(clampedLat);
  const mercN = Math.log(Math.tan(Math.PI / 4 + latRad / 2));
  const y = worldSize / 2 - (worldSize * mercN) / (2 * Math.PI);
  return { x, y };
}

export function metersPerPixelAtLat(lat: number, zoom: number): number {
  const clampedLat = Math.max(-MAX_MERCATOR_LAT, Math.min(MAX_MERCATOR_LAT, lat));
  return (EARTH_CIRCUMFERENCE_METERS * Math.cos(toRadians(clampedLat))) / (TILE_SIZE * Math.pow(2, zoom));
}

export function getCartoTileUrl(z: number, x: number, y: number): string {
  const n = Math.pow(2, z);
  const wrappedX = ((x % n) + n) % n;
  const sub = CARTO_SUBDOMAINS[Math.abs(wrappedX + y) % CARTO_SUBDOMAINS.length];
  return `https://${sub}.basemaps.cartocdn.com/rastertiles/voyager/${z}/${wrappedX}/${y}.png`;
}

export function buildTileGrid(
  centerLat: number,
  centerLon: number,
  zoom: number,
  width: number,
  height: number,
): {
  tiles: MapTileDescriptor[];
  project: (lat: number, lon: number) => { left: number; top: number };
} {
  const centerPx = latLonToWorldPixel(centerLat, centerLon, zoom);
  const originX = centerPx.x - width / 2;
  const originY = centerPx.y - height / 2;

  const minTileX = Math.floor(originX / TILE_SIZE);
  const maxTileX = Math.floor((originX + width) / TILE_SIZE);
  const maxValidTile = Math.pow(2, zoom) - 1;
  const minTileY = Math.max(0, Math.floor(originY / TILE_SIZE));
  const maxTileY = Math.min(maxValidTile, Math.floor((originY + height) / TILE_SIZE));

  const tiles: MapTileDescriptor[] = [];
  for (let ty = minTileY; ty <= maxTileY; ty += 1) {
    for (let tx = minTileX; tx <= maxTileX; tx += 1) {
      tiles.push({
        key: `${zoom}-${tx}-${ty}`,
        url: getCartoTileUrl(zoom, tx, ty),
        left: tx * TILE_SIZE - originX,
        top: ty * TILE_SIZE - originY,
        size: TILE_SIZE,
      });
    }
  }

  return {
    tiles,
    project: (lat: number, lon: number) => {
      const pt = latLonToWorldPixel(lat, lon, zoom);
      return {
        left: pt.x - originX,
        top: pt.y - originY,
      };
    },
  };
}

export function classifyMotionState(speedMps?: number | null): {
  state: MotionState;
  speedKmh: number | null;
  label: string | null;
} {
  if (speedMps === null || speedMps === undefined || !Number.isFinite(speedMps) || speedMps < 0.7) {
    return { state: 'STATIONARY', speedKmh: null, label: null };
  }
  const speedKmh = Math.round(speedMps * 3.6);
  if (speedMps < 3.0) {
    return { state: 'WALKING', speedKmh, label: 'Đang đi bộ' };
  }
  return {
    state: 'MOVING',
    speedKmh,
    label: `Đang di chuyển · ${speedKmh} km/h`,
  };
}

export interface PathDistanceSample {
  latitude: number;
  longitude: number;
  accuracyMeters: number;
  recordedAt: string;
}

const MAX_RELIABLE_ACCURACY_METERS = 80;
const MIN_MOVEMENT_STEP_METERS = 25;
const MAX_IMPLAUSIBLE_SPEED_MPS = 55; // ~198 km/h spike guard

/**
 * Sums genuine movement distance across a chronological sequence of GPS points
 * while filtering out low-accuracy indoor Wi-Fi/cell jumps and stationary jitter.
 */
export function calculateFilteredPathDistanceMeters(
  points: readonly PathDistanceSample[],
): number {
  const reliable = points.filter(
    (p) =>
      Number.isFinite(p.latitude) &&
      Number.isFinite(p.longitude) &&
      Number.isFinite(p.accuracyMeters) &&
      p.accuracyMeters >= 0 &&
      p.accuracyMeters <= MAX_RELIABLE_ACCURACY_METERS,
  );

  if (reliable.length < 2) {
    return 0;
  }

  let totalMeters = 0;
  let anchor = reliable[0]!;
  let anchorTimeMs = Date.parse(anchor.recordedAt);

  for (let i = 1; i < reliable.length; i += 1) {
    const curr = reliable[i]!;
    const stepMeters = calculateDistanceMeters(
      anchor.latitude,
      anchor.longitude,
      curr.latitude,
      curr.longitude,
    );

    const driftFloor = Math.max(
      MIN_MOVEMENT_STEP_METERS,
      Math.min(60, (anchor.accuracyMeters + curr.accuracyMeters) * 0.6),
    );
    if (stepMeters < driftFloor) {
      continue;
    }

    const currTimeMs = Date.parse(curr.recordedAt);
    if (Number.isFinite(anchorTimeMs) && Number.isFinite(currTimeMs) && currTimeMs > anchorTimeMs) {
      const dtSeconds = (currTimeMs - anchorTimeMs) / 1000;
      if (dtSeconds < 120 && stepMeters / dtSeconds > MAX_IMPLAUSIBLE_SPEED_MPS) {
        continue;
      }
    }

    totalMeters += stepMeters;
    anchor = curr;
    anchorTimeMs = currTimeMs;
  }

  return totalMeters;
}
