import { skillLevelMultiplier } from './skill-level-curve.rules';
import { ACTIVE_SKILL_SPECS } from './skill-specs.catalog';
import { compileSkillTags, matchesSkillTags, runtimeSkillTags } from './expedition-skill';
import { basicAttackOverflow } from '../combat/combat-overflow';
import { basicAttackOverflowForStats, rawSkillCooldownMs, weaponTiming } from '../combat/attack-speed';
export { basicAttackOverflowForStats } from '../combat/attack-speed';
import { getSkillCountUnit, SkillCountUnit } from './skill-count-unit';
import { skillPrimaryCount, skillTooltipStatsRows } from './skill-tooltip-stats';
import { SkillType } from './skill.constants';
import type { ActiveSkillSpec } from './skill-specs.schema';
import { DIMINISH_AREA_RUN, DIMINISH_SKILL_MODS, diminishCurve } from '../combat/formulas';
import {
  TAEKWON_KICK_DAMAGE_MULTIPLIER, TAEKWON_KICK_IDS, UPGRADE_ASPECT_SPECS, createEmptySkillMod,
} from '../combat/battle-constants';
import { activeTiming, castTimeSeconds, type CastModifiers, type CastPhases } from '../combat/cast-time';
import type { BattleSkillTooltipStats } from './skill-state';
import { computeSkillPower } from '../combat/damage-pipeline';
import { addSkillMod } from '../characters/stats/stat-accumulator';
import { queryTalentExt } from '../characters/stats/compute-battle-stats';
import {
  FORGE_SKILL_CAPS,
  canForgeAddProjectile,
  canForgeAdjustCooldown,
  canForgeAdjustRadius,
  forgeDamageFactor,
  forgeProjectileCounts,
  forgeSkillEffects,
} from '../equipment/forge-skill-budget';
import type { RuntimeSkillSlot, SkillExecutionHost, SkillUpgrades } from './skill-execution-host';
import type { SkillBuffs, SkillDerivedPower, SkillStats } from './skill-host-values';
import { getActiveSkillSpec } from './skill-slots';
import { skillCardDamageBonus } from './rules/skill-card-damage';
import { standaloneSkillDamageScale } from './rules/standalone-balance';
import { getEffectVal, skillBaseCastTime } from './rules/skill-values';

export { getEffectVal, mergeSkillHitFlags, skillBaseCastTime } from './rules/skill-values';

const ELEMENT_BOLTS = ['firebolt', 'coldbolt', 'lightning'] as const;

/** 解析實際施放的技能，原槽位仍獨立保存等級與冷卻。 */
export function boltCastId(id: string, derived: Pick<SkillDerivedPower, 'ext'>): string {
  return (id === 'firebolt' || id === 'lightning') && derived.ext['allColdBolt'] ? 'coldbolt' : id;
}

/** 火箭術、冰箭術、雷擊術每幾級多 1 發（Arvin 2026-12-16 定為 2 級）。 */
export const BOLT_COUNT_LEVEL_STEP = 2;

/** 元素箭隨技能等級自動多出的發數：Lv.1 為 0，之後每 {@link BOLT_COUNT_LEVEL_STEP} 級 +1。 */
export function boltLevelCount(skillId: string, level: number): number {
  return ELEMENT_BOLTS.some(id => id === skillId) ? Math.floor((Math.max(1, level) - 1) / BOLT_COUNT_LEVEL_STEP) : 0;
}

/** 只合併局內卡片效果。指定裝備等級只套用於已學會的主動技能。 */
export function sharedSkillUpgrades(
  slot: RuntimeSkillSlot,
  skills: readonly RuntimeSkillSlot[],
  derived: Pick<SkillDerivedPower, 'ext' | 'skillLevelSources'>,
): SkillUpgrades {
  const shared = sharedRunSkillUpgrades(slot, skills, derived);
  const sources = derived.skillLevelSources?.[slot.id] ?? 0;
  if (slot.isBasic || sources < 1 || slot.level < 1) return shared;
  return {
    ...shared,
    rank: slot.level + sources,
    gearLevel: {
      run: slot.level,
      shared: 0,
      gear: sources,
      effective: slot.level + sources,
      capped: false,
    },
  };
}

