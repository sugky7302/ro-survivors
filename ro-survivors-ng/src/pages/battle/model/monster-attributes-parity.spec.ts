import { describe, expect, it } from 'vitest';
import { getMonsterAttributes } from '@entities/monster';
import { MONSTER_ELEMENTS } from './data/battle-tables.data';

// 戰鬥的屬性倍率使用原作 jr 表（MONSTER_ELEMENTS）。
// entities/monster 的擴充資料（屬性等級、來源）必須與 jr 的屬性、種族、體型一致，
// 否則開啟擴充內容時，原作怪物的屬性會改變。
describe('怪物屬性資料與原作 jr 表一致', () => {
  it.each(Object.keys(MONSTER_ELEMENTS))('%s', (id) => {
    const original = MONSTER_ELEMENTS[id];
    const attributes = getMonsterAttributes(id);
    expect(attributes).toBeDefined();
    expect({ element: attributes?.element, race: attributes?.race, size: attributes?.size }).toEqual({
      element: original.element,
      race: original.race,
      size: original.size,
    });
  });
});
