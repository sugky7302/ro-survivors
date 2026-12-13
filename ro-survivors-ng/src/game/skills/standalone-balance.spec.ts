import { describe, expect, it } from 'vitest';
import { DEFAULT_DIFFICULTY } from '../difficulty/difficulty.catalog';
import { standaloneSkillDamageScale } from './rules/standalone-balance';
import { createRuntimeMonster, resolveStageScript } from '../spawning/wave-spawner';

describe('1.4.0 單機平衡', () => {
  it('套用一轉與二轉技能係數，排除治療領域的二轉傷害下限', () => {
    expect(standaloneSkillDamageScale('bash', 1)).toBe(2.4);
    expect(standaloneSkillDamageScale('bowling_bash', 1)).toBe(2.6);
    expect(standaloneSkillDamageScale('flaming_petals', 1)).toBe(16);
    expect(standaloneSkillDamageScale('sanctuary', 1)).toBe(1);
  });

  it('HP 與傷害基準可乘上分數滑桿，舊版在相同設定下保留原值', () => {
    const state = (baseMobScale?: number, hp = 1, damage = 1) => createRuntimeMonster({
      id: 1, defId: 'poring', x: 200, y: 200, elapsedSec: 0, stageTier: 1, gemExpMult: 1,
      elite: false, script: { ...resolveStageScript('prontera', false, false, false, false), baseMobScale },
      difficulty: { ...DEFAULT_DIFFICULTY, hp, damage },
      stats: { level: 1, hp: 2000, damage: 1000, exp: 1 },
    })!;
    expect(state(0.7, 1.5, 1.5)).toMatchObject({ hp: 1995, damage: 1050 });
    expect(state(0.5)).toMatchObject({ hp: 950, damage: 500 });
    expect(state()).toMatchObject({ hp: 1900, damage: 1000 });
  });
});