/** 目前天賦會把哪些其他箭術的卡片強化共享給這招（冰霜／雷壓／火焰導管與冰系共通）。 */
export function sharedRunSkillPeers(
  slot: RuntimeSkillSlot,
  skills: readonly RuntimeSkillSlot[],
  derived: Pick<SkillDerivedPower, 'ext'>,
): RuntimeSkillSlot[] {
  if (!ELEMENT_BOLTS.some((id) => id === slot.id)) return [];
  const coldGroup = queryTalentExt(derived, 'allColdBolt') > 0;
  const modKey = coldGroup ? 'coldbolt' : slot.id;
  const element = ELEMENT_BOLTS.findIndex((id) => id === modKey);
  const conduit = (queryTalentExt(derived, 'boltConduit') & (1 << element)) !== 0;
  if (!coldGroup && !conduit) return [];
  return skills.filter((peer) => peer.id !== slot.id && ELEMENT_BOLTS.some((id) => id === peer.id));
}

/** 按當前天賦合併已取得箭術的卡片修飾，保留各自的局內等級。 */
function sharedRunSkillUpgrades(
  slot: RuntimeSkillSlot,
  skills: readonly RuntimeSkillSlot[],
  derived: Pick<SkillDerivedPower, 'ext'>,
): SkillUpgrades {
  let up = slot.mods;
  for (const peer of sharedRunSkillPeers(slot, skills, derived)) up = addSkillMod(up, peer.mods);
  return { rank: slot.level, up };
}

