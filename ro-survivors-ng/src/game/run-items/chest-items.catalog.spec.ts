import { expect, it } from 'vitest';
import { chestItemsByGroup, DAMAGE_POTION_QUALITY_POINTS } from './chest-items.catalog';
import schema from './chest-items.schema';
import data from './data/chest-items.data.json';
import { EXPANDED_RUN_ITEM_LIST } from './expanded-run-items.catalog';
import { runItemsBySlot } from './run-item.rules';
import { RunItemSlot } from './run-item.constants';

it('依原作欄位列出道具，並保留組合神器的區間', () => {
  expect(chestItemsByGroup('dish')).toHaveLength(6);
  const war = chestItemsByGroup('deity').find(({ id }) => id === 'g_war');
  expect(war?.effects).toEqual([
    { kind: 'damage', min: 10, max: 20, scale: 1, unit: 'percent' },
    { kind: 'crit', min: 1, max: 3, scale: 0.1, unit: 'percent' },
  ]);
});

it('三種基礎欄位與原生目錄共用道具及圖示，擴充道具不覆蓋原生項目', () => {
  for (const slot of Object.values(RunItemSlot)) {
    const chest = chestItemsByGroup(slot);
    const base = runItemsBySlot(slot);
    expect(chest).toHaveLength(base.length);
    for (const { id, icon } of base) expect(chest.find(item => item.id === id)?.icon, id).toBe(icon);
  }
  const ids = new Set(data.items.map(item => item.id));
  expect(ids.size).toBe(51);
  for (const { id } of EXPANDED_RUN_ITEM_LIST) expect(ids.has(id), id).toBe(false);
});

it('傷害藥水共用品質點數，減傷由低階至高階保留負值順序', () => {
  const damage = chestItemsByGroup('potion').find(item => item.id === 'p_dmg');
  expect(damage?.effects[0]?.qualityPoints).toBe(DAMAGE_POTION_QUALITY_POINTS);
  expect(DAMAGE_POTION_QUALITY_POINTS).toEqual([10, 15, 20, 25, 30]);
  const armor = chestItemsByGroup('elixir').find(item => item.id === 'e_armor');
  expect(armor?.effects[0]).toMatchObject({ kind: 'damageTaken', min: -1, max: -5 });
});

it('拒絕重複的寶箱識別碼、缺漏的傷害藥水與不一致的品質區間', () => {
  expect(schema.safeParse(data).success).toBe(true);
  expect(schema.safeParse({ ...data, items: [...data.items, data.items[0]] }).success).toBe(false);
  const others = data.items.filter(item => item.id !== 'p_dmg');
  expect(schema.safeParse({ ...data, items: others }).success).toBe(false);
  const potion = data.items.find(item => item.id === 'p_dmg')!;
  const changed = { ...potion, effects: [{ ...potion.effects[0], min: 1 }] };
  expect(schema.safeParse({ ...data, items: [...others, changed] }).success).toBe(false);
});
