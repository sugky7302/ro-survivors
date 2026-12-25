import { load, STAGES } from './profiles.mjs';
import { toPt } from './unit.mjs';

const { computeLoadoutStats } = load('src/game/characters/stats/battle-stat-projection.ts');
const { computeSkillDamage, computeMonsterDamageToPlayer, createEmptyMonsterStatuses, EMPTY_BUFF_SNAPSHOT } =
  load('src/game/combat/damage-pipeline.ts');
const { createRuntimeSkillSlot } = load('src/game/skills/skill-slots.ts');
const { skillTooltipStats } = load('src/game/skills/skill-modifiers.ts');
const { ACTIVE_SKILL_SPECS } = load('src/game/skills/skill-specs.catalog.ts');
const { getMonsterAttributes } = load('src/game/monsters/monsters.rules.ts');

/** 正式規則沒有單一答案的假設。調整後須重跑 validate.mjs 與報告。 */
export const PARAMS = {
  /** 單次來襲傷害占標準配裝最大生命的比例。決定固定護甲的價值。 */
  hitShare: 0.12,
  /** 計入回復的交戰秒數。 */
  sustainSeconds: 20,
  /** 群體命中與涵蓋的次方，沿用 skill-value 的模擬校準。 */
  crowdExponent: 0.5,
};
const PRECISION = 1e4;

/** 合併屬性相同的怪物並保留出現次數，以總體平均評估條件式傷害。 */
function population(ids) {
  const groups = new Map();
  for (const id of ids) {
    const { race, element, size, elementLevel } = getMonsterAttributes(id) ?? {};
    const key = [race, element, size, elementLevel].join();
    const group = groups.get(key) ?? { id, weight: 0 };
    group.weight++;
    groups.set(key, group);
  }
  return [...groups.values()];
}
const NORMAL = population(STAGES.flatMap(stage => stage.gate.monsters));
const BOSS = population(STAGES.map(stage => stage.gate.mvp?.id).filter(Boolean));

/** 對指定怪物群計算一擊的期望傷害。固定變異中點，暴擊與未暴擊依機率加權。 */
function expectedHit(profile, computed, slot, detail, targets, boss) {
  const spec = ACTIVE_SKILL_SPECS[slot.id];
  const chance = Math.min(1, Math.max(0, detail.overflow?.critChance ?? computed.stats.critChance));
  let sum = 0;
  let weight = 0;
  // 正式函式會再乘全域傷害，因此先由面板單擊扣回。放大後計算可避免整數捨入吃掉小幅差異。
  const rawDamage = PRECISION * detail.damagePerHit / computed.stats.damageMult;
  for (const target of targets) {
    /** 固定傷害變異在中點，並用指定的亂數取樣暴擊分支。 */
    const hit = roll => {
      let first = true;
      return computeSkillDamage({
        rawDamage, skillId: slot.id, isBasic: slot.isBasic, element: spec.element, hitFlags: spec.hit,
        stats: computed.stats, derived: computed.derived, buffs: EMPTY_BUFF_SNAPSHOT, playerJobId: profile.job,
        lowHp: false, playerStill: true, comboDmgMult: 1, easyMode: false, monsterDefId: target.id,
        monsterLevel: profile.level, monsterIsBoss: boss, monsterIsElite: false, mvpJob: boss ? profile.job : undefined,
        monsterStatuses: createEmptyMonsterStatuses(), expandedContent: true, overflowRules: true,
        expandedCardAttackModifiers: computed.loadout.expandedAttackModifiers,
        attackMultiplier: detail.overflow?.attack?.damageMultiplier,
        rng: () => { const value = first ? 0.5 : roll; first = false; return value; },
      }).amount / PRECISION;
    };
    const miss = chance < 1 ? hit(1) * (1 - chance) : 0;
    sum += target.weight * (miss + (chance > 0 ? hit(-1) * chance : 0));
    weight += target.weight;
  }
  return weight ? sum / weight : 0;
}

