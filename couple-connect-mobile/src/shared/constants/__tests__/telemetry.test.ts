import { NIGHTTIME_DISCLAIMER, TELEMETRY_STATUS_LABELS } from '@/shared/constants/telemetry';

describe('telemetry constants', () => {
  it('contains strictly factual telemetry labels without awake/asleep inference', () => {
    const allText = [
      NIGHTTIME_DISCLAIMER,
      ...Object.values(TELEMETRY_STATUS_LABELS),
    ]
      .join(' ')
      .toLowerCase();

    expect(allText).not.toContain('đang ngủ');
    expect(allText).not.toContain('đang thức');
    expect(allText).not.toContain('awake');
    expect(allText).not.toContain('asleep');
  });
});
