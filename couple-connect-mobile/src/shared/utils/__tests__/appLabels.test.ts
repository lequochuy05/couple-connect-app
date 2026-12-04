import { formatAppDisplayName } from '@/shared/utils/appLabels';

describe('appLabels utilities', () => {
  it('maps popular Android package names to clean human-readable names', () => {
    expect(formatAppDisplayName('com.facebook.katana', 'com.facebook.katana')).toBe('Facebook');
    expect(formatAppDisplayName(null, 'com.google.android.youtube')).toBe('YouTube');
    expect(formatAppDisplayName('com.zing.zalo', 'com.zing.zalo')).toBe('Zalo');
    expect(formatAppDisplayName('com.ss.android.ugc.trill', 'com.ss.android.ugc.trill')).toBe('TikTok');
  });

  it('preserves friendly system labels when they are not package IDs', () => {
    expect(formatAppDisplayName('Ngân hàng VCB', 'com.custom.bank')).toBe('Ngân hàng VCB');
    expect(formatAppDisplayName('Ghi chú cá nhân', 'org.example.notes')).toBe('Ghi chú cá nhân');
  });

  it('humanizes unknown reverse-DNS package IDs instead of showing raw dots', () => {
    expect(formatAppDisplayName('com.example.study_flashcards', 'com.example.study_flashcards')).toBe(
      'Study Flashcards',
    );
    expect(formatAppDisplayName('vn.company.superApp', null)).toBe('Super App');
  });
});
