import { characterJob, type Character } from '@entities/character';
import { equipmentNameKey } from '@entities/item';
import type { JobId } from '@entities/job';
import { getSkill, skillTooltipDescription } from '@entities/skill';
import { getStageMaxLevel, getStageTier } from '@entities/stage';
import { getJobBranches, getJobTalents } from '@entities/talent';
import rewards from '../data/promotion-trial.data.json';

/** 玩家在完成試煉後選擇的獎勵。 */
export type PromotionTrialReward = 'material' | 'gear';

const CASTLE = 'prt_castle';

/** 只有第一次轉職的正式角色可以進入試煉。 */
export function promotionTrialAvailable(character: Character, stageId: string): boolean {
  return stageId === CASTLE && characterJob(character.job)?.rank === 1 &&
    !character.promotion && !character.promotionTrialClaimed &&
    character.id !== 'dev' && !character['dev'];
}

/** 使用實際天賦樹及技能目錄呈現每條二轉專精的練習選項。 */
export function promotionPracticeBranches(job: JobId) {
  const nodes = getJobTalents(job);
  return getJobBranches(job).map((branch) => {
    const ids = new Set(nodes.flatMap(({ branch: index, learn }) => index === branch.index && learn ? [learn] : []));
    const skills = [...ids].flatMap((id) => {
      const skill = getSkill(id);
      return skill ? [{ id, nameKey: skill.name, descriptionKey: skillTooltipDescription(id) }] : [];
    });
    return { ...branch, skills };
  }).filter(({ skills }) => skills.length > 0);
}

export const PROMOTION_TRIAL_REWARDS = {
  material: { itemId: rewards.materialId, nameKey: equipmentNameKey(rewards.materialId) },
  gear: {
    nameKey: equipmentNameKey(rewards.gearId),
    item: { id: rewards.gearId, quality: 0, tier: getStageTier(CASTLE), ilvl: getStageMaxLevel(CASTLE) },
  },
} as const;
