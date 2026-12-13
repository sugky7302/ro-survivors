import { AGI_HASTE_PER_POINT, hasteFactor } from '@game/characters';
import {
  ASPD_MAX, aspdFromIntervalMs, attacksPerSecondFromAspd, attacksPerSecondFromIntervalMs,
  buildAttackSpeedRow,
} from '@game/stages';
import { formatAttackSpeedTotal } from './attack-speed';
import { describe, expect, it } from 'vitest';

/** 與 `attackSpeedBreakdown()` 相同：武器基礎間隔套用自身 AGI 的加速。 */
const selfIntervalMs = (cdBaseMs: number, agi: number) =>
  cdBaseMs * hasteFactor(AGI_HASTE_PER_POINT * agi);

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

  it('角色自帶＝武器基礎加自身 AGI：手杖 AGI 1 → 158、AGI 99 → 175', () => {
    // 自身 AGI 的加速（AGI 1 幾乎沒有加速）：850 ms 換算約 158、每秒 1.2 次。
    const lowAgi = buildAttackSpeedRow(selfIntervalMs(850, 1), 850, 850, 850);
    expect(lowAgi.base).toBe(158);
    expect(attacksPerSecondFromIntervalMs(selfIntervalMs(850, 1))).toBeCloseTo(1.2, 1);
    // AGI 99 ≈ +66.7% 加速，間隔 ×0.6＝510 ms → 174.5 → 175。
    const highAgi = buildAttackSpeedRow(selfIntervalMs(850, 99), 510, 510, 510);
    expect(selfIntervalMs(850, 99)).toBeCloseTo(510, 6);
    expect(highAgi.base).toBe(175);
  });

  it('三欄相加等於總計，四捨五入的誤差留在局內欄', () => {
    // 自身階段（武器＋AGI）300 ms、無裝備階段 260 ms、有裝備 240 ms、總計 200 ms。
    const row = buildAttackSpeedRow(300, 260, 240, 200);
    expect(row.base).toBe(185);
    // 裝備差以「有裝備」相對「無裝備」計算：aspd(240)=188、aspd(260)=187。
    expect(row.gear).toBe(1);
    expect(row.total).toBe(190);
    expect(row.run).toBe(4);
    expect(row.base + row.gear + row.run).toBe(row.total);

    // 未達上限但間隔差異不足 1 ASPD 時，差值會被四捨五入吸收。
    const flat = buildAttackSpeedRow(301, 300, 300, 299);
    expect(flat.base).toBe(185);
    expect(flat.gear).toBe(0);
    expect(flat.run).toBe(0);
    expect(flat.base + flat.gear + flat.run).toBe(flat.total);

    // 總計已達上限時，局內欄吸收多餘的差值。
    const capped = buildAttackSpeedRow(400, 380, 360, 140);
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
