import { describe, expect, it } from 'vitest';
import { buildDpsViewFromEntries, formatDamageSince, formatDpsPercent } from './dps-meter.rules';

describe('DPS 計量表純規則（對齊原作 Ha / pC / Dw / fC / SR）', () => {
  it('依原作 fC / SR 規則格式化百分比與首次傷害時間', () => {
    expect(formatDpsPercent(0.074)).toBe('7.4%');
    expect(formatDpsPercent(0.625)).toBe('63%');
    expect(formatDpsPercent(0.625, true)).toBe('62.5%');
    expect(formatDamageSince(125)).toBe('2:05');
  });


  it('計算各來源 DPS、最高單擊、相對百分比並由高至低排序', () => {
    const view = buildDpsViewFromEntries(
      [
        { key: 'magnum', skillKey: 'Magnum Break', damage: 600, maxHit: 180, sinceSec: 20 },
        { key: 'bash', skillKey: 'Bash', damage: 1400, maxHit: 320, sinceSec: 10 },
        { key: 'zero', skillKey: 'Provoke', damage: 0, maxHit: 0, sinceSec: 5 },
      ],
      30.25,
    );

    expect(view.totalDamage).toBe(2000);
    expect(view.totalDps).toBeCloseTo(2000 / 30.25, 4);
    expect(view.entries.reduce((sum, row) => sum + (row.dps ?? 0), 0)).toBeCloseTo(view.totalDps!, 8);
    expect(view.entries).toHaveLength(2);
    expect(view.entries[0]).toMatchObject({
      key: 'bash',
      skillKey: 'Bash',
      damage: 1400,
      dps: 1400 / 30.25,
      maxHit: 320,
      sinceSec: 10,
      ratio: 0.7,
    });
    expect(view.entries[1]).toMatchObject({
      key: 'magnum',
      skillKey: 'Magnum Break',
      damage: 600,
      dps: 600 / 30.25,
      maxHit: 180,
      sinceSec: 20,
      ratio: 0.3,
    });
  });
  it('第一秒也以實際經過時間計算，零秒回傳零 DPS', () => {
    const entries = [{ skillKey: 'Bash', damage: 15, sinceSec: 0.2 }];
    expect(buildDpsViewFromEntries(entries, 0.5).totalDps).toBe(30);
    expect(buildDpsViewFromEntries(entries, 0).totalDps).toBe(0);
  });
});
