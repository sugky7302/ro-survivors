import { describe, expect, it } from 'vitest';
import { skillLevelValue } from './skills.rules';

// 參考值取自在 node 中執行原作 soul_linker 的 create()（scripts/extract-skill-levels.mjs）。
describe('skillLevelValue', () => {
  it('回傳原作 cfg 在各等級的數值', () => {
    expect(skillLevelValue('bash', 'dmg', 1)).toBe(122.5);
    expect(skillLevelValue('bash', 'dmg', 8)).toBe(148.225);
    expect(skillLevelValue('bash', 'range', 8)).toBe(170);
    expect(skillLevelValue('firebolt', 'count', 1)).toBe(1);
    expect(skillLevelValue('firebolt', 'count', 7)).toBe(4);
    expect(skillLevelValue('sword_dance', 'radius', 8)).toBe(288.6);
  });

  it('等級超出範圍時夾在 1 到最高等級之間', () => {
    expect(skillLevelValue('bash', 'dmg', 0)).toBe(122.5);
    expect(skillLevelValue('bash', 'dmg', 99)).toBe(148.225);
  });

  it('不隨等級改變的欄位與未知技能回傳 undefined', () => {
    expect(skillLevelValue('bash', 'cd', 3)).toBeUndefined();
    expect(skillLevelValue('no_such_skill', 'dmg', 1)).toBeUndefined();
  });
});
