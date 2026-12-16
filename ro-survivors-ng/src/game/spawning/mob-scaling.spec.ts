import { describe, expect, it } from 'vitest';
import { mobCurveMultiplier, mobDamageRamp, resolveStageScript } from './wave-spawner';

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

describe('怪物等級規則局的難度滑桿', () => {
  it('預設難度改由等級加成取代血量與傷害滑桿，不重複放大', async () => {
    const { createRuntimeMonster } = await import('./wave-spawner');
    const { DEFAULT_DIFFICULTY } = await import('../difficulty');
    const script = { ...resolveStageScript('prontera'), monsterLevelRules: true as const };
    const make = (levelDifficulty: string | undefined, hp: number) => createRuntimeMonster({
      id: 1, defId: 'poring', x: 0, y: 0, elapsedSec: 0, stageTier: 1, gemExpMult: 1, elite: false,
      difficulty: { ...DEFAULT_DIFFICULTY, hp, damage: hp }, script: { ...script, ...(levelDifficulty && { levelDifficulty }) },
    })!;
    expect(make('hell6', 2.5).maxHp).toBe(make('hell6', 1).maxHp);
    expect(make(undefined, 2.5).maxHp).toBeGreaterThan(make(undefined, 1).maxHp);
  });
});

describe('首領套用怪物等級倍率', () => {
  it('只帶 dynamicLevel 也會放大首領的血量、傷害與經驗，不帶關卡腳本倍率', async () => {
    const { createRuntimeMonster } = await import('./wave-spawner');
    const { DEFAULT_DIFFICULTY } = await import('../difficulty');
    const make = (dynamicLevel?: { hp: number; damage: number; exp: number; mobLevel: number }) => createRuntimeMonster({
      id: 1, defId: 'mastering', x: 0, y: 0, elapsedSec: 0, stageTier: 1, gemExpMult: 1, elite: false,
      difficulty: DEFAULT_DIFFICULTY, ...(dynamicLevel && { dynamicLevel }),
    })!;
    const base = make();
    const scaled = make({ hp: 3, damage: 2, exp: 1.5, mobLevel: 20 });
    expect(scaled.maxHp).toBe(base.maxHp * 3);
    expect(scaled.damage).toBe(base.damage * 2);
    expect(scaled.exp).toBeCloseTo(base.exp * 1.5);
  });
});
