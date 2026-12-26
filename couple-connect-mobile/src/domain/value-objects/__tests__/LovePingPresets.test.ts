import {
  LOVE_PING_PRESETS,
  resolveLovePingSoundKey,
} from '@/domain/value-objects/LovePingPresets';

describe('LovePingPresets', () => {
  it('contains all 17 voice presets and resolves every label to its raw soundKey without collisions', () => {
    expect(LOVE_PING_PRESETS).toHaveLength(17);
    for (const preset of LOVE_PING_PRESETS) {
      expect(resolveLovePingSoundKey(preset.label)).toBe(preset.soundKey);
    }
    expect(resolveLovePingSoundKey('Love cục dàng')).toBe('ping_love_cuc_dang');
    expect(resolveLovePingSoundKey('Cục Dàng ơi')).toBe('ping_cuc_dang');
    expect(resolveLovePingSoundKey('Love kít thúi')).toBe('ping_love_kit_thui');
    expect(resolveLovePingSoundKey('Cục kít thúi ơi')).toBe('ping_cuc_kit_thui');
    expect(resolveLovePingSoundKey('Cho cắn cái')).toBe('ping_cho_can_cai');
    expect(resolveLovePingSoundKey('Moaz (Congchuaa)')).toBe('ping_moaz_ly');
    expect(resolveLovePingSoundKey('Moaz (Nô Tài)')).toBe('ping_moaz_huy');
    expect(resolveLovePingSoundKey('Moazz (nô tài)')).toBe('ping_moaz_huy');
    expect(resolveLovePingSoundKey('unknown')).toBe('ping_nho_cuc_kit');
  });
});
