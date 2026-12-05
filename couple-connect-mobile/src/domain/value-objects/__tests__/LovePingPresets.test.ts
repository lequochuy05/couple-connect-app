import {
  LOVE_PING_PRESETS,
  resolveLovePingSoundKey,
} from '@/domain/value-objects/LovePingPresets';

describe('LovePingPresets', () => {
  it('contains all 10 voice presets and resolves every label to its raw soundKey', () => {
    expect(LOVE_PING_PRESETS).toHaveLength(10);
    for (const preset of LOVE_PING_PRESETS) {
      expect(resolveLovePingSoundKey(preset.label)).toBe(preset.soundKey);
    }
    expect(resolveLovePingSoundKey('Moaz (Congchuaa)')).toBe('ping_moaz_ly');
    expect(resolveLovePingSoundKey('Moaz (Nô Tài)')).toBe('ping_moaz_huy');
    expect(resolveLovePingSoundKey('unknown')).toBe('ping_nho_cuc_kit');
  });
});
