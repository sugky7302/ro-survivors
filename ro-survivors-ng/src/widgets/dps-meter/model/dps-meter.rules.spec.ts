import { describe, expect, it } from 'vitest';
import {
  buildDpsViewFromEntries,
  computeDpsBarStyle,
  formatDamageSince,
  formatDpsPercent,
} from './dps-meter.rules';

describe('DPS 計量表純規則（對齊原作 Ha / pC / Dw / fC / SR）', () => {
  it('依原作 fC / SR 規則格式化百分比與首次傷害時間', () => {
    expect(formatDpsPercent(0.074)).toBe('7.4%');
    expect(formatDpsPercent(0.625)).toBe('63%');
    expect(formatDpsPercent(0.625, true)).toBe('62.5%');
    expect(formatDamageSince(125)).toBe('2:05');
  });

  it('依傷害占比配色，深藍滿列的實際明度至多 54%', () => {
    expect(computeDpsBarStyle(0.1, 20)).toMatchObject({ light: 74, dark: false, full: false });
    expect(computeDpsBarStyle(0.45, 70)).toMatchObject({ light: 48, dark: true, full: false });
    expect(computeDpsBarStyle(0.33, 95)).toMatchObject({ full: false, background: 'hsl(222, 62%, 57%)' });
    expect(computeDpsBarStyle(0.33, 100)).toMatchObject({ full: true, background: 'hsl(222, 62%, 54%)' });
    expect(computeDpsBarStyle(0.6, 100)).toMatchObject({
      light: 36,
      dark: true,
      full: true,
      background: 'hsl(222, 62%, 36%)',
    });
  });

  it('計算各來源 DPS、最高單擊、相對百分比並由高至低排序', () => {
    const view = buildDpsViewFromEntries(
      [
        { key: 'magnum', skillKey: 'Magnum Break', damage: 600, maxHit: 180, sinceSec: 20 },
        { key: 'bash', skillKey: 'Bash', damage: 1400, maxHit: 320, sinceSec: 10 },
        { key: 'zero', skillKey: 'Provoke', damage: 0.4, maxHit: 0, sinceSec: 5 },
      ],
      30,
    );

    expect(view.totalDamage).toBe(2000);
    expect(view.totalDps).toBeCloseTo(2000 / 30, 4);
    expect(view.entries).toHaveLength(2);
    expect(view.entries[0]).toMatchObject({
      key: 'bash',
      skillKey: 'Bash',
      damage: 1400,
      dps: 70, // 1400 / (30 - 10)
      maxHit: 320,
      sinceSec: 10,
      ratio: 0.7,
    });
    expect(view.entries[1]).toMatchObject({
      key: 'magnum',
      skillKey: 'Magnum Break',
      damage: 600,
      dps: 60, // 600 / (30 - 20)
      maxHit: 180,
      sinceSec: 20,
      ratio: 0.3,
    });
  });
});
