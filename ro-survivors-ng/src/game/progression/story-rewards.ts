import { type AdvancedJob, activeAdvancement, advancementFor, meetsRescueRequirements } from '../characters/advancement';
import { characterJob, type Character } from '../characters';
import type { JobId } from '../jobs';
import { getEquipmentById } from '../equipment/equipment.rules';
import { getSecondJobs } from '../jobs';
import { getStageMaxLevel, getStageTier } from '../stages/stage.rules';
import { promotionTrialAvailable } from './promotion-trial.rules';
import type { PromotionTrialReward } from './promotion-trial.types';

// 來源：build/soul_linker-JI7_ZzFw.js 的 KO、TU 與 u1.prt_castle.reward。
const STORY_WEAPONS: Partial<Record<JobId, readonly number[]>> = {
  swordsman: [1110, 1152, 1407, 2104], merchant: [1309, 1355, 2104],
  thief: [1210, 1110], mage: [1607], acolyte: [1607, 1511], archer: [1711],
  ninja: [13007], gunslinger: [13150], taekwon: [1806],
};
const CASTLE_BADGE = 22847;
const STORY_QUALITY = 2;

/** 在故事結算時一起保存的武器、轉職及已完成的試煉獎勵。 */
export interface StoryRewardChoice {
  readonly advancedJob?: AdvancedJob;
  readonly weapon?: number;
  readonly promotion?: JobId;
  readonly trialReward?: PromotionTrialReward;
}

/** 依一轉職系提供沉船故事的武器選項，並略過已領取武器的角色。 */
export function storyWeaponIds(character: Character, stageId: string): readonly number[] {
  const awarded = character['storyWeaponIds'];
  if (stageId !== 'sunken_story' || character['storyWeapon'] || (Array.isArray(awarded) && awarded.length)) return [];
  return STORY_WEAPONS[characterJob(character.job)?.base ?? character.job] ?? [];
}

/** 依角色的職系及性別提供轉職選項與名稱 key。 */
export function storyPromotions(character: Character, stageId: string) {
  if (stageId !== 'prt_castle' || character.promotion) return [];
  return getSecondJobs(character.job).map(({ id, nameKey, femaleNameKey }) => ({
    id, name: character.look.gender === 'f' && femaleNameKey ? femaleNameKey : nameKey,
  }));
}

/** 只替本人符合古城入場條件且尚未進階的角色提供授職選項。 */
export function storyAdvancement(character: Character, stageId: string): AdvancedJob | undefined {
  if (stageId !== 'glast_rescue' || !meetsRescueRequirements(character) || activeAdvancement(character)) return;
  return advancementFor(character);
}

/** 取出可選武器的名稱，缺少目錄時保留物品編號。 */
export function storyWeaponName(id: number): string {
  return getEquipmentById(id)?.name ?? String(id);
}

/** 依最新角色存檔驗證轉職和獎勵資格，避免重播結算時再次發放。 */
export function storyPayout(character: Character, stageId: string, choice: StoryRewardChoice) {
  const weapon = storyWeaponIds(character, stageId).find((id) => id === choice.weapon);
  const promotion = storyPromotions(character, stageId).find(({ id }) => id === choice.promotion)?.id;
  const badge = stageId === 'prt_castle' && !character.promotion && !character.stagesCleared?.includes(stageId);
  const gear = [weapon, badge ? CASTLE_BADGE : undefined].flatMap((id) => id === undefined ? [] : [{
    id, quality: STORY_QUALITY, ilvl: getStageMaxLevel(stageId), tier: getStageTier(stageId),
  }]);
  const trial = promotion && promotionTrialAvailable(character, stageId) &&
    (choice.trialReward === 'material' || choice.trialReward === 'gear') ? choice.trialReward : undefined;
  const route = storyAdvancement(character, stageId);
  const advancedJob = choice.advancedJob === route ? route : undefined;
  return { weapon, promotion, gear, trial, advancedJob };
}
