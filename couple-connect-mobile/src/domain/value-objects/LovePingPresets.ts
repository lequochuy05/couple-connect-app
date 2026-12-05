export type LovePingSoundKey =
  | 'ping_cho_can_cai'
  | 'ping_cuc_dang'
  | 'ping_cuc_kit_thui'
  | 'ping_dang_lam_gi'
  | 'ping_e_thuong_a'
  | 'ping_moaz_ly'
  | 'ping_moaz_huy'
  | 'ping_hun_cai_nho'
  | 'ping_nho_cuc_kit'
  | 'ping_nho_hon_thuong';

export interface LovePingPreset {
  label: string;
  soundKey: LovePingSoundKey;
}

export const LOVE_PING_PRESETS: readonly LovePingPreset[] = [
  { label: 'Cho cắn cái', soundKey: 'ping_cho_can_cai' },
  { label: 'Cục dàng ơi', soundKey: 'ping_cuc_dang' },
  { label: 'Cục kít thúi ơi', soundKey: 'ping_cuc_kit_thui' },
  { label: 'Đang làm gì đó', soundKey: 'ping_dang_lam_gi' },
  { label: 'Em Thương Anh', soundKey: 'ping_e_thuong_a' },
  { label: 'Moaz (Congchuaa)', soundKey: 'ping_moaz_ly' },
  { label: 'Moaz (Nô Tài)', soundKey: 'ping_moaz_huy' },
  { label: 'Hun cái nhóooo', soundKey: 'ping_hun_cai_nho' },
  { label: 'Nhớ cục kít', soundKey: 'ping_nho_cuc_kit' },
  { label: 'Nhớ hòn thựn', soundKey: 'ping_nho_hon_thuong' },
] as const;

export function resolveLovePingSoundKey(body: string | null | undefined): LovePingSoundKey {
  const normalized = body?.trim().toLowerCase() ?? '';
  if (normalized.includes('cho cắn cái')) return 'ping_cho_can_cai';
  if (normalized.includes('cục dàng')) return 'ping_cuc_dang';
  if (normalized.includes('cục kít thúi')) return 'ping_cuc_kit_thui';
  if (normalized.includes('đang làm gì')) return 'ping_dang_lam_gi';
  if (normalized.includes('em thương anh')) return 'ping_e_thuong_a';
  if (normalized.includes('congchuaa') || normalized.includes('moaz (ly)')) return 'ping_moaz_ly';
  if (normalized.includes('nô tài') || normalized.includes('moaz (huy)')) return 'ping_moaz_huy';
  if (normalized.includes('hun cái')) return 'ping_hun_cai_nho';
  if (normalized.includes('nhớ cục kít')) return 'ping_nho_cuc_kit';
  if (normalized.includes('nhớ hòn thựn') || normalized.includes('hòn thương')) {
    return 'ping_nho_hon_thuong';
  }
  return 'ping_nho_cuc_kit';
}
