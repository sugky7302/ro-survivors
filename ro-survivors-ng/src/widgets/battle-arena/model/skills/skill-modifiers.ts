import { basicAttackOverflow } from '@entities/character';
import {
  getSkillCountUnit,
  skillPrimaryCount,
  skillTooltipStatsRows,
  SkillCountUnit,
  SkillType,
  type ActiveSkillSpec,
  type SkillHitFlags,
} from '@entities/skill';
import {
  DIMINISH_AREA_RUN,
  DIMINISH_SKILL_MODS,
  TAEKWON_KICK_DAMAGE_MULTIPLIER,
  TAEKWON_KICK_IDS,
  UPGRADE_ASPECT_SPECS,
  castTimeSeconds,
  createEmptySkillMod,
  diminishCurve,
  hasteFactor,
} from '../battle-constants';
import type { BattlePlayerStats, BattleSkillTooltipStats } from '../battle-state';
import { type ActiveBuffSnapshot, computeSkillPower } from '../combat/damage-pipeline';
import { type BattleDerivedPower, addSkillMod, queryTalentExt } from '../player/player-init';
import {
  FORGE_SKILL_CAPS,
  canForgeAddProjectile,
  canForgeAdjustCooldown,
  canForgeAdjustRadius,
  forgeDamageFactor,
  forgeProjectileCounts,
  forgeSkillEffects,
} from '../forge-skill-budget';
import { type RuntimeSkillSlot, type SkillExecutionHost, type SkillUpgrades } from './skill-execution-host';
import { getActiveSkillSpec } from './skill-slots';
import { standaloneSkillDamageScale } from './standalone-balance';

const ELEMENT_BOLTS = ['firebolt', 'coldbolt', 'lightning'] as const;

/** 先合併局內箭術，再套用指定技能最多 +1 的裝備等級。 */
export function sharedSkillUpgrades(
  slot: RuntimeSkillSlot,
  skills: readonly RuntimeSkillSlot[],
  derived: BattleDerivedPower,
): SkillUpgrades {
  const shared = sharedRunSkillUpgrades(slot, skills, derived);
  const sources = derived.skillLevelSources?.[slot.id] ?? 0;
  if (slot.isBasic || sources < 1 || slot.level < 1) return shared;
  return {
    ...shared,
    rank: shared.rank + 1,
    gearLevel: {
      run: slot.level,
      shared: shared.rank - slot.level,
      gear: 1,
      effective: shared.rank + 1,
      capped: sources > 1,
    },
  };
}

/** 按當前天賦合併已取得箭術的局內等級和既有修飾。 */
function sharedRunSkillUpgrades(
  slot: RuntimeSkillSlot,
  skills: readonly RuntimeSkillSlot[],
  derived: BattleDerivedPower,
): SkillUpgrades {
  const isBolt = ELEMENT_BOLTS.some((id) => id === slot.id);
  if (!isBolt) return { rank: slot.level, up: slot.mods };

  const coldGroup = queryTalentExt(derived, 'allColdBolt') > 0;
  const modKey = coldGroup ? 'coldbolt' : slot.id;
  const element = ELEMENT_BOLTS.findIndex((id) => id === modKey);
  const conduit = (queryTalentExt(derived, 'boltConduit') & (1 << element)) !== 0;
  if (!coldGroup && !conduit) return { rank: slot.level, up: slot.mods };

  let rank = slot.level;
  let up = slot.mods;
  for (const peer of skills) {
    if (peer.id === slot.id || !ELEMENT_BOLTS.some((id) => id === peer.id)) continue;
    rank += peer.level - 1;
    up = addSkillMod(up, peer.mods);
  }
  return { rank, up };
}

