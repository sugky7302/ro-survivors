import { describe, expect, it } from 'vitest';
import { AFFIX_SLOT_DATA } from './affix-slots.catalog';
import schema from './affix-slots.schema';

describe('部位詞綴資料', () => {
  it('資料拒絕空的功能欄位與同一欄重複項', () => {
    const slot = AFFIX_SLOT_DATA.slots.weapon;
    for (const third of [[], [slot.third[0], slot.third[0]]]) {
      expect(schema.safeParse({
        ...AFFIX_SLOT_DATA,
        slots: { ...AFFIX_SLOT_DATA.slots, weapon: { ...slot, third } },
      }).success).toBe(false);
    }
  });
});
