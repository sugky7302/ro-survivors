import type { Character } from '../../characters/character.types';
import { computeLoadoutStats } from '../../characters/stats/battle-stat-projection';
import type { BattleLoadoutSummary } from '../../characters/stats/compute-battle-stats';
import { weaponTiming } from '../../combat/attack-speed';
import { maxSkillSlotsForRank } from '../../combat/combat.constants';
import { EMPTY_BUFF_SNAPSHOT } from '../../combat/damage-pipeline';
import type { AccountStash } from '../../inventory/account-stash';
import { jobSkillIds } from '../../skills/expedition-catalog';
import { skillTooltipStats } from '../../skills/skill-modifiers';
import { createRuntimeSkillSlot } from '../../skills/skill-slots';
import { ACTIVE_SKILL_SPECS } from '../../skills/skill-specs.catalog';
import { getJobLineage, getTotalSpentPoints, refreshRuneTalents } from '../../talents/talent.rules';
import { expeditionSets } from '../expedition-sets';
import { forgeSkillEffects } from '../forge-skill-budget';
import { collectGearTriggers } from '../gear-effects/gear-triggers';
import { expeditionBanishLimit, expeditionSelection, type ExpeditionSelection } from './expedition';

/** 依職系與當前裝備建立學習池。技能等級決定學習權重。 */
export function expeditionPool(
  character: Character, loadout: BattleLoadoutSummary,
  levels: Readonly<Record<string, number>> = {},
) {
  const jobs = getJobLineage(character.promotion ?? character.job);
  const ids = new Set(jobs.flatMap(job => jobSkillIds(job, character)));
  const skills = [];
  for (const id of ids) {
    const spec = ACTIVE_SKILL_SPECS[id];
    if (!spec || id === loadout.basicSkillId || id.startsWith('atk_')) continue;
    if (spec.needsShield && !loadout.hasShield) continue;
    if (spec.weapons?.length && (!loadout.weaponType || !spec.weapons.includes(loadout.weaponType))) continue;
    const level = levels[id] ?? 0;
    const weight = level >= 2 ? 200 : level > 0 ? 150 : 100;
    skills.push({ id, name: spec.name, level, weight } as const);
  }
  return skills;
}

/** 換裝、套用預設與開局共用此檢查。僅保留依序仍有效且未超額的放逐。 */
export function resolveExpedition(
  pool: ReturnType<typeof expeditionPool>, unlocked: boolean, selection?: ExpeditionSelection,
) {
  const ids = new Set(pool.map(skill => skill.id));
  const limit = expeditionBanishLimit(ids.size, unlocked);
  const saved = expeditionSelection.safeParse(selection).data;
  const core = saved?.core && ids.has(saved.core) ? saved.core : null;
  const banished = saved?.banished.filter(id => ids.has(id)).slice(0, limit) ?? [];
  return { pool, limit, core, banished };
}

/** 開局鎖定的合法技能、學習權重與有效配置。 */
export type { ExpeditionPlan } from './expedition';

/** 依目前穿戴的實例計算預覽，不改動角色或倉庫。 */
export function previewExpedition(character: Character, stash: AccountStash) {
  const { loadout, derived, stats } = computeLoadoutStats({
    character, stash, secondJobSkillRules: true, forgeSkillRules: true,
  });
  return {
    stats, derived, activeSlots: maxSkillSlotsForRank(derived.jobRank), basicId: loadout.basicSkillId,
    basic: ACTIVE_SKILL_SPECS[loadout.basicSkillId]?.name ?? loadout.basicSkillId,
    spent: getTotalSpentPoints(character.talents, character.promotion ?? character.job),
    pool: expeditionPool(character, loadout, derived.skillLevelSources),
  };
}

/** 比較時只讀取目前穿戴項目。機率與內冷獨立顯示，不把念咒換算成常駐傷害。 */
export function expeditionGearPreview(character: Character, stash: AccountStash) {
  const worn = new Set(Object.values(character.equipped));
  const items = stash.inventory.filter(gear => worn.has(gear.uid));
  const current = refreshRuneTalents(character, items);
  // 新局只套用穿戴效果，局外天賦只決定候選。固定以一級普攻、無防禦與無增益比較。
  const { stats, derived, basicId } = previewExpedition({ ...current, talents: {} }, { ...stash, inventory: items });
  const slot = createRuntimeSkillSlot(basicId, true);
  const detail = skillTooltipStats(slot, [slot], stats, derived, EMPTY_BUFF_SNAPSHOT, false,
    { expeditionAgi: stats.agi, overflowRules: true });
  const hit = (detail?.damagePerHit ?? 0) * (detail?.overflow?.attack?.damageMultiplier ?? 1);
  const interval = detail?.cooldownMs ?? 0;
  const trigger = collectGearTriggers(items, true).find(rule => rule.event === 'OnHit' &&
    rule.skill === 'meteor_storm' && rule.cooldownMs === 250);
  const sets = expeditionSets(items);
  const shadow = items.some(item => item.runes?.includes('obsidian_disaster'));
  // 解鎖只讓天賦進入候選池，轉暗的影響需另列，不能扣掉開局火傷。
  const meteor = ACTIVE_SKILL_SPECS['meteor_storm']!;
  const fireLosses = shadow ? (stats.forgeSkillAffixes ?? []).flatMap(effect => {
    const fire = forgeSkillEffects([effect], meteor, 'fire').damage;
    return fire && !forgeSkillEffects([effect], meteor, 'dark').damage ? [Math.round(fire * 10000) / 100] : [];
  }) : [];
  return {
    fireLosses,
    hit: Number(hit.toFixed(2)),
    interval: Number(interval.toFixed(2)),
    dps: interval ? Number((1000 * hit / interval).toFixed(2)) : 0,
    aspd: Math.round(weaponTiming({ agi: stats.agi, flat: stats.flatAspd, percent: stats.attackRate }).rawAspd * 100) / 100,
    meteor: Math.round((trigger?.chance ?? 0) * 100),
    discovery: Math.round(stats.luckDiscoveryBonus * 1000) / 10,
    gold: Math.round((stats.luckGoldBonus + sets.gold) * 1000) / 10,
    explorer: sets.pieces,
  };
}
