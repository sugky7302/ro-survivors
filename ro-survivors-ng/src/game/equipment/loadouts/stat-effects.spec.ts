import { describe, expect, it } from 'vitest';
import { createCharacter, DEFAULT_CHARACTER_LOOK, initialStats, PRIMARY_STATS } from '../../characters';
import { computeLoadoutStats } from '../../characters/stats/battle-stat-projection';
import { computeStatusChanceResistance, computeStatusDurationResistance, EXPANDED_STATUS_IDS } from '../../combat/status-effects';
import { normalizeAccountStash } from '../../inventory';
import { previewStatEffects } from './stat-effects';

const hero = createCharacter({
  name: '測試', job: 'swordsman', slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats(),
}, { id: 'preview', createdAt: 1, characters: [] });
const stash = normalizeAccountStash();
const effects = {
  str: ['meleeAtk'],
  agi: ['aspd', 'flee'],
  vit: ['maxHp', 'def', 'mdef', 'potion'],
  int: ['matk', 'mdef', 'single', 'area'],
  dex: ['rangedAtk', 'single', 'area'],
  luk: ['crit', 'flee', 'perfect', 'gold', 'discovery'],
};
const resistances = {
  str: [], dex: [], agi: ['bleed'],
  vit: ['stun', 'poison', 'blind', 'bleed', 'curse'],
  int: ['sleep', 'silence', 'freeze', 'petrify', 'blind'],
  luk: [...EXPANDED_STATUS_IDS],
};

describe('配點預覽與戰鬥屬性', () => {
  it.each(PRIMARY_STATS)('%s 跨越第十點時，只有列出的能力與抗性改變', (stat) => {
    // 第十點一併跨過物防、魔防與完全迴避的取整門檻。
    const before = { ...hero, stats: { ...hero.stats, [stat]: 9 } };
    const after = { ...hero, stats: { ...hero.stats, [stat]: 10 } };
    const first = previewStatEffects(before, stash).values;
    const second = previewStatEffects(after, stash).values;
    const keys = Object.keys(first) as (keyof typeof first)[];
    expect(keys.filter(key => first[key] !== second[key]).sort()).toEqual([...effects[stat]].sort());
    const changed = EXPANDED_STATUS_IDS.filter(id =>
      computeStatusChanceResistance(id, before.stats) !== computeStatusChanceResistance(id, after.stats) ||
      computeStatusDurationResistance(id, before.stats) !== computeStatusDurationResistance(id, after.stats));
    expect(changed.sort()).toEqual([...resistances[stat]].sort());
    const actual = computeLoadoutStats({ character: after, stash }).stats;
    expect(second).toMatchObject({
      meleeAtk: actual.atk, rangedAtk: actual.atkRanged, matk: actual.matk, def: actual.def,
      mdef: actual.mdef, maxHp: actual.maxHp, flee: actual.flee * 100, crit: actual.critChance * 100,
    });
    expect(actual.regen).toBe(computeLoadoutStats({ character: before, stash }).stats.regen);
  });

  it('只有裝備瑞比歐卡才在基本 DEX 77 時提高反擊暈眩率', () => {
    const equipped = normalizeAccountStash({ inventory: [{ uid: 'armor', itemId: 2357, quality: 3, cards: [4194] }] });
    for (const dex of [76, 77]) {
      const character = { ...hero, equipped: { armor: 'armor' }, stats: { ...hero.stats, dex } };
      expect(previewStatEffects(character, equipped).values.counter).toBeCloseTo(dex === 77 ? 9 : 3);
      expect(previewStatEffects(character, stash).values.counter).toBe(0);
    }
  });
});
