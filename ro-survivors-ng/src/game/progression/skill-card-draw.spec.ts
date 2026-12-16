import { describe, expect, it } from 'vitest';
import { integerAspectGain } from '../combat/battle-constants';
import { createRuntimeSkillSlot } from '../skills/skill-executor';
import { rollGenericUpgrade, skillCardKind } from './skill-card-draw';

describe('抽卡流程步驟 2：依技能下一級決定卡種', () => {
  it.each([
    [2, 'upgrade'], [3, 'talent'], [4, 'upgrade'], [6, 'talent'], [9, 'talent'],
    [10, 'threshold'], [20, 'threshold'], [30, 'threshold'], [12, 'talent'],
  ] as const)('下一級 %i → %s（10 的倍數優先於 3 的倍數）', (level, kind) => {
    expect(skillCardKind(level)).toBe(kind);
  });
});

describe('抽卡流程步驟 4：強化卡抽通用詞綴', () => {
  it.each([[0, 1], [1, 1], [2, 2], [3, 3], [4, 3]])('稀有度 %i 的目標／數量卡 +%i', (rarity, gain) => {
    expect(integerAspectGain(rarity)).toBe(gain);
  });

  it('強化卡不出機制卡，詞綴來自技能自己的標籤，傷害卡有面額', () => {
    const slot = createRuntimeSkillSlot('firebolt', false);
    const seen = new Set<string>();
    for (let i = 0; i < 200; i++) {
      const entry = rollGenericUpgrade(slot, i % 5, Math.random, new Set());
      expect(entry.aspect).not.toBe('effect');
      expect(entry.amount).toBeGreaterThan(0);
      seen.add(entry.aspect);
    }
    expect(seen.has('dmg')).toBe(true);
    expect(seen.has('cd')).toBe(true);
  });

  it('被禁用的面向不會被抽到', () => {
    const slot = createRuntimeSkillSlot('firebolt', false);
    for (let i = 0; i < 100; i++) {
      expect(rollGenericUpgrade(slot, 2, Math.random, new Set(['firebolt:cd'])).aspect).not.toBe('cd');
    }
  });
});
