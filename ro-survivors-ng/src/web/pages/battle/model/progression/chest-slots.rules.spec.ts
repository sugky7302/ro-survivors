import { describe, expect, it } from 'vitest';
import { buildChestSlots } from './chest-slots.rules';

describe('buildChestSlots（寶箱選卡欄位）', () => {
  it('一般關卡容量 6，無盡之塔容量 5', () => {
    const normal = buildChestSlots({ runItemSlots: {}, level: 1, isEndless: false, needsSkillDeity: false }, null);
    const endless = buildChestSlots({ runItemSlots: {}, level: 1, isEndless: true, needsSkillDeity: false }, null);
    expect(normal.capacity).toBe(6);
    expect(endless.capacity).toBe(5);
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

  it('空格與鎖定格存在', () => {
    const chest = buildChestSlots({ runItemSlots: {}, level: 1, isEndless: false, needsSkillDeity: false }, null);
    expect(chest.entries.some((e) => e.state === 'empty')).toBe(true);
    expect(chest.entries.some((e) => e.state === 'locked')).toBe(true);
  });
});
