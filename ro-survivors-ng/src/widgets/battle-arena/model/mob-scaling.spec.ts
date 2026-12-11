import { describe, expect, it } from 'vitest';
import { mobCurveMultiplier, mobDamageRamp, resolveStageScript } from './spawning/wave-spawner';

/** 取到小數第三位，方便與 docs/run-exp/PLAN.md 的倍率表對照。 */
const round3 = (value: number) => Math.round(value * 1000) / 1000;

describe('怪物時間縮放（原作 ramp / climb / hpClimb / mobCurve）', () => {
  it('g.damage 在 0、60、450 秒分別為 0.3、約 0.393、1', () => {
    expect(round3(mobDamageRamp(0))).toBe(0.3);
    expect(round3(mobDamageRamp(60))).toBeCloseTo(0.393, 3);
    expect(round3(mobDamageRamp(450))).toBe(1);
    expect(round3(mobDamageRamp(900))).toBe(1);
  });

  it('goblin_camp 套用 payon_cave 曲線：0／3／6／10 分鐘的血量與傷害倍率', () => {
    const script = resolveStageScript('goblin_camp');
    expect(script.mobCurve).toEqual({ like: 'payon_cave', mult: expect.closeTo(1.495, 6) });
    const table = [0, 180, 360, 600].map((time) => {
      const curve = mobCurveMultiplier(script, time);
      return [time, round3(curve.hp), round3(curve.dmg)];
    });
    // 這組數字同時列在 docs/run-exp/PLAN.md 的對照表。
    expect(table).toEqual([
      [0, 0.966, 1.029],
      [180, 1.269, 1.555],
      [360, 1.407, 1.92],
      [600, 1.249, 1.786],
    ]);
  });

  it('沒有 mobCurve 的關卡不會被改變', () => {
    for (const stageId of ['prontera', 'sewer', 'payon_cave']) {
      expect(mobCurveMultiplier(resolveStageScript(stageId), 300)).toEqual({ hp: 1, dmg: 1 });
    }
  });
});