/** 合併裝備／天賦／寶石修飾與局內升級修飾（對齊 `Weapon.mod`） */
export function computeEffectiveSkillMod(
  slot: RuntimeSkillSlot,
  spec: ActiveSkillSpec,
  stats: Pick<SkillStats, 'skillMods' | 'equipmentSkillMods' | 'forgeSkillAffixes' | 'areaRun' | 'areaBase' | 'areaMult'>,
  derived: SkillDerivedPower,
  easyMode: boolean,
  up = slot.mods,
  element = spec.element,
): {
  readonly dmgFactor: number;
  readonly cdBonus: number;
  readonly areaFactor: number;
  readonly reachFactor: number;
  readonly countBonus: number;
  /** 元素箭隨技能等級自動多出的每目標連發數。 */
  readonly hitsBonus: number;
  readonly targetsBonus: number;
  readonly pierceBonus: number;
  readonly speedBonus: number;
  readonly durationFactor: number;
  readonly effectRank: number;
  readonly forge?: {
    readonly healing: number;
    readonly baseDamageFactor: number;
    readonly gearProjectiles: number;
    readonly areaCapped: boolean;
  };
} {
  const gearMod = stats.skillMods[slot.id] ?? createEmptySkillMod();

  const upDmg = easyMode ? up.dmg : diminishCurve(up.dmg, DIMINISH_SKILL_MODS.dmg);
  const upCd = easyMode ? up.cd : diminishCurve(up.cd, DIMINISH_SKILL_MODS.cd);

  const power = computeSkillPower(spec, derived);
  const kickMultiplier = TAEKWON_KICK_IDS.has(slot.id) ? TAEKWON_KICK_DAMAGE_MULTIPLIER : 1;
  const equipment = stats.equipmentSkillMods?.[slot.id];
  const tagged = stats.equipmentSkillMods && forgeSkillEffects(stats.forgeSkillAffixes ?? [], spec, element);
  const scale = derived.standaloneBalanceRules ? standaloneSkillDamageScale(spec.id, spec.dmgScale) : spec.dmgScale;
  const levelScale = skillLevelMultiplier(slot.level, slot.isBasic ? 0 : derived.skillLevelSources?.[slot.id]);
  const baseDmgFactor = power * scale * kickMultiplier * levelScale;
  const talentDamage = gearMod.dmg - (equipment?.dmg ?? 0);
  const dmgFactor = (tagged ? forgeDamageFactor(talentDamage, (equipment?.dmg ?? 0) + tagged.damage, upDmg)
    : 1 + gearMod.dmg + upDmg) * baseDmgFactor;
  const cdBonus = gearMod.cd + upCd - (tagged && !canForgeAdjustCooldown(spec) ? equipment?.cd ?? 0 : 0);

  const areaRunTotal = stats.areaRun + up.area;
  const areaRun = diminishCurve(areaRunTotal, DIMINISH_AREA_RUN);
  const radiusBase = 1 + stats.areaBase + gearMod.area - (equipment?.area ?? 0);
  const radiusBeforeCards = radiusBase + diminishCurve(stats.areaRun, DIMINISH_AREA_RUN);
  const gearRadius = (equipment?.area ?? 0) + (tagged?.area ?? 0);
  const scaledRadius = tagged && canForgeAdjustRadius(spec)
    ? Math.min(radiusBeforeCards * FORGE_SKILL_CAPS.combinedArea,
        radiusBase + Math.min(radiusBeforeCards * FORGE_SKILL_CAPS.area, gearRadius) + areaRun)
    : 1 + stats.areaBase + (tagged ? gearMod.area - (equipment?.area ?? 0) : gearMod.area) + areaRun;
  const areaFactor = scaledRadius / Math.max(0.01, stats.areaMult);

  const reachFactor = 1 + gearMod.reach + up.reach;
  const countBonus = Math.round(gearMod.count + up.count);
  /** 元素箭的等級發數加在每個目標的連發數，不增加目標數。 */
  const hitsBonus = boltLevelCount(slot.id, slot.level);
  const targetsBonus = Math.round(gearMod.targets + up.targets);
  const pierceBonus = gearMod.pierce + up.pierce;
  const speedBonus = gearMod.speed + up.speed;
  const durationFactor = 1 + gearMod.duration + up.duration;
  const effectRank = gearMod.effect + up.effect;

  return {
    dmgFactor,
    cdBonus,
    areaFactor,
    reachFactor,
    countBonus,
    hitsBonus,
    targetsBonus,
    pierceBonus,
    speedBonus,
    durationFactor,
    effectRank,
    ...(tagged && { forge: {
      healing: 1 + Math.min(FORGE_SKILL_CAPS.healing, tagged.healing),
      baseDamageFactor: (1 + talentDamage) * baseDmgFactor,
      gearProjectiles: tagged.count,
      areaCapped: canForgeAdjustRadius(spec) && (gearRadius > radiusBeforeCards * FORGE_SKILL_CAPS.area ||
        scaledRadius >= radiusBeforeCards * FORGE_SKILL_CAPS.combinedArea),
    } }),
  };
}

/** 合併已學技能原生發數、局內卡片及裝備。 */
export function effectiveProjectileCounts(
  spec: ActiveSkillSpec,
  stats: Pick<SkillStats, 'extraProjectiles' | 'gearProjectiles' | 'equipmentSkillMods' | 'skillMods'>,
  mods: ReturnType<typeof computeEffectiveSkillMod>,
) {
  const ordinary = skillPrimaryCount(spec, mods.countBonus + stats.extraProjectiles);
  if (!mods.forge) return { native: ordinary, total: ordinary, capped: false };
  const gearProjectiles = stats.gearProjectiles ?? 0;
  const nonGearCount = stats.extraProjectiles - gearProjectiles;
  const equipmentCount = stats.equipmentSkillMods?.[spec.id]?.count ?? 0;
  const baseline = skillPrimaryCount(spec, (stats.skillMods[spec.id]?.count ?? 0) - equipmentCount);
  const withoutEquipment = skillPrimaryCount(spec, mods.countBonus + nonGearCount - equipmentCount);
  if (getSkillCountUnit(spec.id) !== SkillCountUnit.Projectile) {
    return { native: withoutEquipment, total: withoutEquipment, capped: false };
  }
  const budgetedGearCount = canForgeAddProjectile(spec) ? mods.forge.gearProjectiles : 0;
  const counts = forgeProjectileCounts(baseline, withoutEquipment, budgetedGearCount);
  return { ...counts, capped: budgetedGearCount >= 1 && counts.total === counts.native };
}

