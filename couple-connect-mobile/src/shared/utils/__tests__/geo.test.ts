import {
  buildTileGrid,
  calculateDistanceMeters,
  classifyMotionState,
  formatDistanceLabel,
  getCartoTileUrl,
  latLonToWorldPixel,
  metersPerPixelAtLat,
} from '@/shared/utils/geo';

describe('geo utilities', () => {
  it('computes Haversine distance accurately between District 1 and District 3 HCMC', () => {
    const meters = calculateDistanceMeters(10.7769, 106.7009, 10.7844, 106.6845);
    expect(meters).toBeGreaterThan(1800);
    expect(meters).toBeLessThan(2100);
  });

  it('formats meters under 1km and km above 1km with Vietnamese decimal comma', () => {
    expect(formatDistanceLabel(420)).toBe('420 m');
    expect(formatDistanceLabel(4200)).toBe('4,2 km');
  });

  it('maps origin lat/lon at zoom 0 to center of 256px tile', () => {
    const px = latLonToWorldPixel(0, 0, 0);
    expect(px.x).toBeCloseTo(128, 4);
    expect(px.y).toBeCloseTo(128, 4);
  });

  it('wraps negative x tile coordinate modulo 2^z in Carto Voyager URL', () => {
    const url = getCartoTileUrl(2, -1, 1);
    expect(url).toMatch(/^https:\/\/[a-d]\.basemaps\.cartocdn\.com\/rastertiles\/voyager\/2\/3\/1\.png$/);
  });

  it('computes reasonable metersPerPixelAtLat near equator', () => {
    const mpp = metersPerPixelAtLat(10.7769, 15);
    expect(mpp).toBeGreaterThan(4.5);
    expect(mpp).toBeLessThan(5.0);
  });

  it('projects tile grid center to exact viewport center and produces covering tiles', () => {
    const grid = buildTileGrid(10.7769, 106.7009, 15, 360, 280);
    const center = grid.project(10.7769, 106.7009);
    expect(center.left).toBeCloseTo(180, 4);
    expect(center.top).toBeCloseTo(140, 4);
    expect(grid.tiles.length).toBeGreaterThanOrEqual(4);
    expect(grid.tiles.every((t) => t.size === 256 && t.url.includes('/15/'))).toBe(true);
  });

  it('classifies stationary, walking, and vehicle speeds cleanly', () => {
    expect(classifyMotionState(null)).toEqual({ state: 'STATIONARY', speedKmh: null, label: null });
    expect(classifyMotionState(0.3).state).toBe('STATIONARY');
    expect(classifyMotionState(1.4)).toEqual({
      state: 'WALKING',
      speedKmh: 5,
      label: 'Đang đi bộ',
    });
    expect(classifyMotionState(10)).toEqual({
      state: 'MOVING',
      speedKmh: 36,
      label: 'Đang di chuyển · 36 km/h',
    });
  });
});