/** 合併裝備／天賦／寶石修飾與局內升級修飾（對齊 `Weapon.mod`） */
export function computeEffectiveSkillMod(
  slot: RuntimeSkillSlot,
  spec: ActiveSkillSpec,
  stats: BattlePlayerStats,
  derived: BattleDerivedPower,
  easyMode: boolean,
  up = slot.mods,
  element = spec.element,
): {
  readonly dmgFactor: number;
  readonly cdBonus: number;
  readonly areaFactor: number;
  readonly reachFactor: number;
  readonly countBonus: number;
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
  const baseDmgFactor = power * scale * kickMultiplier;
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
export function effectiveProjectileCounts(spec: ActiveSkillSpec, stats: BattlePlayerStats, mods: ReturnType<typeof computeEffectiveSkillMod>) {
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
  stats: BattlePlayerStats,
  derived: BattleDerivedPower,
  buffs: ActiveBuffSnapshot,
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

/** 取保留小數及未受下限影響的冷卻，供自然普攻判定溢出。 */
function rawSkillCooldownMs(spec: ActiveSkillSpec, stats: BattlePlayerStats, buffs: ActiveBuffSnapshot, cdBonus: number): number {
  const totalHaste = stats.haste + cdBonus + buffs.haste / 100 + buffs.adrenaline / 100;
  return 1000 * (spec.cdBase * hasteFactor(totalHaste));
}

/**
 * 以指定數值計算一次自然普攻的間隔與溢出。
 *
 * 角色資訊的 ASPD 分項需要「角色自帶／裝備」兩個階段的間隔，
 * 這裡提供同一支公式，保證畫面與戰鬥使用相同的換算。
 */
export function basicAttackOverflowForStats(
  spec: ActiveSkillSpec,
  stats: BattlePlayerStats,
  buffs: ActiveBuffSnapshot,
  cdBonus: number,
): ReturnType<typeof basicAttackOverflow> {
  return basicAttackOverflow(rawSkillCooldownMs(spec, stats, buffs, cdBonus) / (buffs.basicAttackRate ?? 1));
}

/** 依武器、裝備與臨時加速計算此發自然普攻。 */
export function readAttackSpeed(
  slot: RuntimeSkillSlot, spec: ActiveSkillSpec, host: SkillExecutionHost, includeTemporaryRate = true,
) {
  if (!host.overflowRules || !slot.isBasic) return undefined;
  const up = host.sharedSkillUpgrades?.(slot).up;
  const { cdBonus } = computeEffectiveSkillMod(slot, spec, host.stats, host.derived, host.easyMode, up);
  const rate = includeTemporaryRate ? host.buffs.basicAttackRate ?? 1 : 1;
  return basicAttackOverflow(rawSkillCooldownMs(spec, host.stats, host.buffs, cdBonus) / rate);
}

/** 檢查該技能能否排回音。 */
export function canEcho(spec: ActiveSkillSpec): boolean {
  return spec.type !== SkillType.Buff && spec.type !== SkillType.Orbit && !spec.noRepeat;
}

/** 以施放所用的冷卻、詠唱與有效技能修飾組成提示數值。 */
export function skillTooltipStats(
  slot: RuntimeSkillSlot,
  skills: readonly RuntimeSkillSlot[],
  stats: BattlePlayerStats,
  derived: BattleDerivedPower,
  buffs: ActiveBuffSnapshot,
  easyMode: boolean,
  options: { readonly overflowRules?: boolean; readonly multiTargetRules?: boolean } = {},
): BattleSkillTooltipStats | undefined {
  const { overflowRules = false, multiTargetRules = true } = options;
  const spec = getActiveSkillSpec(slot.id);
  if (!spec) return undefined;
  const { rank, up, gearLevel } = sharedSkillUpgrades(slot, skills, derived);
  const mods = computeEffectiveSkillMod(slot, spec, stats, derived, easyMode, up);
  const attack = overflowRules && slot.isBasic
    ? basicAttackOverflowForStats(spec, stats, buffs, mods.cdBonus) : undefined;
  const effectiveCardDamage = easyMode ? slot.mods.dmg
    : diminishCurve(up.dmg, DIMINISH_SKILL_MODS.dmg) - diminishCurve(up.dmg - slot.mods.dmg, DIMINISH_SKILL_MODS.dmg);
  const totalDamageFactor = stats.damageMult * mods.dmgFactor;
  const projectileCounts = spec.type === SkillType.Projectile ? effectiveProjectileCounts(spec, stats, mods) : undefined;
  const reach = mods.reachFactor * stats.reachMult;
  const castSeconds = castTimeSeconds(skillBaseCastTime(spec), spec.castKind, stats.dex, stats.castHaste);
  return {
    ...(gearLevel && { gearLevel }),
    damagePerHit: Math.max(0, spec.dmgBase * totalDamageFactor),
    damageBonus: totalDamageFactor - 1,
    cardUpgrades: slot.mods,
    effectiveCardDamage,
    cooldownMs: attack?.cooldownMs ?? computeSkillCooldownMs(slot, spec, stats, derived, buffs, easyMode, up),
    ...(overflowRules && {
      overflow: {
        critChance: stats.critChance + buffs.crit + (spec.hit?.critBonus ?? 0)
          + (derived.skillHitMods[spec.id]?.critBonus ?? 0)
          + (slot.isBasic && buffs.blessing > 0 ? (derived.ext['blessCrit'] ?? 0) : 0),
        critMultiplier: stats.critMult + buffs.trueSight + (spec.hit?.critDmg ?? 0)
          + (derived.skillHitMods[spec.id]?.critDmg ?? 0),
        doubleChance: canEcho(spec) ? stats.doubleChance : undefined,
        attack,
      },
    }),
    baseCooldownMs: spec.cdBase * 1000,
    castSeconds,
    detail: skillTooltipStatsRows(spec, {
      rank,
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

/** 取得技能某個自定義效果值（如 endure 減傷、heal 治療量、provoke 易傷） */
export function getEffectVal(spec: ActiveSkillSpec, key: string, effectRank: number, fallback: number): number {
  const found = spec.effects?.find((e) => e.key === key);
  if (!found) return fallback;
  const raw = found.base + found.step * effectRank;
  return found.max !== undefined ? Math.min(found.max, raw) : raw;
}

/** 合併技能預設 hit 與天賦 `mod.hit` 命中旗標 */
export function mergeSkillHitFlags(
  base: SkillHitFlags | undefined,
  talentHit: SkillHitFlags | undefined,
  extra?: SkillHitFlags,
): SkillHitFlags {
  const out: Record<string, number | boolean | string | undefined> = {};
  for (const src of [base, talentHit, extra]) {
    if (!src) continue;
    for (const [k, v] of Object.entries(src)) {
      if (v === undefined) continue;
      if (typeof v === 'number' && typeof out[k] === 'number') {
        out[k] = (out[k] as number) + v;
      } else {
        out[k] = v;
      }
    }
  }
  return out;
}

/** 原作 Mn.finalCastTime 在技能第 1 級的 Tp 數值。 */
export function skillBaseCastTime(spec: ActiveSkillSpec): number {
  switch (spec.id) {
    case 'fire_wall': return 2;
    case 'thunderstorm':
    case 'soul_strike':
    case 'aqua_benedicta': return 1;
    case 'decrease_agi': return 1.5;
    default: return spec.castTime;
  }
}
