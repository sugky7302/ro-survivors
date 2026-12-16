import { getBaseJob, getSecondJobs } from '../jobs/jobs.rules';
import { JobId } from '../jobs/job.constants';
import { BASIC_ATTACK_SKILL_ID, SKILL_AFFIX_DAMAGE_RANGE } from '../items/rarity.catalog';
import { GearSlotKind } from '../items/item-identifiers';
import { getJobSkillPool } from '../skills/job-skill-pool.catalog';
import { jobSkillIds } from '../skills/expedition-catalog';
import { ACTIVE_SKILL_SPECS } from '../skills/skill-specs.catalog';
import { EQUIPMENT_CATALOG } from './equipment.catalog';
import type { ItemTier } from './equipment.types';

/** 第 4 階起，二轉裝備與二轉技能才進入候選。第 1～3 階只抽一轉技能。 */
const SECOND_JOB_TIER: ItemTier = 4;

/** 一轉職業。沒有 base 的職業都算一轉。 */
function firstJobOf(job: JobId): JobId {
  return getBaseJob(job) ?? job;
}

/** 取得裝備限制的職業清單。沒有限制的裝備視為全部一轉職業皆可穿。 */
function eligibleJobs(jobs: readonly JobId[] | undefined): readonly JobId[] {
  if (jobs?.length) return jobs;
  return Object.values(JobId).filter((job) => getBaseJob(job) === undefined);
}

/**
 * 可由「指定技能傷害」詞綴指定的技能。
 * 第 1～3 階：裝備可穿職業所屬的一轉技能，二轉限定的裝備也繼承其一轉技能。
 * 第 4 階起：再加入可穿職業（含其下的二轉職業）的二轉技能。
 * 武器類裝備只收該武器類型能施放的技能。
 */
export function gearSkillDamageTargets(itemId: number, tier: ItemTier): readonly string[] {
  const item = EQUIPMENT_CATALOG[itemId];
  if (!item) return [];
  const jobs = eligibleJobs(item.jobs);
  const pools = new Set<string>();
  for (const job of jobs) {
    for (const id of getJobSkillPool(firstJobOf(job))) pools.add(id);
    if (tier < SECOND_JOB_TIER) continue;
    const second = getBaseJob(job) === undefined ? getSecondJobs(job).map((entry) => entry.id) : [job];
    for (const id of second) {
      for (const skill of jobSkillIds(id)) pools.add(skill);
    }
  }
  return [...pools].filter((id) => {
    const spec = ACTIVE_SKILL_SPECS[id];
    if (!spec) return false;
    if (item.slot !== GearSlotKind.Weapon || item.wtype === undefined || !spec.weapons) return true;
    return spec.weapons.includes(item.wtype);
  }).sort();
}

/** 候選清單另含普通攻擊，機率與每招技能相同。 */
export function gearSkillDamageCandidates(itemId: number, tier: ItemTier, hasBasic: boolean): readonly string[] {
  const targets = gearSkillDamageTargets(itemId, tier);
  return hasBasic ? targets : [BASIC_ATTACK_SKILL_ID, ...targets];
}

/** 在 10～20% 之間以整數百分比擲出指定技能傷害加成。 */
export function rollSkillDamageAffixValue(rng: () => number): number {
  const [min, max] = SKILL_AFFIX_DAMAGE_RANGE;
  const low = Math.round(min * 100);
  const high = Math.round(max * 100);
  return (low + Math.floor(rng() * (high - low + 1))) / 100;
}
