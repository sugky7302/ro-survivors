import { describe, expect, it } from 'vitest';
import { RUN_ITEM_SPECS } from './index';
import { RUN_ITEMS } from './run-items.catalog';

describe('局內道具實戰規格', () => {
  it('基礎目錄與戰鬥使用相同槽位、圖示和成長曲線，戰鬥保留專用語系鍵', () => {
    for (const item of RUN_ITEMS) {
      const spec = RUN_ITEM_SPECS[item.id];
      expect(spec?.slot).toBe(item.slot);
      expect(spec?.icon).toBe(item.icon);
      expect(spec?.curve).toBe(item.curve);
      expect(spec?.name).toMatch(/^battle\./);
    }
  });

  it('實戰規格涵蓋料理與神威，識別碼及數值區間有效', () => {
    const entries = Object.entries(RUN_ITEM_SPECS);
    expect(entries).toHaveLength(51);
    expect(new Set(entries.map(([, spec]) => spec.slot))).toEqual(
      new Set(['potion', 'elixir', 'blessing', 'dish', 'deity']),
    );
    for (const [id, spec] of entries) {
      expect(spec.id).toBe(id);
      expect(spec.range[0]).toBeLessThanOrEqual(spec.range[1]);
    }
  });
});
