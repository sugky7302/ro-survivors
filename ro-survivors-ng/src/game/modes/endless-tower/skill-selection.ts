import type { CharacterV1 } from '../../characters/character.types';
import { getEquipmentById, isTwoHandedWeapon } from '../../equipment/equipment.rules';
import type { GearInstance } from '../../inventory/account-stash';
import { isJobId } from '../../jobs/jobs.rules';
import { getJobSkillPool } from '../../skills/job-skill-pool.catalog';
import { getSkill } from '../../skills/skills.rules';
import { getJobLineage, getTalentById } from '../../talents/talent.rules';
import { combatRank } from '../../characters/character-growth.rules';
import { maxSkillSlotsForRank } from '../../combat/combat.constants';
import { canPreselectTowerSkill, isTowerActiveSkill } from './tower-skill.rules';
import type { TowerProgress } from './tower.types';

/** 塔樓配技只需要職業、已學天賦和穿戴欄位。 */
type TowerLoadout = Pick<CharacterV1, 'job' | 'promotion' | 'equipped' | 'talents'> & Partial<Pick<CharacterV1, 'stagesCleared'>>;

/** 依穿戴條件與職業血統計算固定技、可選技能及目前仍有效的選擇。 */
export function towerSkillSelection(
  character: TowerLoadout | undefined,
  inventory: readonly Pick<GearInstance, 'uid' | 'itemId'>[],
  progress: Pick<TowerProgress, 'skills'>,
) {
  const equipped = character?.equipped ?? {};
  const itemId = inventory.find(({ uid }) => uid === equipped['weapon'])?.itemId;
  const item = itemId === undefined ? undefined : getEquipmentById(itemId);
  const weapon = item?.wtype;
  const shield = !!equipped['shield'] && !isTwoHandedWeapon(item);
  const job = character?.promotion ?? character?.job;
  const limit = maxSkillSlotsForRank(combatRank(character));
  const jobs = job && isJobId(job) ? getJobLineage(job) : [];
  const talents = Object.entries(character?.talents ?? {}).flatMap(([id, rank]) => {
    const talent = getTalentById(id);
    return rank > 0 && talent && jobs.includes(talent.job) ? [talent] : [];
  });
  const starts = talents.flatMap((talent) => {
    if (!talent.start || !isTowerActiveSkill(talent.start.skill)) return [];
    if (talent.needsShield && !shield) return [];
    if (talent.weapons?.length && (!weapon || !talent.weapons.includes(weapon))) return [];
    return [talent.start.skill];
  });
  const fixed = [...new Set(starts)].slice(0, limit);
  const learned = talents.flatMap(({ learn }) => learn ? [learn] : []);
  const ids = new Set([...fixed, ...jobs.flatMap(getJobSkillPool), ...learned]);
  const pool = [...ids].flatMap((id) => {
    const skill = getSkill(id);
    return skill && (fixed.includes(id) || canPreselectTowerSkill(id, weapon, shield)) ? [skill] : [];
  });
  const available = new Set(pool.map(({ id }) => id));
  const chosen = [...new Set(progress.skills)].filter(id => available.has(id) && !fixed.includes(id)).slice(0, limit - fixed.length);
  return { fixed, pool, chosen, limit };
}

/** 用最新配裝重驗預選技能。固定技不可移除，滿格時仍可取消手動選擇。 */
export function toggleTowerSkill(
  character: TowerLoadout, inventory: readonly Pick<GearInstance, 'uid' | 'itemId'>[],
  progress: TowerProgress, id: string,
): TowerProgress | undefined {
  const { fixed, pool, chosen, limit } = towerSkillSelection(character, inventory, progress);
  if (fixed.includes(id) || !pool.some((skill) => skill.id === id)) return undefined;
  if (chosen.includes(id)) return { ...progress, skills: chosen.filter((skill) => skill !== id) };
  if (fixed.length + chosen.length >= limit) return undefined;
  return { ...progress, skills: [...chosen, id] };
}
