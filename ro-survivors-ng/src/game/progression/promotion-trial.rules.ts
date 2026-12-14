import { characterJob } from '../characters/character.rules';
import type { Character } from '../characters/character.types';
import { getEquipmentById, isRelicItem, listEquipmentBySlot } from '../equipment/equipment.rules';
import { equipmentNameKey } from '../equipment/equipment-text-keys';
import { isForgeBase } from '../equipment/forge.rules';
import { GearSlotKind, RarityIndex, WeaponType } from '../items/item-identifiers';
import { canJobEquipItem } from '../equipment/loadouts/job-equipment';
import { JobId } from '../jobs';
import { getSkill, skillTooltipDescription } from '../skills/skills.rules';
import { getStageMaxLevel, getStageTier } from '../stages/stage.rules';
import { getJobBranches, getJobTalents } from '../talents/talent.rules';
import { isSecondJobTalent } from '../talents/talents.catalog';
import { PROMOTION_TRIAL_REWARDS } from './promotion-trial.catalog';

const CASTLE = 'prt_castle';

// 優先給無內建加成的練習底材，再依 ID 決定同類候選的順序。
const PRACTICE_WEAPONS = listEquipmentBySlot(GearSlotKind.Weapon)
  .filter(({ id, rare }) => isForgeBase(id) && !rare && !isRelicItem(id))
  .sort((a, b) => Number(a.bonuses.length > 0) - Number(b.bonuses.length > 0) || a.id - b.id);

/** 城堡試煉限未二轉、未領獎的一轉角色。開發角色無法參加。 */
export function promotionTrialAvailable(character: Character, stageId: string): boolean {
  return stageId === CASTLE && characterJob(character.job)?.rank === 1 &&
    !character.promotion && !character.promotionTrialClaimed &&
    character.id !== 'dev' && !character['dev'];
}

/** 從天賦樹與技能目錄挑選專精練習技能。一般出征專用的 S2 節點在試煉中不生效。 */
export function promotionPracticeBranches(job: JobId) {
  const nodes = getJobTalents(job).filter(({ id }) => !isSecondJobTalent(id));
  return getJobBranches(job).map((branch) => {
    const ids = new Set(nodes.flatMap(({ branch: index, learn }) => index === branch.index && learn ? [learn] : []));
    const skills = [...ids].flatMap((id) => {
      const skill = getSkill(id);
      return skill ? [{ id, nameKey: skill.name, descriptionKey: skillTooltipDescription(id) }] : [];
    });
    return { ...branch, skills };
  }).filter(({ skills }) => skills.length > 0);
}

/** 依二轉專用武器、起始武器類型及職系限制選擇底材，供預覽和結算共用。 */
export function promotionTrialGear(promotion: JobId) {
  const starterType = promotion === JobId.Monk ? WeaponType.Knuckle : characterJob(promotion)?.starterItemIds
    .map(getEquipmentById).find((item) => item?.slot === GearSlotKind.Weapon)?.wtype;
  const candidates = PRACTICE_WEAPONS.filter(({ id, jobs, wtype }) => jobs?.length
    ? canJobEquipItem(promotion, id)
    : starterType !== undefined && wtype === starterType);
  const weapon = candidates.find(({ jobs }) => jobs?.length === 1 && jobs[0] === promotion) ??
    candidates.find(({ wtype }) => starterType !== undefined && wtype === starterType) ??
    candidates[0];
  const id = weapon?.id ?? PROMOTION_TRIAL_REWARDS.fallbackGearId;
  return {
    nameKey: equipmentNameKey(id),
    slotKey: weapon ? 'equipment.slot.weapon' : 'equipment.slot.shield',
    item: { id, quality: RarityIndex.Common, tier: getStageTier(CASTLE), ilvl: getStageMaxLevel(CASTLE) },
  } as const;
}
