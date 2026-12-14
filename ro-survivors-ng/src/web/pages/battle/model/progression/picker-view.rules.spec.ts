import { describe, expect, it } from 'vitest';
import { buildPickerSkillSlots, pickerProgressLevel } from './picker-view.rules';

describe('picker-view 資料規則', () => {
  it('一轉新開局：技能 0 已學 + 普攻 basic', () => {
    const slots = buildPickerSkillSlots(
      [{ id: 'atk_sword', isBasic: true, level: 1 }],
      1,
      (s) => ({ nameKey: s.id, icon: s.id }),
    );
    expect(slots.jobRank).toBe(1);
    expect(slots.basic?.id).toBe('atk_sword');
    expect(slots.learned).toHaveLength(0);
  });

  it('學了一個技能後：learned 有 1 項', () => {
    const slots = buildPickerSkillSlots(
      [
        { id: 'atk_sword', isBasic: true, level: 1 },
        { id: 'bash', isBasic: false, level: 2 },
      ],
      1,
      (s) => ({ nameKey: s.id, icon: s.id }),
    );
    expect(slots.learned).toHaveLength(1);
    expect(slots.learned[0]).toMatchObject({ id: 'bash', level: 2 });
  });

  it('連升兩級時第一張選卡顯示正確等級（level - pendingLevelUps + 1）', () => {
    // 升了兩級：level 3、pendingLevelUps 2 → 正在處理的等級 2
    expect(pickerProgressLevel(3, 2)).toBe(2);
  });
});

it.each([1, 2, 3])('選卡介面保留職階 %i，普攻不列入已學招數', jobRank => {
  const slots = buildPickerSkillSlots([{ id: 'atk_sword', isBasic: true, level: 1 }], jobRank,
    slot => ({ nameKey: slot.id, icon: slot.id }));
  expect(slots.jobRank).toBe(jobRank);
  expect(slots.learned).toEqual([]);
});
