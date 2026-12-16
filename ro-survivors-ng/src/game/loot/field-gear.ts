import { EXALTED_STATS, BASE_AFFIX_STATS, BASE_LIMITS, type BaseProgress } from '../equipment/base-progress';
import { affixEffectKey, innateEffectKeys } from '../equipment/affix-overlap.rules';
import { getEquipmentById } from '../equipment/equipment.rules';
import type { GearAffix } from '../equipment/equipment.types';
import { getRefineKind } from '../equipment/refine.rules';
import { gearSkillLevelTargets } from '../equipment/skill-level-affix.rules';
import type { GearInstance } from '../inventory/account-stash';
import { affixTierRange, rollAffixTier, rollAffixTierValue } from '../items/affix-tiers.rules';

/** 普通池最高 T5。僅傳入通過 MVP 判定的崇高階級時才會覆蓋前兩條詞綴。 */
export function rollFieldGear(
  uid: string, itemId: number, quality: number, tier: BaseProgress['tier'], ilvl: number,
  discovery: number, rng: () => number, exalted: readonly (6 | 7)[] = [],
): GearInstance {
  const limits = BASE_LIMITS[tier];
  const weapon = getRefineKind(getEquipmentById(itemId)) === 'weapon';
  const fp = tier === 1 ? limits.fp : 1 + Math.floor(rng() * limits.fp);
  const range = affixTierRange(quality, tier);
  // 隨機詞綴不可與底材固定屬性重複，同一個屬性在裝備上只會出現一次。
  const innate = innateEffectKeys(itemId, 2);
  const stats = BASE_AFFIX_STATS.filter(stat => !innate.has(affixEffectKey(stat)));
  const exclusive = [...EXALTED_STATS];
  const skills = gearSkillLevelTargets(itemId, quality);
  const affixes: GearAffix[] = [];
  const count = Math.min(limits.affixes, quality >= 3 ? 4 : Math.max(0, quality));
  for (let index = 0; index < count; index++) {
    const rank = (tier === 3 && index < 2 && exalted[index]) ||
      rollAffixTier(range.floor, Math.min(5, range.cap), rng, discovery);
    if (rank >= 6) {
      const stat = exclusive.splice(Math.floor(rng() * exclusive.length), 1)[0]!;
      const value = stat === 'extraEcho' ? (rank === 7 ? 1 : 0.5) : (rank === 7 ? 0.2 : 0.12);
      affixes.push({ stat, tier: rank, value });
    } else if (index === count - 1 && skills.length && rank <= 5 && rng() < 1 / (stats.length + 1)) {
      affixes.push({ stat: 'skillLevel', skill: skills[Math.floor(rng() * skills.length)], tier: rank, value: rank === 5 ? 2 : 1 });
    } else {
      const stat = stats.splice(Math.floor(rng() * stats.length), 1)[0]!;
      affixes.push({ stat, tier: rank, value: rollAffixTierValue(stat, rank, rng)! });
    }
  }
  return {
    uid, itemId, quality, tier, ilvl, refine: 0, affixes, affixPoolRules: 2,
    baseProgress: { tier, fp, ...(tier > 1 && { branch: weapon ? 'power' : 'defense' }) },
    cards: Array.from({ length: limits.cards }, () => null),
    ...(tier === 3 && exalted.length && quality === 3 ? { mvpOrigin: 'exalted' as const } : {}),
  };
}

/** 僅分解當局未使用的合法一般裝備。無法辨識的舊實例或詞綴一律保留。 */
export function salvageableShards(gear: GearInstance): string[] | undefined {
  const base = gear.baseProgress;
  if (!base || gear.mvpOrigin || gear.safe || gear.owner || gear.unid || gear.forge || gear.qualityUpgrade ||
      gear.gearEffects?.length || gear.refine || gear.jewels?.some(Boolean) || gear.cards.some(Boolean) ||
      gear.quality === undefined || gear.quality >= 4 ||
      (gear.quality === 3 && base.fp > 2)) return;
  const shards: string[] = [];
  for (const raw of gear.affixes ?? []) {
    const affix = raw as GearAffix;
    if (!affix || affix.graft || !affix.tier || affix.tier > 5) return;
    if (affix.stat === 'skillLevel' && gearSkillLevelTargets(gear.itemId, gear.quality).some(id => id === affix.skill)) {
      shards.push('skillLevel.' + affix.skill);
    } else if (BASE_AFFIX_STATS.some(stat => stat === affix.stat)) shards.push(affix.stat);
    else return;
  }
  return shards;
}
