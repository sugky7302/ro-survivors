import { describe, expect, it } from 'vitest';

import { DEFAULT_DIFFICULTY } from '../difficulty/difficulty.catalog';
import { createRuntimeMonster, resolveStageScript } from './wave-spawner';

/** 以正常難度生成一隻普通怪，供比對原作量測和舊規則。 */
function spawn(stageId: string, defId: string, elapsedSec: number, stageRampRules: boolean) {
  const script = resolveStageScript(stageId, false, true, true, stageRampRules);
  return createRuntimeMonster({ id: 1, defId, x: 1000, y: 1000, elapsedSec, difficulty: DEFAULT_DIFFICULTY,
    stageTier: script.stageTier, gemExpMult: script.gemExpMult, elite: false, script })!;
}

describe('原作關卡爬升', () => {
  it.each([
    ['prontera', 'poring', 0, 29, 3, 1],
    ['prontera', 'poring', 60, 36, 3, 1],
    ['prontera', 'poring', 150, 61, 4, 1.6],
    ['prontera', 'poring', 180, 94, 5, 2.4],
    ['sewer', 'thief_bug', 0, 48, 5, 1.7333333333],
    ['sewer', 'thief_bug', 60, 124, 5, 2.475],
    ['sewer', 'thief_bug', 150, 324, 9, 3.875],
    ['sewer', 'thief_bug', 180, 395, 9, 4.25],
  ] as const)('%s 的 %s 在第 %i 秒沿用原作的血量、傷害與結晶經驗',
    (stage, monster, elapsedSec, maxHp, damage, gemExp) => {
      const mob = spawn(stage, monster, elapsedSec, true);
      expect([mob.maxHp, mob.damage]).toEqual([maxHp, damage]);
      expect(mob.exp * mob.gemMult).toBeCloseTo(gemExp, 8);
    });

  it('保留已記錄舊規則的開場血量與傷害', () => {
    const mob = spawn('sewer', 'thief_bug', 0, false);
    expect([mob.maxHp, mob.damage]).toEqual([242, 3]);
    expect(mob.exp * mob.gemMult).toBeCloseTo(4.3333333333, 8);
  });
});
