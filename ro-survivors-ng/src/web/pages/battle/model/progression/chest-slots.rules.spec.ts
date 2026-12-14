import { describe, expect, it } from 'vitest';
import { buildChestSlots } from './chest-slots.rules';

describe('buildChestSlots（寶箱選卡欄位）', () => {
  it('一般關卡與無盡之塔採用相同的可見格數', () => {
    const normal = buildChestSlots({ runItemSlots: {}, level: 1, isEndless: false, needsSkillDeity: false }, null);
    const endless = buildChestSlots({ runItemSlots: {}, level: 1, isEndless: true, needsSkillDeity: false }, null);
    expect(normal.capacity).toBe(normal.entries.length);
    expect(endless.capacity).toBe(normal.capacity);
  });

  it('已持有道具帶 vals', () => {
    const chest = buildChestSlots(
      {
        runItemSlots: { potion: { item: 'p_regen', vals: [2, 4], quality: 1 } },
        level: 1,
        isEndless: false,
        needsSkillDeity: false,
      },
      null,
    );
    const potion = chest.entries.find((e) => e.slot === 'potion');
    expect(potion).toMatchObject({ state: 'filled', values: [2, 4] });
  });

  it('空格不再保留神祇鎖定格', () => {
    const chest = buildChestSlots({ runItemSlots: {}, level: 1, isEndless: false, needsSkillDeity: false }, null);
    expect(chest.entries.some((e) => e.state === 'empty')).toBe(true);
    expect(chest.entries.some((e) => e.state === 'locked')).toBe(false);
  });
});
