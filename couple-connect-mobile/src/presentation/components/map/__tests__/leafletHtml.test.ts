import { buildLeafletMapHtml } from '@/presentation/components/map/leafletHtml';

describe('buildLeafletMapHtml', () => {
  it('embeds Leaflet 1.9.4, non-watermarked Esri street & satellite layers, and incremental JS hooks', () => {
    const html = buildLeafletMapHtml();
    expect(html).toContain('leaflet@1.9.4');
    expect(html).toContain('World_Street_Map/MapServer/tile');
    expect(html).toContain('World_Imagery/MapServer/tile');
    expect(html).toContain('World_Transportation/MapServer/tile');
    expect(html).not.toContain('basemaps.cartocdn.com');
    expect(html).toContain('window.updateCoupleMap');
    expect(html).toContain('window.setCoupleMapLayer');
    expect(html).toContain('window.focusCoupleTarget');
    expect(html).toContain('couplePulse');
  });
});
