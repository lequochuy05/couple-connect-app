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
  | 'ping_nho_hon_thuong'
  | 'ping_do_iu_oi'
  | 'ping_e_ngu_ngon'
  | 'ping_love_kit_thui'
  | 'ping_love_cuc_dang'
  | 'ping_sao_sang'
  | 'ping_tung_tin'
  | 'ping_xuan_den';

export interface LovePingPreset {
  label: string;
  soundKey: LovePingSoundKey;
}

export const LOVE_PING_PRESETS: readonly LovePingPreset[] = [
  { label: 'Cho cắn cái nhó', soundKey: 'ping_cho_can_cai' },
  { label: 'Cục Dàng ơi', soundKey: 'ping_cuc_dang' },
  { label: 'Cục kít thúi ơi', soundKey: 'ping_cuc_kit_thui' },
  { label: 'Đang làm gì đó', soundKey: 'ping_dang_lam_gi' },
  { label: 'Em Thương Anh', soundKey: 'ping_e_thuong_a' },
  { label: 'Moaz (Congchuaa)', soundKey: 'ping_moaz_ly' },
  { label: 'Moazz (nô tài)', soundKey: 'ping_moaz_huy' },
  { label: 'Hun cái nhóooo', soundKey: 'ping_hun_cai_nho' },
  { label: 'Nhớ cục kít', soundKey: 'ping_nho_cuc_kit' },
  { label: 'Nhớ hòn thựn', soundKey: 'ping_nho_hon_thuong' },
  { label: 'Dợ ơi', soundKey: 'ping_do_iu_oi' },
  { label: 'E ngủ ngon nhó', soundKey: 'ping_e_ngu_ngon' },
  { label: 'Love kít thúi', soundKey: 'ping_love_kit_thui' },
  { label: 'Love cục dàng', soundKey: 'ping_love_cuc_dang' },
  { label: 'Sao sáng', soundKey: 'ping_sao_sang' },
  { label: 'Tùng tìnn', soundKey: 'ping_tung_tin' },
  { label: 'Xuân đã đến bên emmm', soundKey: 'ping_xuan_den' },
] as const;

export function resolveLovePingSoundKey(body: string | null | undefined): LovePingSoundKey {
  const normalized = body?.trim().toLowerCase() ?? '';
  if (normalized.includes('love cục dàng')) return 'ping_love_cuc_dang';
  if (normalized.includes('love kít thúi')) return 'ping_love_kit_thui';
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
  if (normalized.includes('dợ ơi')) return 'ping_do_iu_oi';
  if (normalized.includes('ngủ ngon')) return 'ping_e_ngu_ngon';
  if (normalized.includes('sao sáng')) return 'ping_sao_sang';
  if (normalized.includes('tùng tìn')) return 'ping_tung_tin';
  if (normalized.includes('xuân đã đến')) return 'ping_xuan_den';
  return 'ping_nho_cuc_kit';
}