/** 依普攻與核心技能計算每秒期望傷害。群體另計投射物數與範圍。 */
function output(profile, computed) {
  const { stats, derived, loadout } = computed;
  const total = { single: 0, crowd: 0, skills: {} };
  for (const id of new Set([loadout.basicSkillId, profile.core].filter(Boolean))) {
    const slot = createRuntimeSkillSlot(id, id === loadout.basicSkillId);
    const spec = ACTIVE_SKILL_SPECS[id];
    if (!spec || (spec.weapons?.length && !spec.weapons.includes(loadout.weaponType))) continue;
    const detail = skillTooltipStats(slot, [slot], stats, derived, EMPTY_BUFF_SNAPSHOT, false,
      { expeditionAgi: stats.agi, overflowRules: true, combatBalanceRules: true });
    if (!detail || !(detail.damagePerHit > 0)) continue;
    // 主動技能的 cooldownMs 只含固定動作與冷卻，詠唱另加。
    const seconds = detail.cooldownMs / 1000 + (slot.isBasic ? 0 : detail.castSeconds);
    const rate = (1 + Math.min(1, detail.overflow?.doubleChance ?? 0)) / seconds;
    const spread = spec.type === 'projectile'
      ? 1 + Math.max(0, stats.extraProjectiles) / Math.max(1, spec.count ?? 1)
      : spec.type === 'aoe' || spec.type === 'zone' ? stats.areaMult ** 2 : 1;
    const single = rate * expectedHit(profile, computed, slot, detail, BOSS, true);
    const crowd = rate * expectedHit(profile, computed, slot, detail, NORMAL, false) * spread ** PARAMS.crowdExponent;
    total.single += single;
    total.crowd += crowd;
    total.skills[id] = { single, crowd };
  }
  return total;
}

/** 計算死亡前可承受的原始傷害。回復包含固定交戰時間內的再生與吸血。 */
function survival(profile, computed, single, rawHit) {
  const { stats, loadout } = computed;
  let taken = 0;
  let weight = 0;
  for (const target of NORMAL) {
    const { hpDamage } = computeMonsterDamageToPlayer({
      rawDamage: rawHit * PRECISION, stats: { ...stats, armor: stats.armor * PRECISION }, shield: 0,
      buffs: EMPTY_BUFF_SNAPSHOT, expandedContent: true, attackerDefId: target.id,
      expandedCardDefenseModifiers: loadout.expandedDefenseModifiers, rng: () => 1,
    });
    taken += target.weight * hpDamage / PRECISION;
    weight += target.weight;
  }
  const regen = stats.regen + stats.regenStill + stats.regen5 / 5 + stats.regenPct5 * stats.maxHp / 5;
  const pool = stats.maxHp + PARAMS.sustainSeconds * (regen + stats.lifesteal * single);
  return pool / ((taken / weight / rawHit) * (1 - stats.flee));
}

/** 回傳配裝的絕對量。比較不同配裝時須沿用基準的 rawHit，避免生命提高時敵人同步變強。 */
export function measure(profile, rawHit) {
  const computed = computeLoadoutStats({ character: profile.character, stash: profile.stash, expandedContent: true,
    combatBalanceRules: true, secondJobSkillRules: true });
  const damage = output(profile, computed);
  const hit = rawHit ?? PARAMS.hitShare * computed.stats.maxHp;
  const { stats } = computed;
  return {
    ...damage, survival: survival(profile, computed, damage.single, hit), rawHit: hit, computed,
    economy: stats.expMult * stats.zenyMult * (1 + stats.luckGoldBonus) * (1 + stats.discovery + stats.luckDiscoveryBonus),
  };
}

/** 以 pt 回傳四個面向的差值。正值代表改動有利。 */
export function compare(before, after) {
  return Object.fromEntries(['single', 'crowd', 'survival', 'economy']
    .map(axis => [axis, toPt(after[axis], before[axis])]));
}

/** 目前模型已納入四面向的屬性。其餘有變動的欄位必須標示為需要模擬。 */
const COVERED = new Set(['str', 'agi', 'vit', 'int', 'dex', 'luk', 'intPoints', 'atk', 'matk', 'atkRanged', 'def', 'mdef',
  'perfectFlee', 'luckGoldBonus', 'luckDiscoveryBonus', 'armor', 'maxHp', 'maxHpPct', 'flatAspd', 'attackRate',
  'damageMult', 'refineMultiplier', 'exaltedDamage', 'damageReduction', 'critChance', 'critMult', 'doubleChance', 'flee',
  'haste', 'castHaste', 'areaMult', 'areaBase', 'extraProjectiles', 'gearProjectiles', 'regen', 'regenStill',
  'regen5', 'regenPct5', 'lifesteal', 'expMult', 'zenyMult', 'discovery', 'bossUndeadMult', 'bossEliteMult']);

/** 列出模型無法換算的異動屬性，避免把機制類物品誤判為沒有價值。 */
export function uncovered(before, after) {
  /** 比較模型快照，納入只在其中一份快照出現的欄位。 */
  const changed = (a = {}, b = {}) => [...new Set([...Object.keys(a), ...Object.keys(b)])]
    .filter(key => JSON.stringify(a[key]) !== JSON.stringify(b[key]));
  return [
    ...changed(before.computed.stats, after.computed.stats).filter(key => !COVERED.has(key)),
    ...changed(before.computed.derived.ext, after.computed.derived.ext).map(key => 'ext:' + key),
    ...['expandedStatusInflictors', 'expandedStatusOnHitTaken'].filter(key =>
      JSON.stringify(before.computed.loadout[key]) !== JSON.stringify(after.computed.loadout[key])),
  ];
}
