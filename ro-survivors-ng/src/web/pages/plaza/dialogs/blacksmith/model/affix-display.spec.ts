import { expect, it } from 'vitest';
import { displayRows, indexedAffixes } from './affix-display';

it('鐵匠預覽按來源排序，提交時仍用原候選編號', () => {
  const options = Object.freeze(['luk', 'int', 'damage_wind', 'damage_fire', 'agi'].map(stat => ({ stat })));
  expect(displayRows(options, item => item, 2).map(item => item.stat))
    .toEqual(['int', 'luk', 'agi', 'damage_fire', 'damage_wind']);
  const choices = indexedAffixes(options);
  expect(choices.map(item => item.index)).toEqual([4, 1, 0, 3, 2]);
  for (const item of choices) expect(options[item.index]).toBe(item.value);
});