/** 計算技能最終冷卻（毫秒，對齊 `Weapon.finalCooldown`） */
export function computeSkillCooldownMs(
  slot: RuntimeSkillSlot,
  spec: ActiveSkillSpec,
  stats: SkillStats,
  derived: SkillDerivedPower,
  buffs: Pick<SkillBuffs, 'haste' | 'adrenaline'>,
  easyMode: boolean,
  up = slot.mods,
): number {
  const eff = computeEffectiveSkillMod(slot, spec, stats, derived, easyMode, up);
  if (!stats.equipmentSkillMods || !canForgeAdjustCooldown(spec)) {
    return Math.max(120, Math.round(rawSkillCooldownMs(spec, stats, buffs, eff.cdBonus)));
  }
  const gearHaste = stats.equipmentSkillMods[slot.id]?.cd ?? 0;
  const talentHaste = (stats.skillMods[slot.id]?.cd ?? 0) - gearHaste;
  const base = rawSkillCooldownMs(spec, stats, buffs, talentHaste);
  const withEquipment = rawSkillCooldownMs(spec, stats, buffs, talentHaste + gearHaste);
  const taggedReduction = forgeSkillEffects(stats.forgeSkillAffixes ?? [], spec, spec.element).cd;
  const equipment = Math.max(base * (1 - FORGE_SKILL_CAPS.cooldown), withEquipment * Math.max(0, 1 - taggedReduction));
  const withCards = rawSkillCooldownMs(spec, stats, buffs, eff.cdBonus);
  const combined = Math.max(base * FORGE_SKILL_CAPS.combinedCooldown, equipment * withCards / withEquipment);
  return Math.max(120, Math.round(combined));
}

/** 依武器、裝備與臨時加速計算此發自然普攻。 */
export function readAttackSpeed(
  slot: RuntimeSkillSlot, spec: ActiveSkillSpec, host: SkillExecutionHost, includeTemporaryRate = true,
) {
  if (!host.overflowRules || !slot.isBasic) return undefined;
  const up = host.sharedSkillUpgrades?.(slot).up;
  const { cdBonus } = computeEffectiveSkillMod(slot, spec, host.stats, host.derived, host.easyMode, up);
  if (host.expeditionAgi !== undefined) {
    return expeditionAttack(host.expeditionAgi, host.stats, host.buffs, cdBonus, includeTemporaryRate);
  }
  return basicAttackOverflowForStats(spec, host.stats, host.buffs, cdBonus, includeTemporaryRate);
}

/** 檢查該技能能否排回音。 */
export function canEcho(spec: ActiveSkillSpec): boolean {
  return spec.type !== SkillType.Buff && spec.type !== SkillType.Orbit && !spec.noRepeat;
}

