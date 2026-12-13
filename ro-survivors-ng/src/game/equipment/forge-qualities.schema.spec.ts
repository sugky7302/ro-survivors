import { describe, expect, it } from 'vitest';
import data from './data/forge-qualities.data.json';
import { FORGE_QUALITIES } from './forge.catalog';
import { ForgeQuality } from './forge.constants';
import schema from './forge-qualities.schema';

describe('鍛造品質資料', () => {
  it('每個存檔值都能查到相同的品質與數值', () => {
    const table = schema.parse(data).FORGE_QUALITIES;
    expect(Object.values(ForgeQuality)).toEqual([-1, 0, 1, 2, 3, 4, 5]);
    for (const id of Object.values(ForgeQuality)) {
      expect(FORGE_QUALITIES[id]).toEqual(table[String(id)]);
    }
  });

  it('拒絕缺少品質或未登記的存檔位置', () => {
    const table = { ...data.FORGE_QUALITIES };
    expect(schema.safeParse({ ...data, FORGE_QUALITIES: { ...table, 6: table[5] } }).success).toBe(false);
    Reflect.deleteProperty(table, '-1');
    expect(schema.safeParse({ ...data, FORGE_QUALITIES: table }).success).toBe(false);
  });

  it('拒絕名稱錯置、階級倒置、重複類別和負孔位', () => {
    for (const patch of [{ key: 'poor' }, { tiers: [3, 1] }, { kinds: ['base', 'base'] }, { runeSockets: -1 }]) {
      const table = { ...data.FORGE_QUALITIES, 0: { ...data.FORGE_QUALITIES[0], ...patch } };
      expect(schema.safeParse({ ...data, FORGE_QUALITIES: table }).success).toBe(false);
    }
  });
});
