import { ACTIVE_SKILL_SPECS } from './skill-specs.catalog';

// 追擊需獨立記帳，不占用主動技能槽。
export const CARD_BURST_SKILL = 'cardBurst';

/** 將戰鬥中的傷害來源轉成顯示名稱鍵，未登錄的來源保留原識別碼。 */
export function damageSourceKey(skillId: string): string {
  if (skillId === CARD_BURST_SKILL) return 'skill.cardBurst.name';
  return ACTIVE_SKILL_SPECS[skillId]?.name ?? skillId;
}