/** 以施放所用的冷卻、詠唱與有效技能修飾組成提示數值。 */
export function skillTooltipStats(
  slot: RuntimeSkillSlot,
  skills: readonly RuntimeSkillSlot[],
  stats: SkillStats,
  derived: SkillDerivedPower,
  buffs: SkillBuffs,
  easyMode: boolean,
  options: {
    readonly expeditionAgi?: number; readonly overflowRules?: boolean; readonly multiTargetRules?: boolean;
    readonly combatBalanceRules?: boolean;
  } = {},
): BattleSkillTooltipStats | undefined {
  const { overflowRules = false, multiTargetRules = true } = options;
  const spec = getActiveSkillSpec(boltCastId(slot.id, derived));
  if (!spec) return undefined;
  const { up, gearLevel } = sharedSkillUpgrades(slot, skills, derived);
  const mods = computeEffectiveSkillMod(slot, spec, stats, derived, easyMode, up);
  const timing = options.expeditionAgi !== undefined && !slot.isBasic
    ? phasedActive(spec, stats, buffs, mods.cdBonus, slot.id === spec.id ? derived.ext['cast:' + spec.id] : 0) : undefined;
  const attack = options.expeditionAgi !== undefined && slot.isBasic
    ? expeditionAttack(options.expeditionAgi, stats, buffs, mods.cdBonus, true)
    : overflowRules && slot.isBasic
    ? basicAttackOverflowForStats(spec, stats, buffs, mods.cdBonus) : undefined;
  const effectiveCardDamage = easyMode ? slot.mods.dmg
    : diminishCurve(up.dmg, DIMINISH_SKILL_MODS.dmg) - diminishCurve(up.dmg - slot.mods.dmg, DIMINISH_SKILL_MODS.dmg);
  const upgradeDamage = options.combatBalanceRules ? skillCardDamageBonus(slot.id, slot.history.length) : 0;
  const totalDamageFactor = stats.damageMult * mods.dmgFactor * (1 + upgradeDamage);
  const projectileCounts = spec.type === SkillType.Projectile ? effectiveProjectileCounts(spec, stats, mods) : undefined;
  const reach = mods.reachFactor * stats.reachMult;
  const castSeconds = timing ? timing.castMs / 1000 : castTimeSeconds(skillBaseCastTime(spec), spec.castKind, stats.dex + stats.int / 2, stats.castHaste);
  return {
    ...(gearLevel && { gearLevel }),
    damagePerHit: Math.max(0, spec.dmgBase * totalDamageFactor),
    damageBonus: totalDamageFactor - 1,
    ...(upgradeDamage > 0 && { upgradeDamage }),
    cardUpgrades: slot.mods,
    effectiveCardDamage,
    cooldownMs: attack?.cooldownMs ?? (timing ? timing.actionMs + timing.cooldownMs : undefined) ?? computeSkillCooldownMs(slot, spec, stats, derived, buffs, easyMode, up),
    ...(overflowRules && {
      overflow: {
        critChance: stats.critChance + buffs.crit + (spec.hit?.critBonus ?? 0)
          + (slot.id === spec.id ? derived.skillHitMods[spec.id]?.critBonus ?? 0 : 0)
          + (slot.isBasic && buffs.blessing > 0 ? (derived.ext['blessCrit'] ?? 0) : 0),
        critMultiplier: stats.critMult + buffs.trueSight + (spec.hit?.critDmg ?? 0)
          + (slot.id === spec.id ? derived.skillHitMods[spec.id]?.critDmg ?? 0 : 0),
        doubleChance: canEcho(spec) && (options.expeditionAgi === undefined || slot.isBasic || allowsExpeditionEcho(spec.id)) ? (slot.id === spec.id ? echoChance(stats.doubleChance, derived, spec.id, timing?.excessCast) : stats.doubleChance) : undefined,
        attack,
      },
    }),
    baseCooldownMs: timing ? expeditionTiming(spec.id, { dex: 0, int: 0 }).cooldownMs : spec.cdBase * 1000,
    castSeconds,
    detail: skillTooltipStatsRows(spec, {
      extraHits: mods.effectRank + mods.hitsBonus,
      count: projectileCounts ? projectileCounts.total - skillPrimaryCount(spec) : mods.countBonus,
      countCapped: projectileCounts?.capped,
      targets: spec.type === SkillType.Multi && (!multiTargetRules || spec.id === 'blitz_beat') ? 0 : mods.targetsBonus,
      area: spec.aspects.includes('area') ? mods.areaFactor * stats.areaMult - 1 : 0,
      areaCapped: mods.forge?.areaCapped || slot.mods.area >= UPGRADE_ASPECT_SPECS.area.max - 1e-9,
      splashAreaFactor: mods.areaFactor * stats.areaMult,
      reach: spec.aspects.includes('reach') ? reach - 1 : 0,
      pierce: spec.type === SkillType.Projectile ? Math.min(1, Math.max(0, stats.pierceChance + mods.pierceBonus)) : 0,
      speed: (1 + mods.speedBonus) * (spec.type === SkillType.Projectile ? stats.projSpeedMult : 1) - 1,
      duration: mods.durationFactor - 1,
    }),
    effects: (spec.effects ?? []).map((effect) => ({
      key: effect.key,
      value: getEffectVal(spec, effect.key, mods.effectRank, effect.base),
    })),
  };
}

