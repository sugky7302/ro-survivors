import { ADVANCED_SKILLS } from '../advanced-skills.catalog';
import { isSecondJobSkill } from '../second-job-skills.catalog';
import { isStandaloneSecondJobSkill } from './standalone-balance';

/** 計入升級卡增傷的張數上限。 */
export const SKILL_CARD_DAMAGE_MAX_CARDS = 10;

/**
 * 回傳二轉或進階技能依升級卡張數取得的獨立增傷（上游 c70a3199）。
 * 二轉技能起始 5%、每張加 2 個百分點；進階技能起始 10%、每張加 4 個百分點。其他技能回傳 0。
 * @param cards 該技能本局已選的升級卡張數，超過上限的部分不計。
 */
export function skillCardDamageBonus(skillId: string, cards: number): number {
  const counted = Math.min(SKILL_CARD_DAMAGE_MAX_CARDS, Math.max(0, cards));
  // 以整數百分點計算，避免浮點累加讓提示顯示偏差。
  if (ADVANCED_SKILLS.has(skillId)) return (10 + 4 * counted) / 100;
  if (isStandaloneSecondJobSkill(skillId) || isSecondJobSkill(skillId)) return (5 + 2 * counted) / 100;
  return 0;
}
