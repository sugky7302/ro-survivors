import { describe, expect, it } from 'vitest';
import {
  ASPD_MAX,
  aspdFromIntervalMs,
  attacksPerSecondFromAspd,
  attacksPerSecondFromIntervalMs,
  buildAttackSpeedRow,
  formatAttackSpeedTotal,
} from './attack-speed';

/** 以假字典驗證總計欄的溢出後綴，不依賴 i18n 服務。 */
const template = (key: string, args: Readonly<Record<string, string | number>>) =>
  key === 'battle.stats.attackSpeedOverflow' ? `${args['value']} | 普攻 ${args['multiplier']}x` : key;

describe('攻擊速度（ASPD）換算', () => {
  it('ASPD = 200 − 間隔 ÷ 20，並與每秒次數互換', () => {
    expect(aspdFromIntervalMs(200)).toBe(190);
    expect(aspdFromIntervalMs(140)).toBe(ASPD_MAX);
    expect(aspdFromIntervalMs(500)).toBe(175);
    // 畫面顯示的每秒次數＝1000 ÷ 間隔；由 ASPD 反推時用 50 ÷ (200 − ASPD)。
    expect(attacksPerSecondFromIntervalMs(200)).toBeCloseTo(5, 6);
    expect(attacksPerSecondFromIntervalMs(140)).toBeCloseTo(7.142857, 5);
    expect(attacksPerSecondFromAspd(190)).toBeCloseTo(5, 6);
    expect(attacksPerSecondFromAspd(ASPD_MAX)).toBeCloseTo(7.142857, 5);
  });

  it('ASPD 上限 193、下限 0，並四捨五入成整數', () => {
    expect(aspdFromIntervalMs(1)).toBe(193);
    expect(aspdFromIntervalMs(100)).toBe(193);
    expect(aspdFromIntervalMs(141)).toBe(193);
    expect(aspdFromIntervalMs(150)).toBe(193);
    expect(aspdFromIntervalMs(160)).toBe(192);
    expect(aspdFromIntervalMs(4000)).toBe(0);
    expect(aspdFromIntervalMs(4999)).toBe(0);
    expect(aspdFromIntervalMs(Number.NaN)).toBe(ASPD_MAX);
  });

  it('三欄相加等於總計，四捨五入的誤差留在局內欄', () => {
    const row = buildAttackSpeedRow(300, 260, 200);
    expect(row.base).toBe(185);
    expect(row.gear).toBe(2);
    expect(row.total).toBe(190);
    expect(row.run).toBe(3);
    expect(row.base + row.gear + row.run).toBe(row.total);

    // 未達上限但間隔差異不足 1 ASPD 時，差值會被四捨五入吸收。
    const flat = buildAttackSpeedRow(301, 300, 299);
    expect(flat.base).toBe(185);
    expect(flat.gear).toBe(0);
    expect(flat.run).toBe(0);
    expect(flat.base + flat.gear + flat.run).toBe(flat.total);

    // 總計已達上限時，局內欄吸收多餘的差值。
    const capped = buildAttackSpeedRow(400, 380, 140);
    expect(capped.total).toBe(ASPD_MAX);
    expect(capped.base + capped.gear + capped.run).toBe(ASPD_MAX);
  });

  it('總計欄在有溢出時補上實際普攻傷害倍率', () => {
    const value = '193（7.1 次/s）';
    expect(formatAttackSpeedTotal(value, undefined, template, String)).toBe(value);
    expect(formatAttackSpeedTotal(value, 1.5, template, (n) => String(n))).toBe('193（7.1 次/s） | 普攻 1.5x');
    expect(formatAttackSpeedTotal(value, 1.25, template, (n) => n.toFixed(2))).toBe('193（7.1 次/s） | 普攻 1.25x');
  });
});
