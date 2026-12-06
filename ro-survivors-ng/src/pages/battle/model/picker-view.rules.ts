/** 升級選卡 view 的純資料規則（供 battle.page.pickerView 使用）。 */

export interface PickerSkillSlotSource {
  readonly id: string;
  readonly isBasic: boolean;
  readonly level: number;
}

export interface PickerSkillSlotBuilt {
  readonly id: string;
  readonly nameKey: string;
  readonly icon: string;
  readonly level: number;
  readonly isPassive?: boolean;
}

export interface PickerSkillSlotsBuilt {
  readonly jobRank: 1 | 2;
  readonly basic?: PickerSkillSlotBuilt;
  readonly learned: readonly PickerSkillSlotBuilt[];
}

/** 原作 `level - pendingLevelUps + 1`：正在處理的等級（連升時第一張卡顯示正確等級）。 */
export function pickerProgressLevel(level: number, pendingLevelUps: number): number {
  return level - pendingLevelUps + 1;
}

/** 普攻放 basic，其餘已學技能依本局欄位順序放 learned。 */
export function buildPickerSkillSlots(
  skills: readonly PickerSkillSlotSource[],
  jobRank: number,
  resolve: (slot: PickerSkillSlotSource) => { readonly nameKey: string; readonly icon: string; readonly isPassive?: boolean },
): PickerSkillSlotsBuilt {
  const basic = skills.find((slot) => slot.isBasic);
  const learned = skills.filter((slot) => !slot.isBasic);
  const build = (slot: PickerSkillSlotSource): PickerSkillSlotBuilt => ({
    id: slot.id,
    level: slot.level,
    ...resolve(slot),
  });
  return {
    jobRank: (jobRank === 2 ? 2 : 1) as 1 | 2,
    ...(basic ? { basic: build(basic) } : {}),
    learned: learned.map(build),
  };
}
