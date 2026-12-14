/**
 * 共用戰鬥常數（對齊 soul_linker `MJ`/`VP` 與 main 的局內等級成長）。
 * 供戰鬥核心、角色面板與百科共用，widget 不需依賴 pages。
 */

/** AGI 每點加速（soul_linker `jP` = (1/0.6 - 1)/99 ≈ 0.006734）。 */
export const AGI_HASTE_PER_POINT = (1 / 0.6 - 1) / 99;

/** 局內每升 1 級傷害倍率增量（soul_linker `SJ` = 0.03，main `lg`）。 */
export const RUN_LEVEL_DAMAGE_PER_LEVEL = 0.03;

/** 局內每升 1 級最大 HP 增量（soul_linker `wJ` = 0.005，main `Qv`）。 */
export const RUN_LEVEL_HP_PER_LEVEL = 0.005;

/** 升級時治療的最大 HP 比例（soul_linker `Wt[0].levelUpHeal` = 0.3）。 */
export const BASE_LEVEL_UP_HEAL_PCT = 0.3;

/** 升級三選一的可選卡片數（soul_linker `Co.rollChoices` = 3）。 */
export const RUN_LEVEL_CARD_CHOICES = 3;

/** 普攻獨立。進階二轉仍屬二階，第六格保留給未來三轉。 */
export const RUN_SKILL_SLOTS = { 1: 4, 2: 5, 3: 6 } as const;

/** 依戰鬥職階取得主動格上限。未識別的職階沿用一轉容量。 */
export function maxSkillSlotsForRank(rank: number): number {
  return RUN_SKILL_SLOTS[rank === 3 || rank === 2 ? rank : 1];
}
