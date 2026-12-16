import { expect, it } from 'vitest';
import { createMulberry32 } from '@engine';
import { affixEffectKey, innateEffectKeys } from '../equipment/affix-overlap.rules';
import { EQUIPMENT_CATALOG } from '../equipment/equipment.catalog';
import { repairDuplicateAffixes } from '../equipment/gear-affix-repair.rules';
import type { GearAffix } from '../equipment/equipment.types';
import { rollFieldGear } from './field-gear';

/** 同一件裝備不可有兩條作用在同一戰鬥屬性的效果。 */
function duplicates(itemId: number, affixes: readonly GearAffix[]): string[] {
  const seen = new Set(innateEffectKeys(itemId, 2));
  const dup: string[] = [];
  for (const { stat } of affixes) {
    const key = affixEffectKey(stat);
    if (seen.has(key)) dup.push(key);
    seen.add(key);
  }
  return dup;
}

const withInnate = Object.values(EQUIPMENT_CATALOG).filter(def => innateEffectKeys(def.id, 2).size > 0);

it('掉落詞綴不與底材固定屬性或彼此重複', () => {
  expect(withInnate.length).toBeGreaterThan(10);
  for (const def of withInnate) {
    for (let seed = 0; seed < 15; seed++) {
      const gear = rollFieldGear('u' + seed, def.id, 4, 3, 1, 0, createMulberry32(seed));
      expect(duplicates(def.id, (gear.affixes ?? []) as GearAffix[]), `${def.id}#${seed}`).toEqual([]);
    }
  }
});

it('舊存檔已重複的詞綴會換成沒用過的屬性，階級不變，結果固定', () => {
  const def = withInnate.find(row => [...innateEffectKeys(row.id, 2)].some(key => key === 'haste'))!;
  const gear = {
    uid: 'old-1', itemId: def.id, affixPoolRules: 2 as const, baseProgress: { tier: 1 as const, fp: 6 },
    affixes: [{ stat: 'cd', tier: 3, value: 0.01 }, { stat: 'str', tier: 2, value: 2 }],
  };
  const fixed = repairDuplicateAffixes(gear);
  expect(duplicates(def.id, fixed.affixes as GearAffix[])).toEqual([]);
  expect((fixed.affixes[0] as GearAffix).tier).toBe(3);
  expect(fixed.affixes[1]).toEqual(gear.affixes[1]);
  expect(repairDuplicateAffixes(gear)).toEqual(fixed);
  expect(repairDuplicateAffixes(fixed)).toBe(fixed);
});