const rapid = { castMs: 600, actionMs: 1000, cooldownMs: 0 };
const burst = { castMs: 1200, actionMs: 300, cooldownMs: 6000 };
// 元素箭三招各自略有不同：火箭最快、冰箭居中、雷擊（多目標）最慢。
const phaseOverrides: Readonly<Partial<Record<string, CastPhases>>> = {
  firebolt: { castMs: 800, actionMs: 300, cooldownMs: 1700 },
  coldbolt: { castMs: 1000, actionMs: 300, cooldownMs: 2200 },
  lightning: { castMs: 1200, actionMs: 300, cooldownMs: 3000 },
  double_strafe: rapid, meteor_storm: burst, sonic_blow: burst,
};

/** 在學習或修飾來源異動時重算主動技能三段時間。未知技能不得進入自動排程。 */
export function expeditionTiming(id: string, stats: CastModifiers) {
  const spec = ACTIVE_SKILL_SPECS[id];
  if (!spec || !Object.hasOwn(ACTIVE_SKILL_SPECS, id)) throw new RangeError('找不到技能 ' + id);
  return activeTiming(phaseOverrides[id] ?? {
    castMs: 1000 * skillBaseCastTime(spec), actionMs: 300, cooldownMs: 1000 * spec.cdBase,
  }, spec.castKind, stats);
}

/** 攻速百分比與固定加值只套用普攻，臨時倍率仍受 140 毫秒下限約束。 */
export function expeditionAttack(agi: number, stats: SkillStats, buffs: SkillBuffs, cd: number, temporary: boolean) {
  const timing = weaponTiming({ agi, flat: stats.flatAspd, percent: cd + (stats.attackRate ?? 0) + buffs.adrenaline / 100 });
  const rate = temporary ? Math.max(1, buffs.basicAttackRate ?? 1) : 1;
  const duration = Math.max(140, timing.intervalMs / rate);
  return { ...basicAttackOverflow(duration), cooldownMs: duration, attacksPerSecond: 1000 / duration,
    damageMultiplier: 1 + timing.bonus };
}

/** 顯示及施放使用相同減免。普攻加速和固定動作均不計入冷卻減免。 */
export function phasedActive(spec: ActiveSkillSpec, stats: SkillStats, buffs: SkillBuffs, cd: number, castBuff = 0) {
  return expeditionTiming(spec.id, { dex: stats.dex, int: stats.int, castReduction: stats.castHaste + castBuff,
    cdr: stats.haste + buffs.haste / 100 + cd });
}

/** 只有本局取得回響共鳴後，才將有詠唱技能的超額減免折半加入複製機率。 */
export function echoChance(base: number, derived: SkillDerivedPower, skillId: string, excessCast = 0): number {
  return base + (derived.ext['double:' + skillId] ?? 0) + (derived.ext['echoResonance'] ? excessCast / 2 : 0);
}

const forbiddenCopies = (['aura', 'movement', 'support'] as const).map(tag => compileSkillTags([tag]));

/** 普攻二刀連擊另行判定。位移、光環及支援招式不能複製。 */
export function allowsExpeditionEcho(id: string): boolean {
  const tags = runtimeSkillTags(id);
  return !forbiddenCopies.some(mask => matchesSkillTags(tags, mask));
}
