import { inSkillCone, selectSkillConeAngle } from './skill-cone-targets';
import { getSkillProgram } from '@entities/skill';
import { executeSkillAtoms } from './skill-atom-executor';
import { elementBoltTargetDelay, findBoltFallback, findNearestBoltReplacement } from './skill-bolt-targets';
import { BLITZ_DEADLY_FLIGHT, BLITZ_DIVE_INTERVAL_MS, DETECTING_FLIGHT, blitzFlight } from './falcon-timing';
/**
 * 全 199 技能執行與升級引擎（179 個 Ae/Ye/Ct/YT 技能＋20 個武器普攻）。
 * 涵蓋全部 8 種主動技能原型（single、aoe、control、projectile、buff、multi、zone、orbit）、
 * 全部 52 個客製化 onFire 技能、所有 SKILL_REGISTRY 參數（cone/slam/stagger/zoneSlow/lowHp）
 * 以及全部技能內 `ie(t, "...")` 天賦查詢與 `mod.hit` 天賦命中效果。
 * 零 Angular / Three.js / DOM 依賴。
 */

import { BASIC_ATTACK_CAP_MS, basicAttackOverflow, rollOverflow } from '@entities/character';
import {
  CARD_MELEE_BASIC_TARGET_CAP,
  CARD_PROJECTILE_CAP,
  CARD_PULSE_CAP,
  CARD_TARGET_CAP,
  ACTIVE_SKILL_SPECS,
  PASSIVE_SKILL_SPECS,
  SKILL_REGISTRY,
  deityScale,
  LIGHTNING_CHAIN_RADIUS_METERS,
  MAGE_DEITY,
  isSecondJobSkill,
  getSkillCountUnit,
  isMeleeBasicSkill,
  PROJECTILE_CAP_SKILLS,
  skillBurstCount,
  skillLevelValue,
  skillPrimaryCount,
  skillTooltipStatsRows,
  ZERO_COUNT_SKILLS,
  SkillCountUnit,
  SkillTag,
  SkillType,
  type ActiveSkillSpec,
  type SkillHitFlags,
} from '@entities/skill';

import {
  DIMINISH_AREA_RUN,
  DIMINISH_SKILL_MODS,
  DOUBLE_CAST_ECHO_DELAY_SEC,
  DMG_UPGRADE_BY_RARITY,
  RARITY_UPGRADE_MULTS,
  TAEKWON_KICK_DAMAGE_MULTIPLIER,
  TAEKWON_KICK_IDS,
  UPGRADE_ASPECT_SPECS,
  castTimeSeconds,
  createEmptySkillMod,
  diminishCurve,
  hasteFactor,
  integerAspectGain,
} from './battle-constants';
import { ZERO_DAMAGE_SKILL_IDS } from './battle-constants';
import {
  COLD_BOLT_CAST_SOUNDS,
  COLD_BOLT_CAST_VOLUME,
  ELEMENT_BOLT_FLIGHT_MS,
  ELEMENT_BOLT_SKILLS,
  FIRE_BOLT_CAST_SOUNDS,
  skillCastVolume,
  skillHitVolume,
  SOUL_STRIKE_FLIGHT_MS,
  thunderstormImpactSound,
} from './battle-skill-audio';
import type {
  BattleCastVisual,
  BattlePlayerStats,
  BattleSkillModDelta,
  BattleSkillLevelBreakdown,
  BattleSkillSlotState,
  BattleSkillTooltipStats,
  BattleSkillUpgradeEntry,
} from './battle-state';
import {
  type ActiveBuffSnapshot,
  computeSkillPower,
} from './damage-pipeline';
import { type BattleDerivedPower, addSkillMod, queryTalentExt } from './player-init';
import {
  applyDeityStatusInRadius,
  bounceCartRevolution,
  endDeityScatter,
  fireDeityLine,
  fireSharpStrafe,
  scheduleColuceo,
  scheduleEpiclesis,
  scheduleJudex,
  startStampede,
} from './skill-deity-effects';
import {
  FORGE_SKILL_CAPS, canForgeAddProjectile, canForgeAdjustCooldown, canForgeAdjustRadius,
  forgeDamageFactor, forgeProjectileCounts, forgeSkillEffects,
} from './forge-skill-budget';
import { findClusterSpot, type ClusterSpot } from './cluster-targeting';
import { executeSecondJobSkill } from './second-job-casts';
import { compareTargetPriority } from './target-priority';
import { createDamageNumberSeries, type RuntimeSkillSlot, type SkillExecutionHost, type SkillGroundCast,
  type SkillHitContext, type SkillTargetRef, type SkillUpgrades } from './skill-execution-host';

export type { RuntimeSkillSlot, SkillExecutionHost, SkillTargetRef } from './skill-execution-host';

export { getSkillCountUnit } from '@entities/skill';

/** 查詢主動技能規格 */
export function getActiveSkillSpec(skillId: string): ActiveSkillSpec | undefined {
  return ACTIVE_SKILL_SPECS[skillId];
}

/** 查詢被動技能規格 */
export function isPassiveSkill(skillId: string): boolean {
  return Object.hasOwn(PASSIVE_SKILL_SPECS, skillId);
}

/** 建立新習得主動／普攻技能的執行期槽位 */
export function createRuntimeSkillSlot(skillId: string, isBasic: boolean): RuntimeSkillSlot {
  const spec = ACTIVE_SKILL_SPECS[skillId];
  const baseCdMs = Math.max(150, Math.round((spec?.cdBase ?? 2) * 1000));
  return {
    id: skillId,
    isBasic,
    level: 1,
    cooldownMs: isBasic ? 150 : 400,
    maxCooldownMs: baseCdMs,
    castingMs: 0,
    castingTotalMs: 0,
    echoDelayMs: 0,
    echoAimX: 1,
    echoAimY: 0,
    mods: createEmptySkillMod(),
    history: [],
    casts: 0,
  };
}

/** 轉換為公開唯讀 BattleSkillSlotState */
export function toPublicSkillSlot(slot: RuntimeSkillSlot, gearLevel?: BattleSkillLevelBreakdown): BattleSkillSlotState {
  const spec = ACTIVE_SKILL_SPECS[slot.id];
  return {
    id: slot.id,
    isBasic: slot.isBasic,
    level: slot.level,
    ...(gearLevel && { gearLevel }),
    cooldownMs: Math.max(0, Math.round(slot.cooldownMs)),
    maxCooldownMs: Math.max(1, Math.round(slot.maxCooldownMs)),
    ...(slot.castingMs > 0 ? {
      castingMs: slot.castingMs,
      castingTotalMs: slot.castingTotalMs,
      ...(spec && { castVisual: { element: spec.element, area: slot.groundCast?.area } }),
    } : {}),
    mods: { ...slot.mods },
    history: [...slot.history],
  };
}

/** Conduit 的位元依火、水、風排列，對齊原作 Zh 和 wk。 */
/** 原作 Frost Diver 的冰柱在出手 550 ms 後判定命中。 */
const FROST_DIVER_FLIGHT_MS = 550;

/** 原作 kt.delay 的秘法射擊飛行時間。 */
const ARCANE_SHOT_FLIGHT_MS = 180;

/** 原作 kt.delay 的神聖之光落點延遲。 */
const HOLY_LIGHT_IMPACT_MS = 100;

/** 原作 Kt 當下結算近戰傷害。用短暫的固定時間分開出手與命中回饋。 */
const MELEE_HIT_FEEDBACK_MS = 100;

/** 原作 kt 在同一目標上發射多支元素箭的間距。 */
const ELEMENT_BOLT_BURST_GAP_MS = 100;

/** 雷暴 STR 在第 12 格（60 fps）首次觸地。 */
const THUNDERSTORM_FIRST_HIT_MS = 200;

/** 原作 kt 在飛行期間尋找替代目標的範圍。 */
const ELEMENT_BOLT_FALLBACK_RANGE = 180;
/** 原作 kt 的雷擊落點可選擇 450 世界單位內的備援目標。 */
const ELEMENT_BOLT_IMPACT_FALLBACK_RANGE = 450;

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
  const baseDmgFactor = power * spec.dmgScale * kickMultiplier;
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
function effectiveProjectileCounts(spec: ActiveSkillSpec, stats: BattlePlayerStats, mods: ReturnType<typeof computeEffectiveSkillMod>) {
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
  return basicAttackOverflow(rawSkillCooldownMs(spec, stats, buffs, cdBonus));
}

/** 依武器、裝備與臨時加速計算此發自然普攻。 */
function readAttackSpeed(slot: RuntimeSkillSlot, spec: ActiveSkillSpec, host: SkillExecutionHost) {
  if (!host.overflowRules || !slot.isBasic) return undefined;
  const up = host.sharedSkillUpgrades?.(slot).up;
  const { cdBonus } = computeEffectiveSkillMod(slot, spec, host.stats, host.derived, host.easyMode, up);
  return basicAttackOverflow(rawSkillCooldownMs(spec, host.stats, host.buffs, cdBonus));
}

/** 檢查該技能能否排回音。 */
function canEcho(spec: ActiveSkillSpec): boolean {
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
    ? basicAttackOverflow(rawSkillCooldownMs(spec, stats, buffs, mods.cdBonus)) : undefined;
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
function getEffectVal(spec: ActiveSkillSpec, key: string, effectRank: number, fallback: number): number {
  const found = spec.effects?.find((e) => e.key === key);
  if (!found) return fallback;
  const raw = found.base + found.step * effectRank;
  return found.max !== undefined ? Math.min(found.max, raw) : raw;
}

/** 合併技能預設 hit 與天賦 `mod.hit` 命中旗標 */
function mergeSkillHitFlags(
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

/** `zw`：無特例 `countCards` 時封頂為 0 的單位（`soul_linker` `@2497936`）。 */
const ZERO_COUNT_UNITS: ReadonlySet<SkillCountUnit> = new Set(['celda', 'orbe']);

/** `VU`：套用 `Math.min(CARD_PULSE_CAP, pulseRoom())` 的脈衝／齊射單位（`soul_linker` `@2497980`）。 */
const PULSE_CAP_UNITS: ReadonlySet<SkillCountUnit> = new Set(['pulso', 'andanada']);

/** 明確覆寫 `countCardCap()` 的技能（`soul_linker` `countCards`）。 */
const EXPLICIT_COUNT_CARD_CAPS: Readonly<Record<string, number>> = {
  shield_bash: 2,
  fire_wall: 4,
  frost_diver: 2,
  sight: 4,
  arcane_shot: 3,
  ruwach: 4,
  throw_stone: 3,
};

/** 明確覆寫 `targetCardCap()` 的技能（`soul_linker` `targetCards`）。 */
const EXPLICIT_TARGET_CARD_CAPS: Readonly<Record<string, number>> = {
  shield_bash: 3,
  throw_stone: 1,
};

/** 明確覆寫 `pulseRoom()` 的最大脈衝上限（`soul_linker` `maxTicks`：`sword_dance` `ticks: 3, maxTicks: 4`）。 */
const EXPLICIT_MAX_PULSES: Readonly<Record<string, { readonly baseTicks: number; readonly maxTicks: number }>> = {
  sword_dance: { baseTicks: 3, maxTicks: 4 },
};

/**
 * 計算技能剩餘可取得之 `count` 升級卡數（對齊 `soul_linker-JI7_ZzFw.js` `countLeft()` `@2502110`）。
 * 回傳值單位為「張數」（乘上 `spec.countStep` 即為可增加之 count 量）；無上限時回傳 `Infinity`。
 */
export function getSkillCountCardsRemaining(slot: Pick<RuntimeSkillSlot, 'id' | 'mods'>): number {
  if (ZERO_COUNT_SKILLS.has(slot.id)) return 0;
  const spec = ACTIVE_SKILL_SPECS[slot.id];
  const step = Math.max(1, spec?.countStep ?? 1);
  const usedCards = slot.mods.count / step;

  // 明確 countCardCap 覆寫（含近戰普攻 On(this) -> CARD_MELEE_BASIC_TARGET_CAP = 3）
  const explicitCap =
    EXPLICIT_COUNT_CARD_CAPS[slot.id] ??
    (isMeleeBasicSkill(slot.id) ? CARD_MELEE_BASIC_TARGET_CAP : null);
  if (explicitCap !== null) {
    return Math.max(0, explicitCap - usedCards);
  }

  const unit = getSkillCountUnit(slot.id);
  if (ZERO_COUNT_UNITS.has(unit)) return 0;
  if (unit === SkillCountUnit.Target) {
    return Math.max(0, CARD_TARGET_CAP - usedCards);
  }
  if (PULSE_CAP_UNITS.has(unit)) {
    return Math.max(0, Math.min(CARD_PULSE_CAP, skillPulseRoom(slot.id)) - usedCards);
  }
  if (PROJECTILE_CAP_SKILLS.has(slot.id)) {
    return Math.max(0, CARD_PROJECTILE_CAP - usedCards);
  }
  return Number.POSITIVE_INFINITY;
}

function skillPulseRoom(skillId: string): number {
  const room = skillLevelValue(skillId, 'pulseRoom', 1);
  if (room !== undefined) return room;
  const pulseSpec = EXPLICIT_MAX_PULSES[skillId];
  if (!pulseSpec) return Number.POSITIVE_INFINITY;
  const ticks = skillLevelValue(skillId, 'ticks', 1) ?? pulseSpec.baseTicks;
  return Math.max(0, pulseSpec.maxTicks - ticks);
}

/** 計算技能單一升級維度之剩餘可升量（對齊 `countLeft()` 與 `targetCardCap()`）。 */
export function getSkillAspectRemaining(
  slot: Pick<RuntimeSkillSlot, 'id' | 'mods'>,
  spec: ActiveSkillSpec,
  aspect: keyof BattleSkillModDelta,
): number {
  if (aspect === 'count') {
    const cardsLeft = getSkillCountCardsRemaining(slot);
    if (!Number.isFinite(cardsLeft)) return Number.POSITIVE_INFINITY;
    return Math.max(0, cardsLeft * Math.max(1, spec.countStep || 1));
  }
  if (aspect === 'targets' && EXPLICIT_TARGET_CARD_CAPS[slot.id] !== undefined) {
    return Math.max(0, EXPLICIT_TARGET_CARD_CAPS[slot.id]! - slot.mods.targets);
  }
  const rule = UPGRADE_ASPECT_SPECS[aspect];
  return Math.max(0, rule.max - slot.mods[aspect]);
}

/** 為已習得主動技能隨機骰出一筆合法升級（對齊 soul_linker `DU` 與 `countLeft()`） */
export function rollSkillUpgrade(
  slot: RuntimeSkillSlot,
  rarity: number,
  rng: () => number,
): BattleSkillUpgradeEntry | null {
  const spec = ACTIVE_SKILL_SPECS[slot.id];
  if (!spec) return null;

  const candidateAspects: Array<keyof BattleSkillModDelta> = (
    spec.aspects.length > 0 ? spec.aspects : ['dmg', 'cd']
  ).filter((a): a is keyof BattleSkillModDelta => a in UPGRADE_ASPECT_SPECS);

  const scaleFor = (aspect: keyof BattleSkillModDelta) => (
    UPGRADE_ASPECT_SPECS[aspect].int || aspect === 'effect' ? 1 : 100
  );
  const available = candidateAspects.filter(
    (aspect) => getSkillAspectRemaining(slot, spec, aspect) * scaleFor(aspect) >= 1 - 1e-9,
  );

  if (available.length === 0) return null;
  const chosen = available[Math.floor(rng() * available.length)] ?? 'dmg';
  const rule = UPGRADE_ASPECT_SPECS[chosen];
  const clampedRarity = Math.max(0, Math.min(RARITY_UPGRADE_MULTS.length - 1, rarity));
  const rarityMult = RARITY_UPGRADE_MULTS[clampedRarity] ?? 1;

  const rawAmount = rule.int
    ? integerAspectGain(clampedRarity) * (chosen === 'count' ? Math.max(1, spec.countStep || 1) : 1)
    : chosen === 'pierce'
      ? rule.base * (clampedRarity + 1)
      : chosen === 'dmg'
        ? (DMG_UPGRADE_BY_RARITY[clampedRarity] ?? rule.base * rarityMult)
        : rule.base * rarityMult;

  const remaining = getSkillAspectRemaining(slot, spec, chosen);
  const scale = scaleFor(chosen);
  const points = Math.round(rawAmount * scale + 1e-9);
  const room = Math.floor(remaining * scale + 1e-9);
  const amount = Math.min(points, room) / scale;
  if (amount <= 0) return null;

  return {
    aspect: chosen,
    rarity: clampedRarity,
    amount,
  };
}

/** 套用一筆升級到技能槽位 */
export function applySkillUpgrade(slot: RuntimeSkillSlot, entry: BattleSkillUpgradeEntry): void {
  slot.mods = addSkillMod(slot.mods, { [entry.aspect]: entry.amount });
  slot.history.push(entry);
  slot.level += 1;
}

/**
 * 執行所有客製化 `onFire` / 專屬技能行為（涵蓋全部 52 個 custom `ba`/`x9` 技能與所有技能內 `ie()` 查詢）。
 * 若非特化技能則回傳 `null`，交由下方 8 種原型標準管線處理。
 */
function executeDedicatedSkill(
  spec: ActiveSkillSpec,
  eff: ReturnType<typeof computeEffectiveSkillMod>,
  rawDamage: number,
  hitFlags: SkillHitFlags,
  host: SkillExecutionHost,
  rank: number,
  groundCast?: SkillGroundCast,
): boolean | null {
  const ie = (key: string): number => queryTalentExt(host.derived, key);
  const durMs = (baseSec: number): number => Math.round(baseSec * 1000 * eff.durationFactor);
  const groundDurFactor = 1 + ie('groundDur');
  const deityRank = host.deityRank?.(spec.id) ?? 0;
  const areaX = groundCast?.area.x ?? host.playerX;
  const areaY = groundCast?.area.y ?? host.playerY;

  switch (spec.id) {
    // ── 一轉與二轉增益／治療／護盾技能 ─────────────────────────────────────
    case 'endure': {
      if (host.findEnemiesInRadius(host.playerX, host.playerY, 240).length === 0) return false;
      const val = Math.min(0.5, getEffectVal(spec, 'reduction', eff.effectRank, 0.24));
      const secs = 8 + ie('endureSecs');
      host.applyBuff('reduction', val, durMs(secs));
      if (deityRank > 0) {
        // @2972995：Bastion 容量取最大生命的 20%，每階追加 5 個百分點。
        host.raiseBastion?.(host.playerMaxHp * (0.2 + 0.05 * (deityRank - 1)), durMs(secs));
      }
      const healPct = ie('endureHeal');
      if (healPct > 0) host.healPlayer(host.playerMaxHp * healPct);
      host.emitFx(host.playerX, host.playerY, 70, 'fx_endure', 600);
      host.emitSfx('ef_endure', skillCastVolume('ef_endure'));
      return true;
    }

    case 'hp_recovery': {
      if (host.playerHp >= host.playerMaxHp * (deityRank > 0 ? 0.8 : 0.85)) return false;
      const pctPerSec = getEffectVal(spec, 'heal', eff.effectRank, 0.01);
      const duration = durMs(deityRank > 0 ? 10 : 8);
      host.applyBuff('regen', host.playerMaxHp * pctPerSec, duration);
      if (deityRank > 0) host.plantYggdrasil?.(duration);
      host.emitFx(host.playerX, host.playerY, 60, 'fx_heal', 700);
      host.emitSfx('heal', skillCastVolume('heal', 0.4));
      return true;
    }

    case 'heal': {
      const healBase = getEffectVal(spec, 'heal', eff.effectRank, 13) * (1 + host.stats.int * 0.04) * 0.5;
      const healAmount = healBase * (eff.forge?.baseDamageFactor ?? eff.dmgFactor);
      const damageAmount = healBase * eff.dmgFactor;
      const r = scaledSkillArea(spec.radius ?? 140, host, eff.areaFactor);
      const near = host.findEnemiesInRadius(host.playerX, host.playerY, r);
      const hasFountain = ie('fountain') > 0;
      if (host.playerHp >= host.playerMaxHp && near.length === 0 && !hasFountain) return false;
      if (host.playerHp < host.playerMaxHp) {
        host.healPlayer(Math.max(10, Math.round(healAmount)));
      }
      const graceBonus = ie('graceDmg');
      if (graceBonus > 0) {
        host.applyBuff('grace', graceBonus, 8000);
      }
      for (const target of near) {
        host.dealDirectDamage({
          targetId: target.id,
          rawDamage: Math.max(8, damageAmount),
          skillId: spec.id,
          isBasic: false,
          element: 'holy',
          hitFlags: mergeSkillHitFlags(hitFlags, { undeadMult: 2 }),
          fromX: host.playerX,
          fromY: host.playerY,
        });
      }
      if (hasFountain) {
        const pools = 1 + Math.max(0, eff.countBonus);
        for (let i = 0; i < pools; i++) {
          const angle = (i / pools) * Math.PI * 2;
          host.spawnZone({
            skillId: 'heal',
            kind: 'ground',
            x: host.playerX + Math.cos(angle) * 65,
            y: host.playerY + Math.sin(angle) * 65,
            radius: 75 * host.stats.areaMult * eff.areaFactor,
            ttlMs: Math.round(5000 * eff.durationFactor * groundDurFactor),
            tickMs: 1000,
            rawDamagePerTick: Math.max(6, damageAmount * 0.5),
            healPerTick: Math.max(6, Math.round(healAmount * 0.35)),
            element: 'holy',
            fx: 'fx_heal',
          });
        }
      }
      if (deityRank > 0) {
        scheduleColuceo(host, {
          x: host.playerX, y: host.playerY, radius: r, skillId: spec.id,
          rawDamage: Math.max(8, damageAmount), element: 'holy', hitFlags: { knock: 30 },
        }, healAmount, deityRank);
      }
      host.emitFx(host.playerX, host.playerY, r, 'fx_heal', 500);
      host.emitFx(host.playerX, host.playerY, r, 'fx_heal_column', 1500);
      host.emitSfx('heal', skillCastVolume('heal'));
      return true;
    }

    case 'blessing': {
      const dmg = getEffectVal(spec, 'dmg', eff.effectRank, 0.12);
      const dur = durMs(12);
      host.applyBuff('blessing', dmg, dur);
      const blessHaste = ie('blessHaste');
      if (blessHaste > 0) host.applyBuff('haste', blessHaste, dur);
      if (deityRank > 0) {
        // Clementia：sM(rank)=1.5+.25*(rank-1)，受 MATK 加成。
        host.applyBuff('regen', (1.5 + 0.25 * (deityRank - 1)) * (1 + host.stats.matk / 150), dur);
      }
      host.emitFx(host.playerX, host.playerY, 70, 'fx_blessing', 600);
      host.emitSfx('ef_blessing', skillCastVolume('ef_blessing'));
      return true;
    }

    case 'concentration': {
      if (!host.findNearestEnemy(500)) return false;
      const val = getEffectVal(spec, 'agiDex', eff.effectRank, 0.12);
      const duration = durMs(10);
      host.applyBuff('agiDex', val, duration);
      if (deityRank > 0) {
        host.applyBuff('trueSight', 0.5 + 0.05 * (deityRank - 1), duration);
        host.applyBuff('trueSightPierce', 0.1, duration);
        host.applyBuff('crit', 0.05, duration);
      }
      host.emitFx(host.playerX, host.playerY, 70, 'str_concentration', 600);
      host.emitSfx('ac_concentration', skillCastVolume('ac_concentration'));
      return true;
    }

    case 'hiding': {
      if (host.findEnemiesInRadius(host.playerX, host.playerY, 160).length === 0) return false;
      const dmg = getEffectVal(spec, 'dmg', eff.effectRank, 0.15);
      host.applyBuff('flee', 0.35, durMs(3));
      host.applyBuff('ambush', dmg, durMs(5));
      if (deityRank > 0) {
        // @3003409：煙霧彈的作用半徑 160，致盲兩秒。
        applyDeityStatusInRadius(host, host.playerX, host.playerY, 160, spec.id, { blind: 2, knock: 160 });
        host.emitFx(host.playerX, host.playerY, 128, 'fx_smoke_bomb', 1200);
      }
      host.emitFx(host.playerX, host.playerY, 0, 'fx_cloaking', durMs(3));
      host.emitSfx('ef_hiding', skillCastVolume('ef_hiding'));
      return true;
    }

    case 'shadowstep': {
      const near = host.findNearestEnemy(260);
      if (!near) return false;
      const stun = getEffectVal(spec, 'stun', eff.effectRank, 1.5);
      const flee = getEffectVal(spec, 'flee', eff.effectRank, 0.15);
      host.applyBuff('flee', flee, durMs(5));
      const ls = ie('stepLifesteal');
      if (ls > 0) host.applyBuff('lifesteal', ls, 1000);
      host.dealDirectDamage({
        targetId: near.id,
        rawDamage: 12 * eff.dmgFactor,
        skillId: spec.id,
        isBasic: false,
        element: spec.element,
        hitFlags: mergeSkillHitFlags(hitFlags, { stun }),
        fromX: host.playerX,
        fromY: host.playerY,
      });
      if (deityRank > 0) {
        // @3005916：出現時的波及半徑為 120。
        const point = host.stepBehind?.(near) ?? near;
        applyDeityStatusInRadius(host, point.x, point.y, 120, spec.id, { stun: 1, knock: 90 });
        host.emitFx(point.x, point.y, 120, 'fx_shadow_dance', 450);
      }
      host.emitFx(near.x, near.y, 55, 'fx_shadowstep', 450);
      host.emitSfx('ef_hiding', skillCastVolume('ef_hiding'));
      return true;
    }

    case 'crazy_uproar': {
      if (!host.findNearestEnemy(450)) return false;
      if (deityRank > 0) {
        // @3012218：三次基礎充能與一次神祇充能，命中增傷隨階級成長。
        host.applyBuff('marketCry', 0.15 + 0.03 * (deityRank - 1), Number.MAX_SAFE_INTEGER, 4 + eff.countBonus);
      } else {
        host.applyBuff('damage', 0.18 + eff.effectRank * 0.03, durMs(12));
      }
      host.emitFx(host.playerX, host.playerY, 75, 'str_loud', 600);
      host.emitSfx('mc_loud', skillCastVolume('mc_loud'));
      return true;
    }

    case 'enlarge_weight': {
      host.emitSfx('ef_magnumbreak', skillCastVolume('ef_magnumbreak'), 2);
      host.emitSfx('ef_beginspell', skillCastVolume('ef_beginspell', 0.4));
      host.emitFx(host.playerX, host.playerY, 190, 'fx_armored_cart', 650);
      if (deityRank > 0) {
        // @3013490：架勢持續 4 秒，基礎治療 20%，神祇額外治療 bk(rank)。
        const duration = durMs(4);
        host.applyBuff('brace', 0.8, duration);
        host.applyBuff('slow', 0.25, duration);
        host.applyBuff('armoredCart', 1, duration);
        host.healPlayer(host.playerMaxHp * (0.35 + 0.02 * (deityRank - 1)));
        applyDeityStatusInRadius(host, host.playerX, host.playerY, 190, spec.id, { knock: 420 });
        return true;
      }
      host.applyBuff('brace', 0.4, durMs(8));
      for (const e of host.findEnemiesInRadius(host.playerX, host.playerY, 160)) {
        host.dealDirectDamage({
          targetId: e.id,
          rawDamage: 8 * eff.dmgFactor,
          skillId: spec.id,
          isBasic: false,
          element: 'neutral',
          hitFlags: mergeSkillHitFlags(hitFlags, { knock: 260 }),
          fromX: host.playerX,
          fromY: host.playerY,
        });
      }
      return true;
    }

    case 'cart_rush': {
      const range = 260 * host.stats.reachMult * eff.reachFactor;
      if (!host.findNearestEnemy(range)) return false;
      if (deityRank > 0 && host.startDeityDash) {
        return startStampede(host, eff.reachFactor, eff.dmgFactor, hitFlags, () => {
          const rushCart = ie('rushCart');
          if (rushCart > 0 && host.freeDeityCast && host.rng() < rushCart) host.freeDeityCast('cart_revolution');
        });
      }
      const targets = host.findEnemiesInRadius(host.playerX + host.facingX * 90, host.playerY + host.facingY * 90, 110 * host.stats.areaMult * eff.areaFactor);
      host.emitSfx('ef_magnumbreak', skillCastVolume('ef_magnumbreak', 0.35), 2);
      host.applyBuff('immune', 1, 500);
      for (const t of targets) {
        host.dealDirectDamage({
          targetId: t.id,
          rawDamage: 24 * eff.dmgFactor,
          skillId: spec.id,
          isBasic: false,
          element: 'neutral',
          hitFlags: mergeSkillHitFlags(hitFlags, { stun: 1.5, knock: 160 }),
          fromX: host.playerX,
          fromY: host.playerY,
        });
      }
      if (targets.length > 0) host.scheduleAction(0, () => host.emitSfx('ef_hit2', skillCastVolume('ef_hit2', 0.4), 3));
      const rushCart = ie('rushCart');
      if (rushCart > 0 && host.rng() < rushCart) {
        for (const t of host.findEnemiesInRadius(host.playerX, host.playerY, 140 * host.stats.areaMult)) {
          host.dealDirectDamage({
            targetId: t.id,
            rawDamage: 22 * eff.dmgFactor,
            skillId: 'cart_revolution',
            isBasic: false,
            element: 'neutral',
            hitFlags: { knock: 180 },
            fromX: host.playerX,
            fromY: host.playerY,
          });
        }
      }
      const cartEnd = { x: host.playerX + host.facingX * 280, y: host.playerY + host.facingY * 280 };
      host.emitFx(host.playerX, host.playerY, 110, 'fx_cart_rush', 500);
      host.emitFx(host.playerX, host.playerY, 75, 'fx_cart_rush_travel', 260, cartEnd);
      host.scheduleAction(260, () => host.emitFx(cartEnd.x, cartEnd.y, 80, 'fx_cart_rush_end', 400));
      return true;
    }

    case 'vending': {
      if (!host.startVending) return false;
      const blastRadius = 241.5 * (1 + 0.08 * (rank - 1)) * host.stats.areaMult * eff.areaFactor;
      const deity = deityRank > 0;
      const lureRadius = blastRadius * (deity ? 1.5 : 1);
      if (host.findEnemiesInRadius(host.playerX, host.playerY, lureRadius).length === 0) return false;
      const duration = durMs(getEffectVal(spec, 'secs', eff.effectRank, 3.5));
      host.startVending({
        x: host.playerX, y: host.playerY, deity, blastRadius, lureRadius, durationMs: duration,
        targetCount: Math.round(getEffectVal(spec, 'lure', eff.effectRank, 40)),
        damage: 115 * (1 + 0.2 * (rank - 1)) * eff.dmgFactor * (1 + 0.04 * duration / 1000),
        hitFlags, marked: ie('greatMerchant') > 0,
        doubleChance: ie('vendDouble') > 0 ? host.stats.doubleChance : 0,
      });
      host.emitSfx('ef_coin2', skillCastVolume('ef_coin2'), 2);
      return true;
    }

    case 'retreat': {
      if (!host.startDeityDash) return null;
      const target = host.findNearestEnemy(260);
      if (!target) return false;
      const angle = Math.atan2(target.y - host.playerY, target.x - host.playerX);
      const started = host.startDeityDash({
        dirX: -Math.cos(angle), dirY: -Math.sin(angle), distance: 156, durationMs: 200,
        onLand: (point) => {
          // @2982978：落地獲得五次保證雙重施法與四秒移速。
          if (deityRank > 0) {
            host.applyBuff('windWalk', 1, Number.MAX_SAFE_INTEGER, 5);
            host.applyBuff('speed', 0.3 + 0.03 * (deityRank - 1), 4000);
            host.emitFx(point.x, point.y, 42, 'fx_wind_walk', 4000);
          }
          const aim = host.findEnemyById ? host.findEnemyById(target.id) : target;
          const direction = Math.atan2((aim?.y ?? host.playerY) - point.y, (aim?.x ?? host.playerX) - point.x);
          fireDeityLine(host, { ...point, skillId: spec.id, rawDamage, element: spec.element, hitFlags },
            { x: Math.cos(direction), y: Math.sin(direction) }, 540, 'Retreat');
        },
      });
      if (!started) return false;
      host.applyBuff('immune', 1, 1500);
      host.emitSfx('ef_hiding', skillCastVolume('ef_hiding', 0.45));
      return true;
    }

    case 'sprint': {
      if (!host.findNearestEnemy(450)) return false;
      const spd = getEffectVal(spec, 'speed', eff.effectRank, 0.35);
      host.applyBuff('speed', spd, durMs(5));
      host.emitFx(host.playerX, host.playerY, 55, 'str_dust', 500);
      host.emitSfx('ef_incagility', skillCastVolume('ef_incagility', 0.45));
      return true;
    }

    case 'charge_attack': {
      const reach = 360 * host.stats.reachMult * eff.reachFactor;
      const target = findStrongestTarget(host, reach);
      if (!target) return false;
      const dist = Math.hypot(target.x - host.playerX, target.y - host.playerY);
      const distBonus = 1 + Math.min(1, dist / Math.max(1, reach));
      const stun = getEffectVal(spec, 'stun', eff.effectRank, 0.8);
      host.scheduleAction(200, () => {
        const current = host.findEnemyById ? host.findEnemyById(target.id) : target;
        if (!current || current.dead) return;
        host.dealDirectDamage({
          targetId: target.id,
          rawDamage: 26 * eff.dmgFactor * distBonus,
          skillId: spec.id,
          isBasic: false,
          element: 'neutral',
          hitFlags: mergeSkillHitFlags(hitFlags, { stun, knock: 140, sound: 'ef_hit2' }),
          fromX: host.playerX,
          fromY: host.playerY,
        });
      });
      const pathPct = ie('chargePath');
      if (pathPct > 0) {
        const midX = (host.playerX + target.x) / 2;
        const midY = (host.playerY + target.y) / 2;
        for (const other of host.findEnemiesInRadius(midX, midY, Math.max(70, dist / 2))) {
          if (other.id === target.id) continue;
          host.dealDirectDamage({
            targetId: other.id,
            rawDamage: 26 * eff.dmgFactor * pathPct,
            skillId: spec.id,
            isBasic: false,
            element: 'neutral',
            hitFlags: { knock: 90 },
            fromX: host.playerX,
            fromY: host.playerY,
          });
        }
      }
      host.emitFx(target.x, target.y, 70, 'fx_charge_attack', 400);
      host.emitSfx('ef_bash', skillCastVolume('ef_bash'));
      return true;
    }

    case 'bowling_bash': {
      const reach = 140 * host.stats.reachMult * eff.reachFactor;
      const target = host.findNearestEnemy(reach);
      if (!target) return false;
      const dmg = 28 * eff.dmgFactor;
      const splashR = 110 * host.stats.areaMult * eff.areaFactor;
      const numberSeries = createDamageNumberSeries(host, 100);
      /** 只在主目標仍可命中時播放揮擊和命中聲。 */
      const strike = (): void => {
        const current = host.findEnemyById ? host.findEnemyById(target.id) : target;
        if (!current || current.dead) return;
        host.emitSfx('ef_bash', skillCastVolume('ef_bash'));
        host.dealDirectDamage({
          targetId: target.id,
          rawDamage: dmg,
          numberSeries,
          skillId: spec.id,
          isBasic: false,
          element: 'neutral',
          hitFlags: mergeSkillHitFlags(hitFlags, { knock: 200, sound: 'ef_hit2' }),
          fromX: host.playerX,
          fromY: host.playerY,
        });
        for (const other of host.findEnemiesInRadius(target.x, target.y, splashR)) {
          if (other.id === target.id) continue;
          host.dealDirectDamage({
            targetId: other.id,
            rawDamage: dmg * 0.65,
            numberSeries,
            skillId: spec.id,
            isBasic: false,
            element: 'neutral',
            hitFlags: mergeSkillHitFlags(hitFlags, { knock: 200 }),
            fromX: target.x,
            fromY: target.y,
          });
        }
      };
      host.scheduleAction(0, strike);
      host.scheduleAction(100, strike);
      host.emitFx(target.x, target.y, splashR, 'fx_bowling_bash', 400);
      return true;
    }

    case 'spear_quicken': {
      if (!host.findNearestEnemy(450)) return false;
      const dur = durMs(10);
      const haste = getEffectVal(spec, 'haste', eff.effectRank, 25);
      host.applyBuff('haste', haste, dur);
      host.applyBuff('crit', 0.04 + ie('quickenCrit'), dur);
      host.applyBuff('quicken', 1, dur);
      host.emitFx(host.playerX, host.playerY, 64, 'fx_spear_quicken', 600);
      host.emitSfx('ac_concentration', skillCastVolume('ac_concentration'));
      return true;
    }

    case 'shield_charge': {
      const target = host.findNearestEnemy(360);
      if (!target) return false;
      const radius = 85 * host.stats.areaMult * eff.areaFactor;
      const stunChance = getEffectVal(spec, 'stun', eff.effectRank, 0.3);
      for (const e of host.findEnemiesInRadius(target.x, target.y, radius)) {
        host.dealDirectDamage({
          targetId: e.id,
          rawDamage: 24 * eff.dmgFactor,
          skillId: spec.id,
          isBasic: false,
          element: 'neutral',
          hitFlags: mergeSkillHitFlags(hitFlags, { stun: 1.2, stunChance, knock: 240 }),
          fromX: host.playerX,
          fromY: host.playerY,
        });
      }
      host.emitFx(target.x, target.y, radius, 'fx_shield_charge', 400);
      host.emitSfx('ef_shieldpress', skillCastVolume('ef_shieldpress'));
      return true;
    }

    case 'auto_guard': {
      if (host.findEnemiesInRadius(host.playerX, host.playerY, 260).length === 0) return false;
      const block = getEffectVal(spec, 'block', eff.effectRank, 0.25) + ie('guardCap');
      host.applyBuff('autoguard', Math.min(0.85, block), durMs(12));
      host.emitFx(host.playerX, host.playerY, 64, 'fx_auto_guard', 900);
      host.emitSfx('ef_endure', skillCastVolume('ef_endure'));
      return true;
    }

    case 'grand_cross': {
      const radius = scaledSkillArea(spec.radius ?? 160, host, eff.areaFactor);
      const enemies = host.findEnemiesInRadius(areaX, areaY, radius);
      if (enemies.length === 0) return false;
      const hpCostPct = Math.max(0, 0.15 - ie('gcCost'));
      if (hpCostPct > 0 && host.consumeSelfHp) {
        host.consumeSelfHp(Math.round(host.playerHp * hpCostPct));
      }
      const gcHeal = ie('gcHeal');
      if (gcHeal > 0) host.healPlayer(host.playerMaxHp * gcHeal);
      for (const e of enemies) {
        host.dealDirectDamage({
          targetId: e.id,
          rawDamage,
          skillId: spec.id,
          isBasic: false,
          element: 'holy',
          hitFlags: mergeSkillHitFlags(hitFlags, { knock: 90 }),
          fromX: areaX,
          fromY: areaY,
        });
      }
      host.emitFx(areaX, areaY, radius, 'str_cross', 500);
      host.emitSfx('ef_signum', skillCastVolume('ef_signum'));
      return true;
    }

    case 'volcano': {
      if (!groundCast && !host.findNearestEnemy(300)) return false;
      const radius = scaledSkillArea(140, host, eff.areaFactor);
      const dur = durMs(8);
      host.applyBuff('damage', 0.15 + ie('volcanoBuff'), dur);
      host.spawnZone({
        skillId: spec.id,
        kind: 'ground',
        x: areaX,
        y: areaY,
        radius,
        ttlMs: dur,
        tickMs: 500,
        firstTickMs: 500,
        rawDamagePerTick: 9 * eff.dmgFactor,
        element: 'fire',
        fx: 'fx_volcano',
        hitFlags,
      });
      host.emitSfx('ef_firewall', skillCastVolume('ef_firewall'));
      return true;
    }

    case 'deluge': {
      if (!groundCast && !host.findNearestEnemy(300)) return false;
      const radius = scaledSkillArea(140, host, eff.areaFactor);
      const dur = durMs(8);
      const healTick = Math.max(4, Math.round(host.playerMaxHp * (0.01 + ie('delugeHeal') / 2)));
      host.spawnZone({
        skillId: spec.id,
        kind: 'ground',
        x: areaX,
        y: areaY,
        radius,
        ttlMs: dur,
        tickMs: 500,
        rawDamagePerTick: 8 * eff.dmgFactor,
        healPerTick: healTick,
        element: 'water',
        fx: 'fx_deluge',
        hitFlags: mergeSkillHitFlags(hitFlags, { slow: 0.35 }),
      });
      host.emitSfx('water_spray', skillCastVolume('water_spray'));
      return true;
    }

    case 'hindsight': {
      if (!host.findNearestEnemy(400)) return false;
      const secs = getEffectVal(spec, 'time', eff.effectRank, 10);
      host.applyBuff('hindsight', 1, durMs(secs));
      host.emitFx(host.playerX, host.playerY, 64, 'fx_hindsight', 600);
      host.emitSfx('ef_beginspell', skillCastVolume('ef_beginspell'));
      return true;
    }

    case 'abracadabra': {
      const enemies = host.findEnemiesInRadius(host.playerX, host.playerY, 420);
      if (enemies.length === 0) return false;
      const luck = Math.round(ie('abraLuck') * 4);
      const table = [0, 1, 2, 3, 4, 5, ...Array.from({ length: Math.max(0, luck) }, (_v, idx) => (idx % 2 ? 3 : 5))];
      const roll = table[Math.floor(host.rng() * table.length)] ?? 0;
      host.emitSfx('ef_beginspell', skillCastVolume('ef_beginspell'));
      if (roll === 3) {
        host.healPlayer(host.playerMaxHp * 0.2);
        host.emitFx(host.playerX, host.playerY, 90, 'fx_abracadabra_heal', 450);
      } else if (roll === 5) {
        host.applyBuff('damage', 0.3, 6000);
        host.emitFx(host.playerX, host.playerY, 90, 'fx_abracadabra_luck', 450);
      } else {
        const elem = roll === 0 ? 'fire' : roll === 1 ? 'water' : roll === 2 ? 'wind' : 'neutral';
        const extraHit: SkillHitFlags = roll === 1 ? { freeze: 1.8 } : roll === 4 ? { stun: 1.5 } : {};
        if (roll === 1) host.emitFx(host.playerX, host.playerY, 180, 'fx_abracadabra_ice', 1000);
        if (roll === 4) host.emitFx(enemies[0]!.x, enemies[0]!.y, 160, 'fx_abracadabra_gravity', 450);
        for (const e of enemies.slice(0, roll === 2 ? 6 : 8)) {
          if (roll === 0) host.emitFx(e.x, e.y, 65, 'fx_abracadabra_meteor', 450);
          if (roll === 2) host.emitFx(e.x, e.y, 40, 'fx_abracadabra_lightning', 450);
          host.dealDirectDamage({
            targetId: e.id,
            rawDamage: 30 * eff.dmgFactor,
            skillId: spec.id,
            isBasic: false,
            element: elem,
            hitFlags: mergeSkillHitFlags(hitFlags, extraHit),
            fromX: host.playerX,
            fromY: host.playerY,
          });
        }
      }
      return true;
    }

    case 'blitz_beat': {
      const deadly = ie('deadlyDive') > 0;
      const radius = 50 * host.stats.areaMult * eff.areaFactor * (deadly ? 2 : 1);
      const candidates = host.findEnemiesInRadius(host.playerX, host.playerY, 480)
        .filter((enemy) => !enemy.dead && Math.hypot(enemy.x - host.playerX, enemy.y - host.playerY) <= 480);
      if (candidates.length === 0) return false;
      const count = deadly ? 1 : 1 + Math.max(0, eff.countBonus);
      const lastFlight = blitzFlight(count - 1);
      const numberSeries = deadly ? undefined
        : createDamageNumberSeries(host, lastFlight.outMs + (lastFlight.dives - 1) * BLITZ_DIVE_INTERVAL_MS);
      const cluster = deadly ? findBlitzCluster(candidates, host, radius) : undefined;
      const strikeFlags: SkillHitFlags = {
        ...hitFlags, sound: 'ef_hit2', knock: deadly ? 140 : 30,
        ...(deadly && { stun: 0.6, stunChance: 1 }),
      };
      for (let i = 0; i < count; i++) {
        const target = cluster ?? candidates[Math.floor(host.rng() * candidates.length)]!;
        const flight = deadly ? BLITZ_DEADLY_FLIGHT : blitzFlight(i);
        host.launchFalcon?.(target, flight);
        for (let dive = 0; dive < flight.dives; dive++) {
          host.scheduleAction(flight.outMs + dive * BLITZ_DIVE_INTERVAL_MS, () => {
            const current = host.findEnemyById ? host.findEnemyById(target.id) : target;
            if (!current || current.dead) return;
            host.emitFx(current.x, current.y, radius, 'fx_blitz_beat', 400);
            host.emitSfx('hit_arrow', skillCastVolume('hit_arrow', deadly ? 0.6 : 0.35));
            for (const enemy of host.findEnemiesInRadius(current.x, current.y, radius)) {
              host.dealDirectDamage({
                targetId: enemy.id,
                rawDamage: 15 * eff.dmgFactor * (deadly ? 4.5 : 1) * (enemy.id === target.id ? 1 : 0.7),
                ...(numberSeries && { numberSeries }),
                skillId: spec.id,
                isBasic: false,
                element: 'neutral',
                hitFlags: strikeFlags,
                fromX: current.x,
                fromY: current.y,
              });
            }
          });
        }
      }
      return true;
    }

    case 'detecting': {
      const count = 3 + Math.max(0, eff.countBonus);
      const targets = host.findEnemiesInRadius(host.playerX, host.playerY, 420)
        .sort((a, b) => compareTargetPriority(a, b) || b.hp - a.hp).slice(0, count);
      if (targets.length === 0) return false;
      const markVal = getEffectVal(spec, 'mark', eff.effectRank, 0.2) + ie('detectMark');
      const markSecs = 6 * eff.durationFactor;
      host.launchFalcon?.(targets[0]!, DETECTING_FLIGHT);
      for (const t of targets) {
        host.emitFx(t.x, t.y, 36, 'fx_detecting', 500);
        host.applyDetectMark?.(t.id, markVal, markSecs);
      }
      const dDmg = ie('detectDamage');
      const dCrit = ie('detectCrit');
      const dSpd = ie('detectSpeed');
      if (dDmg > 0) host.applyBuff('damage', dDmg, durMs(6));
      if (dCrit > 0) host.applyBuff('crit', dCrit, durMs(6));
      if (dSpd > 0) host.applyBuff('speed', dSpd, durMs(6));
      host.emitSfx('ef_beginspell', skillCastVolume('ef_beginspell', 0.4));
      return true;
    }

    case 'claymore_trap': {
      const targets = host.findNearestEnemies(3, 360);
      if (targets.length === 0) return false;
      const big = ie('bigCharge') > 0;
      const radius = 85 * host.stats.areaMult * eff.areaFactor * (big ? 1.6 : 1);
      const traps = big ? 1 : 2 + Math.max(0, eff.countBonus);
      const rearmCount = !big && ie('trapRearm') > 0 ? 2 : 1;
      host.emitSfx('ef_trapon', skillCastVolume('ef_trapon'));
      for (let i = 0; i < traps; i++) {
        const t = targets[i % targets.length]!;
        host.spawnZone({
          skillId: spec.id,
          kind: 'ground',
          x: host.playerX + (t.x - host.playerX) * 0.55 + (host.rng() - 0.5) * 40,
          y: host.playerY + (t.y - host.playerY) * 0.55 + (host.rng() - 0.5) * 30,
          radius,
          ttlMs: durMs(12),
          tickMs: 200,
          firstTickMs: 200,
          trapTriggers: rearmCount,
          rawDamagePerTick: 32 * eff.dmgFactor * (big ? 2 : 1),
          element: 'fire',
          fx: 'fx_claymore_trap',
          hitFlags: mergeSkillHitFlags(hitFlags, { knock: 120 }),
        });
      }
      return true;
    }

    case 'sandman': {
      const target = host.findNearestEnemy(340);
      if (!target) return false;
      const radius = 120 * host.stats.areaMult * eff.areaFactor;
      const sleepSec = getEffectVal(spec, 'sleep', eff.effectRank, 2.5) + ie('sleepExtra');
      const weaken = ie('sandWeaken');
      const slow = ie('sandSlow');
      const sandFlags = mergeSkillHitFlags(hitFlags, {
        stun: sleepSec,
        ...(weaken > 0 ? { weak: weaken, weakTime: sleepSec + 4 } : {}),
        ...(slow > 0 ? { slow: Math.min(0.65, 0.35 + slow), slowTime: sleepSec + slow } : {}),
      });
      for (const e of host.findEnemiesInRadius(target.x, target.y, radius)) {
        host.dealDirectDamage({
          targetId: e.id,
          rawDamage: 1,
          skillId: spec.id,
          isBasic: false,
          element: 'earth',
          hitFlags: sandFlags,
          fromX: target.x,
          fromY: target.y,
        });
      }
      if (ie('sandField') > 0) {
        host.spawnZone({
          skillId: spec.id,
          kind: 'ground',
          x: target.x,
          y: target.y,
          radius,
          ttlMs: 5000,
          tickMs: 1000,
          rawDamagePerTick: 1,
          element: 'earth',
          fx: 'fx_sandman',
          hitFlags: { slow: 0.45, weak: Math.max(0.15, weaken), weakTime: 2 },
        });
      }
      host.emitFx(target.x, target.y, radius, 'fx_sandman', 450);
      host.emitSfx('sandman', skillCastVolume('sandman'));
      return true;
    }

    case 'lullaby': {
      const radius = 160 * host.stats.areaMult * eff.areaFactor;
      const targets = host.findEnemiesInRadius(host.playerX, host.playerY, radius);
      if (targets.length === 0) return false;
      const sleepSec = 3 + ie('lullabyTime');
      for (const e of targets) {
        host.dealDirectDamage({
          targetId: e.id,
          rawDamage: 1,
          skillId: spec.id,
          isBasic: false,
          element: 'neutral',
          hitFlags: mergeSkillHitFlags(hitFlags, { stun: e.isBoss ? sleepSec * 0.5 : sleepSec }),
          fromX: host.playerX,
          fromY: host.playerY,
        });
      }
      host.emitFx(host.playerX, host.playerY, radius, 'fx_lullaby', 500);
      host.emitSfx('sandman', skillCastVolume('sandman', 0.4));
      return true;
    }

    case 'lokis_veil': {
      if (host.findEnemiesInRadius(host.playerX, host.playerY, 260).length === 0) return false;
      const radius = 150 * host.stats.areaMult * eff.areaFactor;
      const veilDmg = ie('veilDmg');
      host.spawnZone({
        skillId: spec.id,
        kind: 'ground',
        x: host.playerX,
        y: host.playerY,
        radius,
        ttlMs: durMs(8),
        tickMs: 500,
        rawDamagePerTick: veilDmg > 0 ? veilDmg * eff.dmgFactor : 1,
        element: 'neutral',
        fx: 'fx_lokis_veil',
        hitFlags: mergeSkillHitFlags(hitFlags, { weak: 0.5, weakTime: 1.5 }),
      });
      host.emitSfx('ef_hiding', skillCastVolume('ef_hiding'));
      return true;
    }

    case 'drum_battlefield': {
      if (!host.findNearestEnemy(450)) return false;
      const dur = durMs(12);
      host.applyBuff('damage', 0.15 + ie('drumPower'), dur);
      host.applyBuff('armor', 1 + ie('drumArmor'), dur);
      host.applyBuff('drum', 1, dur);
      host.emitFx(host.playerX, host.playerY, 80, 'fx_drum', 500);
      host.emitSfx('ef_rageburst', skillCastVolume('ef_rageburst', 0.4));
      return true;
    }

    case 'siegfried': {
      if (host.findEnemiesInRadius(host.playerX, host.playerY, 320).length === 0) return false;
      const dur = durMs(12);
      host.applyBuff('reduction', 0.15 + ie('siegPower'), dur);
      host.applyBuff('siegfried', 1, dur);
      const healPct = ie('siegHeal');
      if (healPct > 0) host.healPlayer(host.playerMaxHp * healPct);
      host.emitFx(host.playerX, host.playerY, 80, 'fx_siegfried', 500);
      host.emitSfx('ef_angelus', skillCastVolume('ef_angelus', 0.4));
      return true;
    }

    case 'sanctuary': {
      if (host.findEnemiesInRadius(host.playerX, host.playerY, 300).length === 0 && host.playerHp >= host.playerMaxHp) {
        return false;
      }
      const radius = 130 * host.stats.areaMult * eff.areaFactor;
      const healPerTick = Math.max(6, Math.round(host.playerMaxHp * (0.025 + ie('sanctHeal')) * 0.5));
      host.spawnZone({
        skillId: spec.id,
        kind: 'ground',
        x: host.playerX,
        y: host.playerY,
        radius,
        ttlMs: Math.round(durMs(8) * groundDurFactor),
        tickMs: 500,
        rawDamagePerTick: 12 * eff.dmgFactor,
        healPerTick,
        element: 'holy',
        fx: 'fx_sanctuary',
        hitFlags: mergeSkillHitFlags(hitFlags, { undeadMult: 2 }),
      });
      host.emitSfx('heal', skillCastVolume('heal'));
      return true;
    }

    case 'safety_wall': {
      const charges = 3 + Math.round(ie('wallHits'));
      host.applyBuff('safetywall', 1, durMs(15), charges);
      host.grantShield(Math.max(20, Math.round(host.playerMaxHp * 0.2 * eff.durationFactor)));
      host.emitFx(host.playerX, host.playerY, 75, 'fx_safety_wall', 700);
      host.emitSfx('ef_angelus', skillCastVolume('ef_angelus'));
      return true;
    }

    case 'impositio': {
      if (!host.findNearestEnemy(450)) return false;
      const dur = durMs(14);
      host.applyBuff('damage', 0.16 + ie('impoPower'), dur);
      host.applyBuff('impositio', 1, dur);
      host.emitFx(host.playerX, host.playerY, 70, 'fx_impositio', 500);
      host.emitSfx('ef_blessing', skillCastVolume('ef_blessing'));
      return true;
    }

    case 'magnificat': {
      const dur = durMs(12);
      const haste = getEffectVal(spec, 'haste', eff.effectRank, 30) + ie('magniPower') * 100;
      host.applyBuff('haste', haste, dur);
      host.applyBuff('magnificat', 1, dur);
      const regenPct = ie('magniRegen');
      if (regenPct > 0) host.applyBuff('regen', host.playerMaxHp * regenPct, dur);
      host.emitFx(host.playerX, host.playerY, 64, 'fx_magnificat', 1500);
      host.emitSfx('ef_angelus', skillCastVolume('ef_angelus'));
      return true;
    }

    case 'fury': {
      if (!host.findNearestEnemy(450)) return false;
      const dur = durMs(12);
      host.applyBuff('crit', 0.2 + ie('furyCrit'), dur);
      host.applyBuff('damage', 0.15, dur);
      const fHaste = ie('furyHaste');
      if (fHaste > 0) host.applyBuff('haste', fHaste * 100, dur);
      host.emitFx(host.playerX, host.playerY, 64, 'fx_fury', 600);
      host.emitSfx('ef_rageburst', skillCastVolume('ef_rageburst'));
      return true;
    }

    case 'enchant_poison': {
      if (!host.findNearestEnemy(400)) return false;
      host.applyBuff('enchant_poison', 1, durMs(12));
      host.emitFx(host.playerX, host.playerY, 64, 'fx_enchant_poison', 800);
      host.emitSfx('ef_poisonattack', skillCastVolume('ef_poisonattack'));
      return true;
    }

    case 'venom_dust': {
      const target = host.findNearestEnemy(340);
      if (!target) return false;
      const radius = 100 * host.stats.areaMult * eff.areaFactor;
      host.spawnZone({
        skillId: spec.id,
        kind: 'ground',
        x: target.x,
        y: target.y,
        radius,
        ttlMs: durMs(6),
        tickMs: 500,
        rawDamagePerTick: 7.7 * eff.dmgFactor,
        element: 'poison',
        fx: 'fx_venom_dust',
        hitFlags: mergeSkillHitFlags(hitFlags, { poison: 0.35 }),
      });
      host.emitSfx('ef_venomsplasher', skillCastVolume('ef_venomsplasher'));
      return true;
    }

    case 'cloaking': {
      if (host.findEnemiesInRadius(host.playerX, host.playerY, 200).length === 0) return false;
      const dur = durMs(6);
      host.applyBuff('speed', 0.2, dur);
      host.applyBuff('damage', 0.2 + ie('cloakDmg'), dur);
      host.applyBuff('flee', 0.3, dur);
      const cloakCrit = ie('cloakCrit');
      if (cloakCrit > 0) {
        host.scheduleAction(dur, () => host.applyBuff('crit', cloakCrit, 2000));
      }
      host.emitFx(host.playerX, host.playerY, 64, 'fx_cloaking', dur);
      host.emitSfx('cloaking', skillCastVolume('cloaking'));
      return true;
    }

    case 'back_stab': {
      const target = host.findNearestEnemy(300);
      if (!target) return false;
      host.emitSfx('attack_dagger', skillCastVolume('attack_dagger', 0.6));
      host.dealDirectDamage({
        targetId: target.id,
        rawDamage: 42 * eff.dmgFactor,
        skillId: spec.id,
        isBasic: false,
        element: 'neutral',
        hitFlags: mergeSkillHitFlags(hitFlags, { critBonus: 0.35 }),
        fromX: target.x,
        fromY: target.y,
      });
      host.emitFx(target.x, target.y, 60, 'fx_back_stab', 350);
      return true;
    }

    case 'divest_weapon': {
      const targets = host.findNearestEnemies(2 + Math.max(0, eff.countBonus), 260);
      if (targets.length === 0) return false;
      const weakVal = 0.25 + ie('divestWeak');
      const weakSecs = 6 + ie('divestTime');
      for (const t of targets) {
        host.emitFx(t.x, t.y, 36, 'fx_divest_weapon', 750);
        host.dealDirectDamage({
          targetId: t.id,
          rawDamage: 1,
          skillId: spec.id,
          isBasic: false,
          element: 'neutral',
          hitFlags: mergeSkillHitFlags(hitFlags, { weak: weakVal, weakTime: weakSecs }),
          fromX: host.playerX,
          fromY: host.playerY,
        });
      }
      host.emitSfx('ef_steal', skillCastVolume('ef_steal'));
      return true;
    }

    case 'steal_coin': {
      const target = host.findNearestEnemy(95 * host.stats.reachMult * eff.reachFactor);
      if (!target) return false;
      host.dealDirectDamage({
        targetId: target.id,
        rawDamage,
        skillId: spec.id,
        isBasic: false,
        element: 'neutral',
        hitFlags,
        fromX: host.playerX,
        fromY: host.playerY,
      });
      const zenyGain = Math.max(1, Math.round(4 * (1 + ie('coinZeny')) * host.stats.zenyMult));
      host.grantZeny?.(zenyGain);
      host.emitSfx('ef_steal', skillCastVolume('ef_steal', 0.45));
      return true;
    }

    case 'greed': {
      const radius = (spec.radius ?? 150) * host.stats.areaMult * eff.areaFactor;
      const targets = host.findEnemiesInRadius(host.playerX, host.playerY, radius);
      host.applyBuff('pickup', 600, 600);
      for (const t of targets) {
        host.dealDirectDamage({
          targetId: t.id,
          rawDamage,
          skillId: spec.id,
          isBasic: false,
          element: 'neutral',
          hitFlags: mergeSkillHitFlags(hitFlags, { knock: 60 }),
          fromX: host.playerX,
          fromY: host.playerY,
        });
        host.grantZeny?.(Math.max(1, Math.round((1 + ie('greedZeny')) * host.stats.zenyMult)));
      }
      host.emitFx(host.playerX, host.playerY, radius, 'fx_greed', 450);
      host.emitSfx('ef_coin', skillCastVolume('ef_coin', 0.45));
      return true;
    }

    case 'graffiti': {
      const target = host.findNearestEnemy(340);
      if (!target) return false;
      const radius = 110 * host.stats.areaMult * eff.areaFactor;
      host.spawnZone({
        skillId: spec.id,
        kind: 'ground',
        x: target.x,
        y: target.y,
        radius,
        ttlMs: durMs(7),
        tickMs: 500,
        rawDamagePerTick: 6 * eff.dmgFactor,
        element: 'neutral',
        fx: 'fx_graffiti',
        hitFlags: mergeSkillHitFlags(hitFlags, { slow: 0.6, mark: 0.1, markTime: 1 }),
      });
      host.emitSfx('water_spray', skillCastVolume('water_spray', 0.4));
      return true;
    }

    case 'weapon_perfection': {
      if (!host.findNearestEnemy(450)) return false;
      const dur = durMs(14);
      host.applyBuff('damage', 0.12, dur);
      host.applyBuff('wp', 1, dur);
      const wpHaste = ie('wpHaste');
      if (wpHaste > 0) host.applyBuff('haste', wpHaste, dur);
      host.emitFx(host.playerX, host.playerY, 64, 'fx_weapon_perfection', 600);
      host.emitSfx('bs_refinesuccess', skillCastVolume('bs_refinesuccess'));
      return true;
    }

    case 'demonstration': {
      const target = host.findNearestEnemy(340);
      if (!target) return false;
      const radius = 95 * host.stats.areaMult * eff.areaFactor;
      host.emitSfx('nj_throw', skillCastVolume('nj_throw', 0.4));
      host.scheduleAction(450, () => {
        host.emitSfx('ef_firewall', skillCastVolume('ef_firewall'));
        host.spawnZone({
          skillId: spec.id,
          kind: 'ground',
          x: target.x,
          y: target.y,
          radius,
          ttlMs: durMs(6),
          tickMs: 500,
          firstTickMs: 500,
          rawDamagePerTick: 10 * eff.dmgFactor,
          element: 'fire',
          fx: 'fx_demonstration',
          hitFlags,
        });
      });
      return true;
    }

    case 'call_homunculus': {
      if (!host.findNearestEnemy(400)) return false;
      const count = 1 + Math.max(0, eff.countBonus);
      const tickMs = Math.max(200, Math.round(1000 / (1 + ie('homunHaste'))));
      for (let i = 0; i < count; i++) {
        host.spawnZone({
          skillId: spec.id,
          kind: 'orbit',
          x: host.playerX - 40 - i * 30,
          y: host.playerY + 18,
          radius: 230,
          ttlMs: durMs(18),
          tickMs,
          firstTickMs: 400,
          nearestTargetDelayMs: 120,
          rawDamagePerTick: 18 * eff.dmgFactor,
          element: 'neutral',
          fx: 'fx_homunculus',
          hitFlags,
          orbitAngle: (i / count) * Math.PI * 2,
          orbitRadius: 75,
          orbitSpeed: 2.4,
        });
      }
      host.emitSfx('ef_beginspell', skillCastVolume('ef_beginspell', 0.4));
      return true;
    }

    case 'summon_flora': {
      if (!host.findNearestEnemy(350)) return false;
      const count = 1 + Math.max(0, eff.countBonus);
      const radius = 170 * host.stats.areaMult * eff.areaFactor;
      for (let i = 0; i < count; i++) {
        const angle = host.rng() * Math.PI * 2;
        host.spawnZone({
          skillId: spec.id,
          kind: 'ground',
          x: host.playerX + Math.cos(angle) * 60,
          y: host.playerY + Math.sin(angle) * 45,
          radius,
          ttlMs: durMs(14),
          tickMs: 900,
          firstTickMs: 400,
          nearestTargetDelayMs: 200,
          rawDamagePerTick: 16 * eff.dmgFactor,
          element: 'neutral',
          fx: 'fx_summon_flora',
          hitFlags,
        });
      }
      host.emitSfx('ef_beginspell', skillCastVolume('ef_beginspell', 0.4));
      return true;
    }

    case 'potion_pitcher': {
      if (host.playerHp > host.playerMaxHp * 0.8) return false;
      const healPct = 0.25 + ie('pitcherHeal');
      host.healPlayer(Math.round(host.playerMaxHp * healPct * host.stats.potionMult));
      const pRegen = ie('pitcherRegen');
      if (pRegen > 0) host.applyBuff('regen', host.playerMaxHp * pRegen, 5000);
      const pBurst = ie('pitcherBurst');
      if (pBurst > 0) {
        const r = 120 * host.stats.areaMult;
        for (const e of host.findEnemiesInRadius(host.playerX, host.playerY, r)) {
          host.dealDirectDamage({
            targetId: e.id,
            rawDamage: pBurst * eff.dmgFactor,
            skillId: spec.id,
            isBasic: false,
            element: 'neutral',
            hitFlags: { knock: 100 },
            fromX: host.playerX,
            fromY: host.playerY,
          });
        }
      }
      host.emitFx(host.playerX, host.playerY, 65, 'fx_heal', 500);
      host.emitSfx('heal', skillCastVolume('heal'));
      return true;
    }

    case 'chemical_protection': {
      if (host.findEnemiesInRadius(host.playerX, host.playerY, 300).length === 0) return false;
      const dur = durMs(15);
      host.applyBuff('reduction', 0.12 + ie('cpPower'), dur);
      host.applyBuff('armor', 1, dur);
      host.applyBuff('cp', 1, dur);
      host.emitFx(host.playerX, host.playerY, 64, 'fx_chemical_protection', 600);
      host.emitSfx('ef_angelus', skillCastVolume('ef_angelus', 0.4));
      return true;
    }

    case 'warmth_sun': {
      if (!host.findNearestEnemy(300)) return false;
      const radius = 95 * host.stats.areaMult * eff.areaFactor;
      host.spawnZone({
        skillId: spec.id,
        kind: 'orbit',
        x: host.playerX,
        y: host.playerY,
        radius,
        ttlMs: durMs(8),
        tickMs: 500,
        firstTickMs: 500,
        rawDamagePerTick: 14 * eff.dmgFactor,
        element: 'fire',
        fx: 'fx_warmth_sun',
        hitFlags: mergeSkillHitFlags(hitFlags, { knock: 90 }),
        orbitAngle: 0,
        orbitRadius: 0,
        orbitSpeed: 0,
      });
      host.emitSfx('ef_firewall', skillCastVolume('ef_firewall', 0.4));
      return true;
    }

    case 'new_moon_kick': {
      const target = findStrongestTarget(host, 320);
      if (!target) return false;
      host.emitSfx('hit_fist4', skillCastVolume('hit_fist4', 0.6));
      host.dealDirectDamage({
        targetId: target.id,
        rawDamage: 34 * eff.dmgFactor,
        skillId: spec.id,
        isBasic: false,
        element: 'neutral',
        hitFlags: mergeSkillHitFlags(hitFlags, { stun: 1, knock: 120 }),
        fromX: host.playerX,
        fromY: host.playerY,
      });
      host.emitFx(target.x, target.y, 65, 'fx_new_moon_kick', 350);
      return true;
    }

    case 'union': {
      if (!host.findNearestEnemy(400)) return false;
      const dur = durMs(15);
      if (host.consumeSelfHp) host.consumeSelfHp(Math.round(host.playerHp * 0.1));
      host.applyBuff('damage', 0.2 + ie('unionPower'), dur);
      host.applyBuff('haste', 20, dur);
      host.applyBuff('speed', 0.15, dur);
      host.emitFx(host.playerX, host.playerY, 64, 'fx_union', 700);
      host.emitSfx('ef_angelus', skillCastVolume('ef_angelus'));
      return true;
    }

    case 'kaizel': {
      if (!host.findNearestEnemy(400)) return false;
      host.applyBuff('kaizel', 1, durMs(30));
      host.emitFx(host.playerX, host.playerY, 64, 'fx_kaizel', 700);
      host.emitSfx('ef_angelus', skillCastVolume('ef_angelus', 0.4));
      return true;
    }

    case 'kaahi': {
      if (host.findEnemiesInRadius(host.playerX, host.playerY, 300).length === 0) return false;
      host.applyBuff('kaahi', 1, durMs(15));
      host.emitFx(host.playerX, host.playerY, 64, 'fx_kaahi', 600);
      host.emitSfx('heal', skillCastVolume('heal', 0.4));
      return true;
    }

    case 'kaupe': {
      if (host.findEnemiesInRadius(host.playerX, host.playerY, 220).length === 0) return false;
      const charges = 3 + Math.round(ie('kaupeCharges'));
      host.applyBuff('kaupe', 1, durMs(20), charges);
      host.emitFx(host.playerX, host.playerY, 64, 'fx_kaupe', 700);
      host.emitSfx('ef_hiding', skillCastVolume('ef_hiding', 0.4));
      return true;
    }

    case 'signum_crucis': {
      const radius = scaledSkillArea(spec.radius ?? 140, host, eff.areaFactor);
      const dur = Math.round(durMs(spec.duration ?? 6) * groundDurFactor);
      const fervorCharges = ie('fervorCharges');
      if (fervorCharges > 0) host.applyBuff('fervor', 1, 10000, Math.round(fervorCharges));
      host.spawnZone({
        skillId: spec.id,
        kind: 'ground',
        x: areaX,
        y: areaY,
        radius,
        ttlMs: dur,
        tickMs: 1000,
        rawDamagePerTick: rawDamage,
        element: 'holy',
        fx: 'fx_signum_crucis',
        hitFlags: deityRank > 0 ? {
          ...hitFlags,
          oratioMark: getEffectVal(spec, 'holy', eff.effectRank, 0.2) + 0.1,
          oratioBurst: 1.5 + 0.15 * (deityRank - 1),
        } : hitFlags,
      });
      if (deityRank === 0 && host.applySignum) {
        for (const e of host.findEnemiesInRadius(areaX, areaY, radius)) {
          host.applySignum(e.id, 0.25, dur / 1000, rawDamage * 1.5);
        }
      }
      host.emitSfx('ef_signum', skillCastVolume('ef_signum'));
      return true;
    }

    case 'aqua_benedicta': {
      const target = groundCast?.area ?? host.findNearestEnemy(360);
      if (!target) return false;
      const radius = scaledSkillArea(spec.radius ?? 110, host, eff.areaFactor);
      const dur = Math.round(durMs(spec.duration ?? 6) * groundDurFactor);
      const aquaHeal = Math.max(4, Math.round(host.playerMaxHp * 0.02 * (1 + ie('aquaHeal'))));
      const judgeMult = ie('divineJudgement') > 0 ? 1.5 : 1;
      host.spawnZone({
        skillId: spec.id,
        kind: 'ground',
        x: target.x,
        y: target.y,
        radius,
        ttlMs: dur,
        tickMs: 1000,
        rawDamagePerTick: rawDamage * judgeMult,
        healPerTick: aquaHeal,
        element: 'holy',
        fx: 'fx_aqua_benedicta',
        hitFlags,
      });
      if (deityRank > 0) {
        const treeHeal = getEffectVal(spec, 'heal', eff.effectRank, 6) * 0.5 * (1 + host.stats.matk / 150);
        scheduleEpiclesis(host, {
          x: target.x, y: target.y, radius, rawDamage: rawDamage * judgeMult,
          skillId: spec.id, element: 'holy', hitFlags,
        }, dur, eff.durationFactor, treeHeal, 3 + Math.max(0, eff.targetsBonus), deityRank);
      }
      host.emitSfx('water_spray', skillCastVolume('water_spray', 0.45));
      return true;
    }

    default:
      return null;
  }
}

/** 原作 Arrow Shower 的齊射以玩家位置為起點，並讓每波傷害依序衰減。 */
function executeArrowShower(
  slot: RuntimeSkillSlot,
  spec: ActiveSkillSpec,
  host: SkillExecutionHost,
  rawDamage: number,
  hitFlags: SkillHitFlags,
  volleys: number,
  areaFactor: number,
): boolean {
  const range = (spec.range ?? 300) * Math.sqrt(areaFactor);
  const x = host.playerX;
  const y = host.playerY;
  const enemies = host.findEnemiesInRadius(x, y, range).filter((enemy) => !enemy.dead);
  if (enemies.length === 0) return false;

  const halfAngle = Math.min(120, 60 * (1 + (areaFactor - 1) * 0.5)) * Math.PI / 360;
  const angle = selectSkillConeAngle(enemies, x, y, halfAngle, host.rng);
  const dirX = Math.cos(angle);
  const dirY = Math.sin(angle);

  const rank = host.deityRank?.(spec.id) ?? 0;
  const numberSeries = volleys > 1 || rank > 0
    ? createDamageNumberSeries(host, (volleys - 1) * 160 + (rank > 0 ? 120 : 0))
    : undefined;
  const hitCone = (reach: number, spread: number, damage: number, flags: SkillHitFlags, part?: string): void => {
    for (const enemy of host.findEnemiesInRadius(x, y, reach)) {
      if (enemy.dead || !inSkillCone(x, y, enemy.x, enemy.y, angle, spread)) continue;
      host.dealDirectDamage({
        targetId: enemy.id, rawDamage: damage, skillId: spec.id, part, isBasic: slot.isBasic,
        ...(numberSeries && { numberSeries }),
        element: spec.element, hitFlags: flags, fromX: x, fromY: y,
      });
    }
  };
  for (let i = 0; i < volleys; i++) {
    const fireVolley = (): void => {
      const damage = rawDamage * 0.9 ** i;
      hitCone(range, halfAngle, damage, hitFlags);
      host.emitFx(x, y, range, 'fx_arrow_shower', 450, { x: x + dirX * range, y: y + dirY * range });
      if (spec.sound) host.emitSfx(spec.sound, skillCastVolume(spec.sound, 0.4));
      if (rank > 0) {
        // Galerna @2981576、f9 @2985583：Rk=1.15，S7=.12，Lk=1.5。
        host.scheduleAction(120, () => {
          const echoRange = range * 1.15;
          host.emitFx(x, y, echoRange, 'fx_galerna', 450);
          hitCone(echoRange, Math.min(Math.PI / 3, halfAngle * 1.25),
            damage * (0.2 + 0.02 * (rank - 1)), { ...hitFlags, knock: 0, slowTime: 1.5, slow: 0.5 }, 'Galerna');
        });
      }
    };
    if (i === 0) fireVolley();
    else host.scheduleAction(i * 160, fireVolley);
  }

  host.emitSkillCast(spec.id, dirX, dirY, !slot.isBasic);
  return true;
}

function skillZoneCenter(
  skillId: string,
  host: SkillExecutionHost,
  target: SkillGroundCast['origin'],
  radius: number,
  count: number,
  index: number,
  origin = { x: host.playerX, y: host.playerY },
): SkillGroundCast['origin'] {
  const facing = Math.atan2(target.y - origin.y, target.x - origin.x);
  switch (skillId) {
    case 'fire_wall': {
      // 原作 jf：火牆沿施放方向的垂直線排列。
      const offset = (index - (count - 1) / 2) * 61.2 * host.stats.areaMult;
      return { x: target.x - Math.sin(facing) * offset, y: target.y + Math.cos(facing) * offset * 0.75 };
    }
    case 'caltrops': {
      if (index === 0) return target;
      const gap = radius * 34 / 28;
      const distance = Math.max(gap, (count - 1) * gap / (Math.PI * 2));
      const angle = facing + (index - 1) / (count - 1) * Math.PI * 2;
      return { x: target.x + Math.cos(angle) * distance, y: target.y + Math.sin(angle) * distance * 0.75 };
    }
    default: {
      const angle = index / count * Math.PI * 2;
      const distance = count === 1 ? 0 : radius * 0.65;
      return { x: target.x + Math.cos(angle) * distance, y: target.y + Math.sin(angle) * distance };
    }
  }
}

/** 放大技能基礎範圍，供區域判定與詠唱提示共同使用。 */
function scaledSkillArea(baseRadius: number, host: SkillExecutionHost, areaFactor: number): number {
  return baseRadius * host.stats.areaMult * areaFactor;
}

/** 取得持續區域的中心與各格範圍。目標選取沿用技能釋放規則。 */
function planSkillZone(
  spec: ActiveSkillSpec, host: SkillExecutionHost, eff: ReturnType<typeof computeEffectiveSkillMod>,
  center?: SkillGroundCast['origin'],
) {
  const range = skillLevelValue(spec.id, 'range', 1) ?? spec.range ?? 340;
  const target = center ?? host.findNearestEnemy(range * eff.reachFactor);
  if (!target) return null;
  const baseRadius = skillLevelValue(spec.id, 'radius', 1) ?? spec.radius ?? 95;
  const radius = scaledSkillArea(baseRadius, host, eff.areaFactor);
  const zoneCount = skillPrimaryCount(spec, eff.countBonus);
  return { target, radius, zoneCount };
}

/** 取得範圍攻擊的中心、單次命中半徑及隨機散布上限。 */
function planSkillArea(
  spec: ActiveSkillSpec, host: SkillExecutionHost, eff: ReturnType<typeof computeEffectiveSkillMod>,
  deityRank: number, center?: SkillGroundCast['origin'],
) {
  const referenceRange = skillLevelValue(spec.id, 'range', 1);
  const range = referenceRange ?? spec.range;
  const radius = skillLevelValue(spec.id, 'radius', 1) ?? spec.radius;
  const splash = skillLevelValue(spec.id, 'splash', 1);
  const area = skillLevelValue(spec.id, 'area', 1);
  let baseRadius = splash ?? referenceRange ?? radius ?? 145;
  if (spec.id === 'sword_dance' && queryTalentExt(host.derived, 'danceReach') > 0) {
    baseRadius = Math.max(baseRadius, 145 * host.stats.reachMult);
  }
  const areaFactor = host.stats.areaMult * eff.areaFactor;
  const greaterFan = spec.id === 'fan_of_knives' && deityRank > 0;
  const waveBaseRadius = referenceRange === undefined
    ? baseRadius * areaFactor * (greaterFan ? 1.35 : 1)
    : baseRadius * host.stats.reachMult * eff.reachFactor;
  const ranged = splash !== undefined || spec.tags.includes(SkillTag.RangedStrike) || spec.tags.includes(SkillTag.Ground);
  let x = center?.x ?? host.playerX;
  let y = center?.y ?? host.playerY;
  if (ranged) {
    const reach = (range ?? 360) * eff.reachFactor;
    const target = center ?? host.findNearestEnemy(reach * (spec.tags.includes(SkillTag.Melee) ? host.stats.reachMult : 1));
    if (!target) return null;
    x = target.x;
    y = target.y;
  } else if (SKILL_REGISTRY[spec.id]?.needEnemies !== false
    && host.findEnemiesInRadius(x, y, waveBaseRadius + 30).length === 0) {
    return null;
  }
  const ticks = skillLevelValue(spec.id, 'ticks', 1) ?? spec.ticks;
  const hits = Math.max(1, (ticks ?? 1) + (ticks === undefined ? 0 : eff.countBonus));
  const scatterRadius = area === undefined ? undefined : area * areaFactor;
  return { x, y, hits, waveBaseRadius, scatterRadius, area, areaFactor, greaterFan };
}

/** 取得本次詠唱的地面範圍。無有效落點時回傳 null，無地面範圍的技能回傳 undefined。 */
function readCastingArea(
  slot: RuntimeSkillSlot, spec: ActiveSkillSpec, host: SkillExecutionHost,
): BattleCastVisual['area'] | null {
  if (spec.type !== SkillType.Aoe && spec.type !== SkillType.Zone && spec.type !== SkillType.Control) return undefined;
  const effective = computeEffectiveSkillMod(slot, spec, host.stats, host.derived, host.easyMode, host.sharedSkillUpgrades?.(slot)?.up);
  const eff = usesMarketCry(slot, spec) && (host.readBuff?.('marketCry') ?? 0) > 0
    ? { ...effective, countBonus: effective.countBonus + 1 } : effective;
  const self = { x: host.playerX, y: host.playerY };
  switch (spec.id) {
    case 'grand_cross': return { ...self, radius: scaledSkillArea(spec.radius ?? 160, host, eff.areaFactor) };
    case 'volcano':
    case 'deluge': return host.findNearestEnemy(300) ? { ...self, radius: scaledSkillArea(140, host, eff.areaFactor) } : null;
    case 'signum_crucis': return { ...self, radius: scaledSkillArea(spec.radius ?? 140, host, eff.areaFactor) };
    case 'aqua_benedicta': {
      const target = host.findNearestEnemy(360);
      return target ? { x: target.x, y: target.y, radius: scaledSkillArea(spec.radius ?? 110, host, eff.areaFactor) } : null;
    }
  }
  if (spec.type === SkillType.Zone) {
    const zone = planSkillZone(spec, host, eff);
    if (!zone) return null;
    const { target, radius, zoneCount } = zone;
    let coverage = radius;
    for (let i = 0; i < zoneCount; i++) {
      const point = skillZoneCenter(spec.id, host, target, radius, zoneCount, i);
      coverage = Math.max(coverage, Math.hypot(point.x - target.x, point.y - target.y) + radius);
    }
    return { x: target.x, y: target.y, radius: coverage };
  }
  if (spec.type === SkillType.Control) {
    const radius = skillLevelValue(spec.id, 'radius', 1) ?? spec.radius ?? 200;
    return { ...self, radius: scaledSkillArea(radius, host, eff.areaFactor) };
  }
  const area = planSkillArea(spec, host, eff, host.deityRank?.(spec.id) ?? 0);
  if (!area) return null;
  return { x: area.x, y: area.y,
    radius: area.waveBaseRadius * (1 + Math.max(0, spec.grow ?? 0) * (area.hits - 1)) + (area.scatterRadius ?? 0) };
}

/** 致命俯衝先鎖定首領。同級敵人中選擇能涵蓋最多同伴的落點。 */
function findBlitzCluster(candidates: readonly SkillTargetRef[], host: SkillExecutionHost, radius: number): SkillTargetRef {
  return candidates.reduce((best, candidate) => {
    const priority = compareTargetPriority(candidate, best);
    if (priority !== 0) return priority < 0 ? candidate : best;
    return host.findEnemiesInRadius(candidate.x, candidate.y, radius).length >
        host.findEnemiesInRadius(best.x, best.y, radius).length ? candidate : best;
  });
}

/** 在有效攻擊範圍內依優先層級鎖定。同層先選目前生命值較高者。 */
function findStrongestTarget(host: SkillExecutionHost, reach: number): SkillTargetRef | undefined {
  return host.findEnemiesInRadius(host.playerX, host.playerY, reach)
    .filter((enemy) => !enemy.dead && Math.hypot(enemy.x - host.playerX, enemy.y - host.playerY) <= reach)
    .sort((a, b) => compareTargetPriority(a, b) || b.hp - a.hp)[0];
}

/** 將條件傷害與治療效果放在實際事件邊界。延後發動的事件共用當次施放的數值。 */
function withForgeSkillEvents(
  host: SkillExecutionHost, spec: ActiveSkillSpec, eff: ReturnType<typeof computeEffectiveSkillMod>,
  slot: RuntimeSkillSlot, up?: BattleSkillModDelta,
): SkillExecutionHost {
  if (!eff.forge) return host;
  const healing = eff.forge.healing;
  const damageFor = (id: string, element: string, damage: number): number => {
    if (id !== spec.id || element === spec.element || eff.dmgFactor === 0) return damage;
    const actual = computeEffectiveSkillMod(slot, spec, host.stats, host.derived, host.easyMode, up, element);
    return damage * actual.dmgFactor / eff.dmgFactor;
  };
  return {
    ...host,
    healPlayer: (amount) => host.healPlayer(amount * healing),
    dealDirectDamage: (event) => host.dealDirectDamage(event.finalDamage ? event : {
      ...event, rawDamage: damageFor(event.skillId, event.element, event.rawDamage),
    }),
    spawnProjectile: (event) => host.spawnProjectile({
      ...event, rawDamage: damageFor(event.skillId, event.element, event.rawDamage),
    }),
    spawnZone: (event) => host.spawnZone({
      ...event,
      rawDamagePerTick: damageFor(event.skillId, event.element, event.rawDamagePerTick),
      healPerTick: event.healPerTick === undefined ? undefined : event.healPerTick * healing,
    }),
  };
}

/** 依原作 c8 逐發確認落點；目標離開發射時的落點超過 60 單位便落空。 */
function executeDoubleStrafe(
  host: SkillExecutionHost, slot: RuntimeSkillSlot, spec: ActiveSkillSpec,
  eff: ReturnType<typeof computeEffectiveSkillMod>, reach: number, rawDamage: number,
  hitFlags: SkillHitFlags, deityRank: number, targetOverride?: SkillTargetRef,
): boolean {
  const targets = targetOverride ? [targetOverride] : host.findNearestEnemies(Math.max(1, 1 + eff.targetsBonus), reach);
  const first = targets[0];
  if (!first) return false;
  const angle = Math.atan2(first.y - host.playerY, first.x - host.playerX);
  host.emitSkillCast(spec.id, Math.cos(angle), Math.sin(angle), !slot.isBasic);
  const flightMs = 130 / Math.max(0.01, host.stats.projSpeedMult * (1 + eff.speedBonus));
  if (deityRank > 0) {
    fireSharpStrafe(host, targets, rawDamage, hitFlags, flightMs);
    return true;
  }

  const counts = effectiveProjectileCounts(spec, host.stats, eff);
  const damage = rawDamage * (counts.native / counts.total);
  const series = counts.total > 1 ? createDamageNumberSeries(host, (counts.total - 1) * 50 + flightMs) : undefined;
  const numberSeries = series && host.deadTargetMultiHitRules ? { ...series, echoesOnDeadTarget: true as const } : series;
  const tracked = numberSeries?.echoesOnDeadTarget ? targets.map((target) => host.trackEnemy?.(target.id)) : [];
  for (let index = 0; index < counts.total; index++) {
    const launch = () => {
      const origin = host.readPlayerPosition?.() ?? { x: host.playerX, y: host.playerY };
      const hitContext: SkillHitContext | undefined = index >= counts.native ? { suppressEquipmentProcs: true } : undefined;
      const aimed = new Set<number>();
      for (const [targetIndex, target] of targets.entries()) {
        const current = host.findEnemyById ? host.findEnemyById(target.id) : target;
        const lastPosition = tracked[targetIndex]?.();
        const aim = current ?? (numberSeries?.echoesOnDeadTarget
          ? lastPosition?.dead ? lastPosition : undefined
          : host.findNearestEnemies(targets.length, reach).find((enemy) => !aimed.has(enemy.id)));
        if (!aim || aimed.has(aim.id)) continue;
        aimed.add(aim.id);
        const fx = (index + targetIndex) % 2 === 0 ? 'fx_double_strafe_left' : 'fx_double_strafe_right';
        host.emitFx(origin.x, origin.y, 0, fx, flightMs, aim);
        host.scheduleAction(flightMs, () => {
          const hit = host.findEnemyById ? host.findEnemyById(aim.id) : aim;
          if (!hit) {
            if (numberSeries?.echoesOnDeadTarget && tracked[targetIndex]?.().dead) {
              host.echoDamageNumber?.(numberSeries, aim.id);
            }
            return;
          }
          if (Math.hypot(hit.x - aim.x, hit.y - aim.y) > 60) return;
          host.dealDirectDamage({
            targetId: hit.id, rawDamage: damage, skillId: spec.id, isBasic: slot.isBasic,
            ...(numberSeries && { numberSeries }),
            element: spec.element, hitFlags, hitContext, fromX: origin.x, fromY: origin.y,
          });
        });
      }
    };
    if (index === 0) launch();
    else host.scheduleAction(index * 50, launch);
  }
  return true;
}

/** 原作 kt 從出手特效到命中判定的時間。 */
const DELAYED_MULTI_SKILLS: Readonly<Partial<Record<string, number>>> = {
  holy_light: HOLY_LIGHT_IMPACT_MS,
  earth_spike: 200,
  falling_star: 400,
  esma: 250,
};

/** 執行單一技能（涵蓋全部 168 主動／普攻技能，先檢查專屬行為再走 8 種原型標準管線） */
/**
 * 原作 `chainBolt`：主雷命中後依序跳向最近的敵人，每次跳擊造成原雷擊的指定比例。
 * 跳擊沿用主雷的命中旗標但移除 `chain`，且標上 `part` 避免再觸發神祇命中效果。
 */
function chainLightning(host: SkillExecutionHost, params: {
  readonly from: { readonly x: number; readonly y: number };
  readonly rawDamage: number;
  readonly element: string;
  readonly skillId: string;
  readonly hitFlags: SkillHitFlags;
  readonly fraction: number;
  readonly visited: Set<number>;
}): void {
  const radius = LIGHTNING_CHAIN_RADIUS_METERS * 60;
  const { chain: _chain, ...jumpFlags } = params.hitFlags;
  let origin = params.from;
  for (let jump = 0; jump < MAGE_DEITY.lightningJumps; jump++) {
    let next: SkillTargetRef | undefined;
    let best = Number.POSITIVE_INFINITY;
    for (const enemy of host.findEnemiesInRadius(origin.x, origin.y, radius)) {
      if (params.visited.has(enemy.id)) continue;
      const distance = Math.hypot(enemy.x - origin.x, enemy.y - origin.y);
      if (distance < best) {
        best = distance;
        next = enemy;
      }
    }
    if (!next) return;
    params.visited.add(next.id);
    host.emitFx(next.x, next.y, 30, 'fx_lightning', 220);
    host.dealDirectDamage({
      targetId: next.id,
      rawDamage: params.rawDamage * params.fraction,
      skillId: params.skillId,
      part: 'Chain Lightning',
      isBasic: false,
      element: params.element,
      hitFlags: jumpFlags,
      fromX: origin.x,
      fromY: origin.y,
    });
    origin = { x: next.x, y: next.y };
  }
}

/** 按本局程式版本釋放技能。未遷移的技能沿用既有執行路徑。 */
export function executeActiveSkill(
  slot: RuntimeSkillSlot,
  host: SkillExecutionHost,
  aimOverride?: { readonly x: number; readonly y: number },
  targetOverride?: SkillTargetRef,
  groundCast?: SkillGroundCast,
): boolean {
  const spec = ACTIVE_SKILL_SPECS[slot.id];
  if (!spec || spec.id === 'counter_kick') return false;

  const reg = SKILL_REGISTRY[slot.id];
  if (reg?.lowHpThreshold && host.playerHp > host.playerMaxHp * reg.lowHpThreshold) {
    return false;
  }

  const baseValue = (key: string): number | undefined => skillLevelValue(spec.id, key, 1);
  const deityRank = host.deityRank?.(spec.id) ?? 0;
  const upgrades = host.sharedSkillUpgrades?.(slot);
  const upAtCast = upgrades?.up ?? slot.mods;
  const effective = computeEffectiveSkillMod(slot, spec, host.stats, host.derived, host.easyMode, upAtCast);
  host = withForgeSkillEvents(host, spec, effective, slot, upAtCast);
  const marketCry = usesMarketCry(slot, spec) ? host.readBuff?.('marketCry') ?? 0 : 0;
  const eff = marketCry > 0 ? {
    ...effective,
    dmgFactor: effective.dmgFactor * (1 + marketCry),
    countBonus: effective.countBonus + 1,
  } : effective;
  // 原作 dmg 為 0 的技能（冰凍術、挑釁、治療、輔助區域等）本體不造成傷害；
  // 二轉技能等原作有傷害、只是資料省略 dmgBase 者仍沿用 14 點基礎傷害。
  const zeroDamage = host.zeroDamageSkillRules !== false && ZERO_DAMAGE_SKILL_IDS.has(spec.id);
  const baseDmg = spec.dmgBase > 0 ? spec.dmgBase : zeroDamage ? 0 : 14;
  const rawDamage = baseDmg * eff.dmgFactor;
  const hitFlags = mergeSkillHitFlags(spec.hit, host.derived.skillHitMods[spec.id]);

  if (isSecondJobSkill(spec.id)) {
    if (!host.secondJobSkillRules) return false;
    const radius = scaledSkillArea(spec.radius ?? 0, host, eff.areaFactor);
    return executeSecondJobSkill(spec, host, slot, rawDamage, hitFlags, radius, eff.durationFactor, groundCast);
  }

  const impacts = host.skillAtoms;
  const program = impacts && getSkillProgram(spec.id, host.skillAtomsRules ?? 1);
  const multiTargetBonus = host.multiTargetRules ? eff.targetsBonus : 0;
  if (program && impacts) {
    const rank = upgrades?.rank ?? slot.level;
    const reach = directSkillReach(spec, host, baseValue('range') ?? spec.range, eff.reachFactor);
    const counts = spec.type === SkillType.Projectile ? effectiveProjectileCounts(spec, host.stats, eff) : undefined;
    const volleys = spec.type === SkillType.Aoe ? baseValue('volleys') : undefined;
    return executeSkillAtoms(program, {
      spec, slot, host, impacts, rawDamage, targetOverride, deityRank,
      hitFlags: spec.type === SkillType.Single
        ? mergeSkillHitFlags(hitFlags, undefined, { knock: hitFlags.knock ?? 40 }) : hitFlags,
      area: spec.type === SkillType.Aoe && volleys === undefined
        ? planSkillArea(spec, host, eff, deityRank, groundCast?.area) : undefined,
      coneVolleys: volleys === undefined ? 0 : Math.max(1, volleys + eff.countBonus),
      areaFactor: eff.areaFactor, durationFactor: eff.durationFactor, damageFactor: eff.dmgFactor,
      countBonus: eff.countBonus, multiTargetBonus, burst: skillBurstCount(spec, rank),
      reach,
      direct: spec.type === SkillType.Single ? {
        targets: skillPrimaryCount(spec, eff.targetsBonus + eff.countBonus), reach,
        conePct: reg?.conePct ?? 0,
        splashRadius: (baseValue('splash') ?? reg?.slamRadius ?? spec.splash ?? 0) * host.stats.areaMult * eff.areaFactor,
        splashPct: spec.splashPct ?? 0.6,
        feedbackDelayMs: !slot.isBasic && spec.tags.includes(SkillTag.Melee) ? MELEE_HIT_FEEDBACK_MS : 0,
      } : undefined,
      orbit: spec.type === SkillType.Orbit ? {
        count: skillPrimaryCount(spec, eff.countBonus),
        radius: (baseValue('radius') ?? spec.radius ?? 90) * host.stats.areaMult * eff.areaFactor,
        hitRadius: 32 * host.stats.areaMult * eff.areaFactor,
        durationMs: Math.round((baseValue('duration') ?? spec.duration ?? 8) * 1000 * eff.durationFactor),
        tickMs: Math.max(200, Math.round((spec.tick ?? 0.45) * 1000)),
        speed: (spec.speed ?? 2.8) * (1 + eff.speedBonus),
      } : undefined,
      projectile: counts && {
        host, impacts, spec, isBasic: slot.isBasic, rawDamage, hitFlags, aimOverride, reach,
        radius: baseValue('radius') ?? spec.radius, basePierce: baseValue('pierce') ?? spec.pierce ?? 0,
        pierceBonus: eff.pierceBonus, targetsBonus: eff.targetsBonus, speedBonus: eff.speedBonus,
        durationFactor: eff.durationFactor, areaFactor: eff.areaFactor, nativeCount: counts.native,
        totalCount: counts.total, staggerMs: reg?.stagger ? Math.round(reg.stagger * 1000) : 0,
      },
      blessingDamage: getEffectVal(spec, 'dmg', eff.effectRank, 0.12),
      blessHaste: queryTalentExt(host.derived, 'blessHaste'),
    });
  }

  // 1. 先執行專屬技能處理器（覆蓋所有 custom onFire 與含特殊 ie() 規則之技能）
  const dedicated = executeDedicatedSkill(spec, eff, rawDamage, hitFlags, host, upgrades?.rank ?? slot.level, groundCast);
  if (dedicated !== null) {
    if (dedicated) {
      host.emitSkillCast(spec.id, host.facingX, host.facingY, !slot.isBasic);
    }
    return dedicated;
  }

  const referenceRange = baseValue('range');
  const range = referenceRange ?? spec.range;
  const radius = baseValue('radius') ?? spec.radius;
  const duration = baseValue('duration') ?? spec.duration;

  // 2. 標準 8 種原型管線（支援 cone、slam、stagger、zoneSlow、danceReach、fervorCharges 等完整細節）
  switch (spec.type) {
    case SkillType.Buff: {
      const firstEff = spec.effects?.[0];
      const dur = Math.round(10000 * eff.durationFactor);
      if (firstEff) {
        const val = getEffectVal(spec, firstEff.key, eff.effectRank, 0.15);
        host.applyBuff(firstEff.key === 'dmg' ? 'damage' : firstEff.key, val, dur);
      } else {
        host.applyBuff('damage', 0.15, dur);
      }
      host.emitFx(host.playerX, host.playerY, 65, `fx_${spec.id}`, 500);
      host.emitSkillCast(spec.id, host.facingX, host.facingY, true);
      return true;
    }

    case SkillType.Single: {
      const reach = directSkillReach(spec, host, range, eff.reachFactor);
      const targetCount = skillPrimaryCount(spec, eff.targetsBonus + eff.countBonus);
      // 秘法射擊以優先層級決定中心候選，同層沿用敵群評分與質心。
      let targets: SkillTargetRef[];
      let clusterSpot: ClusterSpot | null = null;
      if (spec.target === 'cluster') {
        const clusterR = 140 * host.stats.areaMult * eff.areaFactor;
        clusterSpot = findClusterSpot({
          enemies: host.findEnemiesInRadius(host.playerX, host.playerY, reach)
            .filter((enemy) => Math.hypot(enemy.x - host.playerX, enemy.y - host.playerY) <= reach),
          playerX: host.playerX,
          playerY: host.playerY,
          radius: clusterR,
          rng: host.rng,
        });
        targets = clusterSpot ? [clusterSpot.target] : [];
      } else {
        targets = host.findNearestEnemies(targetCount, reach);
      }
      if (targets.length === 0) return false;

      if (spec.id === 'holy_smite' && deityRank > 0) {
        const fervor = getEffectVal(spec, 'fervor', eff.effectRank, 8) + queryTalentExt(host.derived, 'fervorCharges');
        host.applyBuff('fervor', 1, 60000, Math.round(fervor) + 2);
      }

      if (spec.id === 'holy_light') {
        const fervor = queryTalentExt(host.derived, 'fervorCharges');
        if (fervor > 0) host.applyBuff('fervor', 1, 10000, Math.round(fervor));
      }

      const primary = targets[0]!;
      // cluster 技能的落點是敵群質心，而非中心敵人的位置。
      const hitCenter = clusterSpot ? { x: clusterSpot.x, y: clusterSpot.y } : { x: primary.x, y: primary.y };
      const dx = primary.x - host.playerX;
      const dy = primary.y - host.playerY;
      const len = Math.hypot(dx, dy) || 1;
      // 第 1 級的凍結時間由技能效果與天賦決定。
      const frostDiver = spec.id === 'frost_diver';
      const freeze = frostDiver
        ? getEffectVal(spec, 'freeze', eff.effectRank, 2.25)
          + (host.derived.skillHitMods[spec.id]?.freeze ?? 0)
        : hitFlags.freeze;
      const singleFlags = mergeSkillHitFlags({ ...hitFlags, freeze }, undefined, { knock: hitFlags.knock ?? 40 });

      const bashSlam = spec.id === 'bash' ? Number(hitFlags['slam'] ?? 0) : 0;
      const splash = bashSlam > 0 ? reg?.slamRadius ?? 0
        : baseValue('splash') ?? reg?.slamRadius ?? spec.splash ?? 0;
      const splashRadius = splash * host.stats.areaMult * eff.areaFactor;
      const hitSet = new Set<number>(targets.map((t) => t.id));
      const feedbackDelayMs = !slot.isBasic && spec.tags.includes(SkillTag.Melee) ? MELEE_HIT_FEEDBACK_MS : 0;
      /** 近戰命中特效與延後的命中音效一同送出。 */
      const emitImpact = (x: number, y: number, radius: number, fx: string, durationMs: number): void => {
        const show = () => {
          host.emitFx(x, y, radius, fx, durationMs);
          if (fx === 'fx_mammonite' || fx === 'fx_holy_smite') {
            host.emitSfx('ef_hit2', skillHitVolume('ef_hit2'), 8);
          }
          if (fx === 'fx_mammonite') {
            host.scheduleAction(30, () => host.emitSfx('ef_coin2', skillHitVolume('ef_coin2', 1.4), 8));
          }
        };
        if (feedbackDelayMs > 0) host.scheduleAction(feedbackDelayMs, show);
        else show();
      };

      host.emitSkillCast(spec.id, dx / len, dy / len, !slot.isBasic);
      if (spec.sound) host.emitSfx(spec.sound, skillCastVolume(spec.sound, 0.45));
      if (spec.id === 'bash') {
        host.emitFx(host.playerX, host.playerY, 65, 'fx_bash_cast', 600);
      } else if (spec.id === 'arcane_shot') {
        host.emitFx(host.playerX, host.playerY, 0, 'fx_arcane_shot_cast', ARCANE_SHOT_FLIGHT_MS, hitCenter);
      } else if (frostDiver) {
        for (const target of targets) {
          host.emitFx(host.playerX, host.playerY, 0, 'fx_frost_diver_trail', FROST_DIVER_FLIGHT_MS, target);
        }
      } else if (spec.id === 'tracking') {
        host.emitFx(host.playerX, host.playerY, 0, 'fx_tracking_cast', 450);
      }

      /** 依近戰或投射物的規則執行同一組直接命中。 */
      const strike = (): void => {
        for (const aim of targets) {
          const target = frostDiver && host.findEnemyById ? host.findEnemyById(aim.id) : aim;
          if (!target) continue;
          host.dealDirectDamage({
            targetId: target.id,
            rawDamage,
            skillId: spec.id,
            isBasic: slot.isBasic,
            element: spec.element,
            hitFlags: singleFlags,
            feedbackDelayMs,
            fromX: host.playerX,
            fromY: host.playerY,
          });
          const impact = frostDiver ? target : hitCenter;
          emitImpact(impact.x, impact.y, 44, `fx_${spec.id}`, frostDiver ? 1000 : 320);
          if (spec.id === 'arcane_shot' && target.id === primary.id) {
            const mark = deityRank > 0 ? 0.2 + 0.02 * (deityRank - 1) : 0;
            host.applyArcanePull?.(hitCenter, 140 * host.stats.areaMult * eff.areaFactor, mark, computeSkillPower(spec, host.derived));
          }
          if (frostDiver && deityRank > 0 && target.id === primary.id) {
            host.castFrostDiverBolt?.(target.id);
          }

          // 扇形揮擊（reg.conePct / reg.coneDeg）或震波重擊（reg.slamRadius）或濺射（spec.splash）
          if (reg?.conePct && reg.conePct > 0) {
            for (const extra of host.findEnemiesInRadius(host.playerX, host.playerY, reach)) {
              if (hitSet.has(extra.id)) continue;
              host.dealDirectDamage({
                targetId: extra.id,
                rawDamage: rawDamage * reg.conePct,
                skillId: spec.id,
                isBasic: slot.isBasic,
                element: spec.element,
                hitFlags: singleFlags,
                feedbackDelayMs,
                fromX: host.playerX,
                fromY: host.playerY,
              });
            }
          }
          if (splashRadius > 0) {
            const splashPct = bashSlam > 0 ? bashSlam : spec.splashPct ?? 0.6;
            if (bashSlam > 0) emitImpact(hitCenter.x, hitCenter.y, splashRadius, 'fx_bash_slam', 280);
            for (const extra of host.findEnemiesInRadius(hitCenter.x, hitCenter.y, splashRadius)) {
              if (hitSet.has(extra.id)) continue;
              if (bashSlam > 0) hitSet.add(extra.id);
              host.dealDirectDamage({
                targetId: extra.id,
                rawDamage: rawDamage * splashPct,
                skillId: spec.id,
                isBasic: slot.isBasic,
                element: spec.element,
                hitFlags: singleFlags,
                feedbackDelayMs,
                fromX: hitCenter.x,
                fromY: hitCenter.y,
              });
            }
          }
        }
      };
      const impactDelayMs = frostDiver ? FROST_DIVER_FLIGHT_MS : spec.id === 'arcane_shot' ? ARCANE_SHOT_FLIGHT_MS : 0;
      if (impactDelayMs > 0) host.scheduleAction(impactDelayMs, strike);
      else strike();

      return true;
    }

    case SkillType.Aoe: {
      const volleys = baseValue('volleys');
      if (volleys !== undefined) {
        const pulses = Math.max(1, volleys + eff.countBonus);
        return executeArrowShower(slot, spec, host, rawDamage, hitFlags, pulses, host.stats.areaMult * eff.areaFactor);
      }
      const plan = planSkillArea(spec, host, eff, deityRank, groundCast?.area);
      if (!plan) return false;
      const { x: centerX, y: centerY, waveBaseRadius, hits, scatterRadius, area, areaFactor, greaterFan } = plan;
      const scatterInterval = scatterRadius !== undefined ? spec.tick : undefined;
      const arrowRain = spec.id === 'arrow_rain';
      if (arrowRain) {
        // 原作 eW 在出手時顯示散布區與射向空中的箭。
        host.emitFx(centerX, centerY, waveBaseRadius + (scatterRadius ?? 0), 'fx_arrow_rain_circle', 1950,
          { x: host.playerX, y: host.playerY });
      }
      const thunderstorm = spec.id === 'thunderstorm';
      if (thunderstorm) {
        // soul_linker Cn 的 fxStart，在整組雷暴開始時播放一次 STR。
        host.emitFx(centerX, centerY, waveBaseRadius, 'fx_thunderstorm', 1000);
        if (!spec.sound) host.emitSfx('magician_thunderstorm', skillCastVolume('magician_thunderstorm', 0.45), 2);
      }
      const bouncingCart = spec.id === 'cart_revolution' && deityRank > 0;
      const zenyRain = spec.id === 'zeny_rain';
      const zenyAdvance = zenyRain && deityRank > 0;
      const zenyHits = new Set<number>();
      const hitDelayMs = zenyRain ? 550 : Math.round((scatterInterval ?? spec.burstGap ?? 0.25) * 1000);
      let firstHitMs = scatterInterval === undefined ? 0 : Math.round((spec.burstGap ?? 0) * 1000);
      if (arrowRain) firstHitMs = 550;
      if (thunderstorm) firstHitMs = THUNDERSTORM_FIRST_HIT_MS;
      if (spec.id === 'fire_pillar') {
        host.emitFx(centerX, centerY, waveBaseRadius, 'fx_fire_pillar_cast', 1100);
      }
      if (spec.id === 'cart_revolution') {
        firstHitMs = Math.round(400 / Math.max(0.01, 1 + eff.speedBonus));
      } else if (spec.id === 'poison_bomb' || spec.id === 'fire_arrow') {
        firstHitMs = Math.round((spec.burstGap ?? 0) * 1000);
      }
      if (['poison_bomb', 'ground_drift', 'cart_revolution', 'fire_arrow'].includes(spec.id)) {
        const visualMs = spec.id === 'ground_drift' ? Math.max(200, firstHitMs) : firstHitMs;
        host.emitFx(host.playerX, host.playerY, waveBaseRadius, `fx_${spec.id}_cast`, visualMs, { x: centerX, y: centerY });
      }
      if (zenyRain) {
        firstHitMs = 300;
        host.emitFx(centerX, centerY, waveBaseRadius, zenyAdvance ? 'fx_zeny_advance' : 'fx_zeny_rain_cast',
          firstHitMs + hits * hitDelayMs);
      }
      const numberSeries = hits > 1 || bouncingCart
        ? createDamageNumberSeries(host, firstHitMs + Math.max((hits - 1) * hitDelayMs, bouncingCart ? 600 : 0))
        : undefined;
      if (spec.id === 'magnum') {
        host.emitFx(centerX, centerY, waveBaseRadius, 'fx_magnum_cast', 750,
          { x: centerX + host.facingX, y: centerY + host.facingY });
      } else if (spec.id === 'sword_dance') {
        host.emitFx(centerX, centerY, waveBaseRadius, 'fx_sword_dance_cast', (hits - 1) * hitDelayMs + 700);
      }
      if (deityRank > 0) {
        if (spec.id === 'magnum') {
          // @2969407：ru.buff=5。後續攻擊點燃目標。
          host.applyBuff('igniteWeapon', 1, 5000);
          host.emitFx(centerX, centerY, waveBaseRadius * 1.15, 'fx_ignite_weapon', 520);
        }
        if (spec.id === 'sword_dance') {
          // @2970129：最後一波開始時儲存雷電充能，持續 5 秒。
          host.scheduleAction((hits - 1) * hitDelayMs, () => host.applyBuff('swordDanceCharge', deityRank, 5000));
        }
      }

      /** 在落點結算。落點音效按波播放，與落點範圍內的目標數量無關。 */
      const applyWave = (waveIdx: number): void => {
        let waveX = centerX;
        let waveY = centerY;
        if (area !== undefined) {
          const angle = host.rng() * Math.PI * 2;
          const distance = Math.sqrt(host.rng()) * area * areaFactor;
          waveX += Math.cos(angle) * distance;
          waveY += Math.sin(angle) * distance * 0.7;
        }
        const waveRadius = waveBaseRadius * (1 + (spec.grow ?? 0) * waveIdx);
        const enemies = host.findEnemiesInRadius(waveX, waveY, waveRadius);
        if (thunderstorm && enemies.length > 0) {
          const { sound, volume, limit } = thunderstormImpactSound(waveIdx);
          host.emitSfx(sound, volume, limit);
        }
        const impactSound = arrowRain ? 'hit_arrow'
          : zenyRain ? 'ef_coin'
          : spec.id === 'poison_bomb' ? 'ef_venomsplasher'
          : spec.id === 'cart_revolution' ? 'ef_magnumbreak' : undefined;
        if (impactSound) host.emitSfx(impactSound, skillHitVolume(impactSound), 3);
        if (!thunderstorm && spec.id !== 'sword_dance') {
          host.emitFx(waveX, waveY, waveRadius, zenyAdvance ? 'fx_zeny_advance_pulse' : `fx_${spec.id}`, 450);
        }
        const waveDmg = rawDamage * (waveIdx === 0 ? 1 : spec.repeatHit ?? 1) * (greaterFan ? 1.3 : 1);
        for (const e of enemies) {
          host.dealDirectDamage({
            targetId: e.id,
            rawDamage: waveDmg,
            ...(numberSeries && { numberSeries }),
            skillId: spec.id,
            isBasic: slot.isBasic,
            element: spec.element,
            hitFlags: zenyAdvance && !zenyHits.has(e.id) ? { ...hitFlags, stun: 1.2 } : hitFlags,
            fromX: waveX,
            fromY: waveY,
          });
          if (zenyAdvance) zenyHits.add(e.id);
        }
        if (bouncingCart && waveIdx === 0) {
          bounceCartRevolution(host, { x: waveX, y: waveY, radius: waveBaseRadius,
            skillId: spec.id, rawDamage, element: spec.element, numberSeries }, new Set(enemies.map((enemy) => enemy.id)));
        }
      };

      for (let i = 0; i < hits; i++) {
        const delay = firstHitMs + hitDelayMs * i;
        // 即使首波為零延遲，也交給下一次排程更新。
        host.scheduleAction(delay, () => applyWave(i));
      }

      if (deityRank > 0 && spec.id === 'sand_attack') {
        // P9 @3000593：前方 0.6 倍距離，範圍是攻擊距離的一半。
        const target = host.findNearestEnemy(waveBaseRadius);
        const angle = target ? Math.atan2(target.y - centerY, target.x - centerX)
          : Math.atan2(host.facingY, host.facingX);
        const x = centerX + Math.cos(angle) * waveBaseRadius * 0.6;
        const y = centerY + Math.sin(angle) * waveBaseRadius * 0.6;
        host.emitFx(x, y, waveBaseRadius * 0.5, 'fx_sandstorm', 3000);
        for (let i = 1; i <= 7; i++) {
          host.scheduleAction(i * 400, () => {
            applyDeityStatusInRadius(host, x, y, waveBaseRadius * 0.5, spec.id, { blind: 1.5, slow: 0.5, slowTime: 3 });
          });
        }
      }
      if (deityRank > 0 && spec.id === 'poison_bomb') {
        // D9 @3003710：落地 0.45 秒，毒霧每半秒作用，持續四秒。
        const poisonDps = 11 * getEffectVal(spec, 'poison', eff.effectRank, 1) * host.derived.powerMelee;
        host.scheduleAction(450, () => host.emitFx(centerX, centerY, waveBaseRadius, 'fx_toxic_cloud', 4000));
        for (let i = 1; i <= 8; i++) {
          host.scheduleAction(450 + i * 500, () => {
            applyDeityStatusInRadius(host, centerX, centerY, waveBaseRadius, spec.id, { poisonDps, slow: 0.5, slowTime: 0.6 });
          });
        }
      }
      if (deityRank > 0 && area !== undefined) {
        endDeityScatter(host, {
          x: centerX, y: centerY, radius: area * areaFactor, skillId: spec.id,
          rawDamage, element: spec.element, hitFlags,
        }, spec.radius ?? waveBaseRadius, hits, firstHitMs + hitDelayMs * hits, deityRank);
      }
      host.emitSkillCast(spec.id, host.facingX, host.facingY, true);
      if (spec.sound) host.emitSfx(spec.sound, skillCastVolume(spec.sound, 0.45));
      return true;
    }

    case SkillType.Control: {
      const { x, y } = groundCast?.area ?? { x: host.playerX, y: host.playerY };
      const controlRadius = scaledSkillArea(radius ?? 200, host, eff.areaFactor);
      const targets = host.findEnemiesInRadius(x, y, controlRadius);
      if (targets.length === 0) return false;

      const silentium = spec.id === 'decrease_agi' && deityRank > 0
        ? 0.15 + 0.02 * (deityRank - 1)
        : 0;
      const slowTime = getEffectVal(spec, 'slow', eff.effectRank, hitFlags.slowTime ?? 3);
      const controlFlags = mergeSkillHitFlags(
        hitFlags,
        spec.id === 'provoke'
          ? {
              mark: getEffectVal(spec, 'mark', eff.effectRank, 0.2),
              markTime: getEffectVal(spec, 'markTime', eff.effectRank, 5),
            }
          : undefined,
        silentium > 0 ? { weak: silentium, weakTime: slowTime, mark: silentium, markTime: slowTime } : undefined,
      );

      for (const e of targets) {
        host.dealDirectDamage({
          targetId: e.id,
          rawDamage: spec.dmgBase > 0 ? rawDamage : 1,
          skillId: spec.id,
          isBasic: false,
          element: spec.element,
          hitFlags: silentium > 0 ? { ...controlFlags, slow: 0.5, slowTime } : controlFlags,
          fromX: x,
          fromY: y,
        });
        if (spec.id === 'provoke') host.emitFx(e.x, e.y, 40, 'fx_provoke_hit', 480);
      }

      if (spec.id === 'provoke' && deityRank > 0) {
        // @2970623：拉近時間與挑釁標記時間相同。
        host.chainProvoked?.(controlRadius, getEffectVal(spec, 'markTime', eff.effectRank, 5) * 1000);
      }
      if (spec.id === 'demoralizing_shout' && deityRank > 0) {
        // @2971159、main @619969：每個敵人給 2%，0.38 秒後生效並持續 6 秒。
        const morale = Math.min(0.2 + 0.02 * (deityRank - 1), 0.02 * targets.length);
        host.scheduleAction(380, () => host.applyBuff('morale', morale, 6000));
      }
      host.emitFx(x, y, controlRadius, `fx_${spec.id}`, 500);
      host.emitSkillCast(spec.id, host.facingX, host.facingY, true);
      if (spec.sound) host.emitSfx(spec.sound, skillCastVolume(spec.sound, 0.45));
      return true;
    }

    case SkillType.Projectile: {
      const reach = directSkillReach(spec, host, range, eff.reachFactor);
      if (spec.id === 'double_strafe') {
        return executeDoubleStrafe(host, slot, spec, eff, reach, rawDamage, hitFlags, deityRank, targetOverride);
      }
      const target = host.findNearestEnemy(reach);
      if (!target && !aimOverride && !(spec.id === 'shield_bash' && deityRank > 0)) return false;

      // 原作 `Gt.fire`：目標數＝同時瞄準的不同敵人數（`Hr`／`nearestEnemies`），
      // 每個目標各發 `count` 枚投射物；敵人不足時只瞄準現有的數量。
      // 舊續玩與舊塔樓重播沒有旗標，維持單一瞄準方向。
      const multiTarget = host.projectileTargetsRules === true ? Math.max(1, 1 + eff.targetsBonus) : 1;
      const aimTargets: readonly (SkillTargetRef | undefined)[] = aimOverride
        ? [undefined]
        : multiTarget > 1
          ? (host.findNearestEnemies(multiTarget, reach) as SkillTargetRef[])
          : [target ?? undefined];
      if (aimTargets.length === 0 && !(spec.id === 'shield_bash' && deityRank > 0)) return false;
      const dirX = aimOverride ? aimOverride.x : target ? target.x - host.playerX : host.aimX;
      const dirY = aimOverride ? aimOverride.y : target ? target.y - host.playerY : host.aimY;
      const baseAngle = Math.atan2(dirY, dirX);

      const projectileCounts = effectiveProjectileCounts(spec, host.stats, eff);
      const totalCount = projectileCounts.total;
      // 原作 `Gt`：每枚投射物都是完整傷害，不因目標數變多而平分。
      const damagePerProjectile = rawDamage * (projectileCounts.native / totalCount);
      const spread = spec.spread ?? (totalCount > 1 ? 0.16 : 0);
      const speed = (spec.speed ?? 480) * host.stats.projSpeedMult * (1 + eff.speedBonus);
      const lifeSec = (spec.life ?? Math.max(0.45, reach / Math.max(120, speed))) * eff.durationFactor;
      const projectileRadius = (radius ?? 18) * host.stats.areaMult * eff.areaFactor;
      const basePierce = baseValue('pierce') ?? spec.pierce ?? 0;
      const extraPierce = host.rng() < host.stats.pierceChance + eff.pierceBonus + (host.readBuff?.('trueSightPierce') ?? 0) ? 1 : 0;
      const shieldRing = spec.id === 'shield_bash' && deityRank > 0;
      const projectileCount = shieldRing ? totalCount * Math.max(1, 1 + eff.targetsBonus) : totalCount;
      const staggerMs = reg?.stagger ? Math.round(reg.stagger * 1000) : 0;
      const shieldWindupMs = spec.id === 'shield_bash' ? 500 : 0;
      if (shieldWindupMs > 0) host.emitSkillCast(spec.id, Math.cos(baseAngle), Math.sin(baseAngle), !slot.isBasic);

      // 原作對每個選中的敵人各發 `count` 枚；敵人不足時只有現有目標。
      const volleyAngles = shieldRing
        ? [null]
        : aimTargets.length > 0
          ? aimTargets.map((entry) => entry ? Math.atan2(entry.y - host.playerY, entry.x - host.playerX) : baseAngle)
          : [baseAngle];
      let fired = 0;
      for (const volleyAngle of volleyAngles) {
        for (let i = 0; i < projectileCount; i++, fired++) {
          const offset = totalCount === 1 ? 0 : (i - (totalCount - 1) / 2) * spread;
          const angle = volleyAngle === null ? fired / projectileCount * Math.PI * 2 : volleyAngle + offset;
          if (shieldWindupMs > 0) {
            host.emitFx(host.playerX, host.playerY, projectileRadius, 'fx_shield_bash_form', shieldWindupMs,
              { x: host.playerX + Math.cos(angle) * 60, y: host.playerY + Math.sin(angle) * 60 });
          }
          const launch = (): void => {
            const start = { x: host.playerX, y: host.playerY };
            const origin = shieldWindupMs > 0 ? host.readPlayerPosition?.() ?? start : start;
            host.spawnProjectile({
              skillId: spec.id,
              isBasic: slot.isBasic,
              x: origin.x + (shieldWindupMs > 0 ? 48 * Math.cos(angle) : 0),
              y: origin.y + (shieldWindupMs > 0 ? 48 * Math.sin(angle) : 0),
              ...(shieldWindupMs > 0 && { leadShield: i === 0 }),
              vx: Math.cos(angle) * speed,
              vy: Math.sin(angle) * speed,
              radius: projectileRadius,
              ttlMs: Math.round(lifeSec * 1000),
              // 原作：穿透只看貫穿機率與技能本身的 pierce，與目標數無關。
              // 舊續玩與舊重播沒有 projectileTargetsRules，仍把目標數算進穿透，
              // 否則同種子重播的命中序列會改變。
              pierce: basePierce + extraPierce + (host.projectileTargetsRules === true ? 0 : eff.targetsBonus),
              rawDamage: damagePerProjectile,
              ...(i >= projectileCounts.native && !shieldRing && { hitContext: { suppressEquipmentProcs: true } }),
              element: spec.element,
              fx: `fx_${spec.id}`,
              hitFlags,
            });
            if (shieldWindupMs > 0 && spec.sound) host.emitSfx(spec.sound, skillCastVolume(spec.sound, 0.35), 3);
          };
          const delay = shieldWindupMs + (shieldRing ? 0 : i * staggerMs);
          if (delay <= 0) launch();
          else host.scheduleAction(delay, launch);
        }
      }

      if (shieldWindupMs === 0) {
        host.emitSkillCast(spec.id, Math.cos(baseAngle), Math.sin(baseAngle), !slot.isBasic);
        if (spec.sound) host.emitSfx(spec.sound, skillCastVolume(spec.sound, 0.4));
      }
      return true;
    }

    case SkillType.Multi: {
      const reach = directSkillReach(spec, host, range, eff.reachFactor);
      // 聖靈召喚神祇「靈魂充能」：取目標數時一併帶入充能，並在同一施放清空（原作 bonusTargets(fire)）。
      const soulCharge = spec.id === 'soul_strike' && host.deityCombatRules !== false && host.takeSoulCharge
        ? host.takeSoulCharge() : 0;
      const totalTargets = skillPrimaryCount(spec, eff.countBonus + multiTargetBonus) + soulCharge;
      const burst = skillBurstCount(spec, upgrades?.rank ?? slot.level);
      const pool = targetOverride ? [targetOverride] : spec.target === 'random'
        ? host.findRandomEnemies(totalTargets, reach)
        : host.findNearestEnemies(totalTargets, reach);
      if (pool.length === 0) return false;

      const isElementBolt = ELEMENT_BOLT_SKILLS.has(spec.id);
      const originalBoltRules = isElementBolt && host.deadTargetMultiHitRules;
      const tracked = originalBoltRules ? pool.map((target) => host.trackEnemy?.(target.id)) : [];
      const holyLight = spec.id === 'holy_light';
      const delayMs = DELAYED_MULTI_SKILLS[spec.id];
      const flightMs = isElementBolt ? ELEMENT_BOLT_FLIGHT_MS
        : spec.id === 'soul_strike' ? SOUL_STRIKE_FLIGHT_MS : delayMs ?? 0;
      // 原作 kt 以每個已選目標的段序號安排出手。神聖之光保留既有目標排程。
      const groupedFlight = flightMs > 0 && !holyLight;
      const gapMs = isElementBolt ? ELEMENT_BOLT_BURST_GAP_MS : Math.round((spec.burstGap ?? 0.15) * 1000);
      const first = pool[0]!;
      const dx = first.x - host.playerX;
      const dy = first.y - host.playerY;
      const len = Math.hypot(dx, dy) || 1;

      const fireBolt = spec.id === 'firebolt';
      const coldBolt = spec.id === 'coldbolt';
      const lightningBolt = spec.id === 'lightning';
      // 雷擊術神祇的跳擊比例；舊續玩與舊重播不啟用。
      const chainFlag = hitFlags['chain'];
      const chainFraction = lightningBolt && host.deityCombatRules !== false && typeof chainFlag === 'number'
        ? chainFlag : 0;
      const castIndex = slot.casts;
      // 有獨立目標數加成時，敵人不足不把餘下的目標數轉成追加命中。
      const eachSelectedTarget = groupedFlight || targetOverride || multiTargetBonus !== 0;
      const strikeCount = (eachSelectedTarget ? pool.length : totalTargets) * burst;
      const lastTarget = pool[pool.length - 1]!;
      const lastImpactMs = flightMs + (groupedFlight ? (burst - 1) * gapMs : (strikeCount - 1) * gapMs)
        + (isElementBolt ? elementBoltTargetDelay(castIndex, lastTarget.id, pool.length - 1, pool.length) : 0);
      const numberSeries = burst > 1 || strikeCount > pool.length
        ? createDamageNumberSeries(host, lastImpactMs)
        : undefined;

      host.emitSkillCast(spec.id, dx / len, dy / len, true);
      // 原作雷擊聲在落地播放。新版把它當作出手聲，命中仍播放撞擊變體。
      if (spec.sound && !fireBolt && !coldBolt) {
        if (lightningBolt) host.emitSfx(spec.sound, skillCastVolume(spec.sound, 0.4), 3);
        else host.emitSfx(spec.sound, skillCastVolume(spec.sound, 0.45));
      }
      for (let i = 0; i < strikeCount; i++) {
        const targetIndex = Math.floor(i / burst) % pool.length;
        const target = pool[targetIndex]!;
        /** 先播放這一發的飛行或落下動畫，等抵達才結算。 */
        const strike = (): void => {
          const launchTarget = flightMs > 0 && host.findEnemyById ? host.findEnemyById(target.id) : target;
          let aim = launchTarget ?? undefined;
          if (originalBoltRules) {
            const point = launchTarget ?? tracked[targetIndex]?.() ?? target;
            if (!launchTarget || (point.incomingBoltDamage ?? 0) >= point.hp) {
              aim = findNearestBoltReplacement(host, point, ELEMENT_BOLT_FALLBACK_RANGE, true)
                ?? (i % burst === 0 ? point : undefined);
            }
          } else if (!aim && isElementBolt) {
            aim = findBoltFallback(host, target, ELEMENT_BOLT_FALLBACK_RANGE, reach, host.playerX, host.playerY);
          }
          if (!aim) return;
          const releaseBolt = originalBoltRules ? host.reserveBoltDamage?.(aim.id, rawDamage * 0.9) : undefined;
          if (fireBolt) {
            // 依施放與發射序號輪替，避免消耗戰鬥亂數。
            const variant = (castIndex + i) % FIRE_BOLT_CAST_SOUNDS.length;
            host.emitSfx(FIRE_BOLT_CAST_SOUNDS[variant]!, skillCastVolume(FIRE_BOLT_CAST_SOUNDS[variant]!, 0.35), 4);
          } else if (coldBolt) {
            // 照原作每發輪替三種冰箭出手聲，不消耗戰鬥亂數。
            const variant = (castIndex + i) % COLD_BOLT_CAST_SOUNDS.length;
            host.emitSfx(
              COLD_BOLT_CAST_SOUNDS[variant]!,
              skillCastVolume(COLD_BOLT_CAST_SOUNDS[variant]!, COLD_BOLT_CAST_VOLUME),
              4,
            );
          }
          if (flightMs > 0) {
            const launchFx = lightningBolt ? 'fx_lightning_cloud'
              : holyLight || spec.id === 'falling_star' || spec.id === 'esma' ? `fx_${spec.id}_cast` : `fx_${spec.id}`;
            host.emitFx(aim.x, aim.y, holyLight ? (spec.splash ?? 80) : 40, launchFx, flightMs);
          }

          /** 落點使用仍可命中的目標。元素箭可在抵達時改打落點附近的活敵。 */
          const impact = (): void => {
            releaseBolt?.();
            const current = flightMs > 0 && host.findEnemyById ? host.findEnemyById(aim.id) : aim;
            let hit = current ?? undefined;
            if (!hit && originalBoltRules) {
              hit = findNearestBoltReplacement(host, aim, ELEMENT_BOLT_IMPACT_FALLBACK_RANGE, false);
            } else if (!hit && lightningBolt) {
              hit = findBoltFallback(host, aim, ELEMENT_BOLT_IMPACT_FALLBACK_RANGE, reach, host.playerX, host.playerY);
            }
            if (!hit) return;
            if (lightningBolt) host.emitFx(hit.x, hit.y, 40, 'fx_lightning', 300);
            host.dealDirectDamage({
              targetId: hit.id,
              rawDamage,
              ...(numberSeries && { numberSeries }),
              skillId: spec.id,
              isBasic: false,
              element: spec.element,
              hitFlags,
              fromX: host.playerX,
              fromY: host.playerY,
            });
            // 雷擊術神祇「連鎖閃電」：主雷命中後向附近敵人跳擊，跳擊不再觸發連鎖。
            if (lightningBolt && chainFraction > 0) {
              chainLightning(host, {
                from: { x: hit.x, y: hit.y },
                rawDamage,
                element: spec.element,
                skillId: spec.id,
                hitFlags,
                fraction: chainFraction,
                visited: new Set([hit.id]),
              });
            }
            if (flightMs === 0 || holyLight || spec.id === 'falling_star') host.emitFx(hit.x, hit.y, 40, `fx_${spec.id}`, 300);
            if (spec.id === 'holy_light' && deityRank > 0) {
              scheduleJudex(host, {
                x: hit.x, y: hit.y, radius: (spec.splash ?? 80) * host.stats.areaMult * eff.areaFactor,
                skillId: spec.id, rawDamage, element: spec.element,
              }, deityRank);
            }
          };
          if (flightMs > 0) host.scheduleAction(flightMs, impact);
          else impact();
        };
        const targetDelay = isElementBolt ? elementBoltTargetDelay(castIndex, target.id, targetIndex, pool.length) : 0;
        const delay = targetDelay + (groupedFlight ? i % burst : i) * gapMs;
        if (delay <= 0) strike();
        else host.scheduleAction(delay, strike);
      }

      return true;
    }

    case SkillType.Zone: {
      const zone = planSkillZone(spec, host, eff, groundCast?.area);
      if (!zone) return false;
      const { target, radius: zoneRadius, zoneCount } = zone;
      const durationMs = Math.round((duration ?? 6) * 1000 * eff.durationFactor);
      const tickMs = Math.max(200, Math.round((spec.tick ?? 0.5) * 1000));
      const zoneFlags = mergeSkillHitFlags(hitFlags, reg?.zoneSlow ? { slow: 0.25, slowTime: 1 } : undefined);

      for (let i = 0; i < zoneCount; i++) {
        const point = skillZoneCenter(spec.id, host, target, zoneRadius, zoneCount, i, groundCast?.origin);
        host.spawnZone({
          skillId: spec.id,
          kind: spec.id === 'fire_wall' ? 'wall' : 'ground',
          x: point.x,
          y: point.y,
          radius: zoneRadius,
          ttlMs: durationMs,
          tickMs,
          rawDamagePerTick: rawDamage,
          element: spec.element,
          fx: `fx_${spec.id}`,
          hitFlags: zoneFlags,
          wallSpin: spec.id === 'fire_wall' && deityRank > 0
            ? { x: target.x, y: target.y, speed: Math.PI / 4 }
            : undefined,
        });
      }

      host.emitSkillCast(spec.id, host.facingX, host.facingY, true);
      if (spec.sound) host.emitSfx(spec.sound, skillCastVolume(spec.sound, 0.45));
      return true;
    }

    case SkillType.Orbit: {
      const isSight = spec.id === 'sight';
      const orbCount = skillPrimaryCount(spec, eff.countBonus);
      const orbitRadius = (radius ?? 90) * host.stats.areaMult * eff.areaFactor;
      const durationMs = Math.round((duration ?? 8) * 1000 * eff.durationFactor);
      const tickMs = Math.max(200, Math.round((spec.tick ?? 0.45) * 1000));
      const orbitSpeed = (spec.speed ?? 2.8) * (1 + eff.speedBonus);

      for (let i = 0; i < orbCount; i++) {
        const angle = (i / orbCount) * Math.PI * 2;
        host.spawnZone({
          skillId: spec.id,
          kind: 'orbit',
          x: host.playerX + Math.cos(angle) * orbitRadius,
          y: host.playerY + Math.sin(angle) * orbitRadius,
          radius: 32 * host.stats.areaMult * eff.areaFactor,
          ttlMs: durationMs,
          tickMs,
          rawDamagePerTick: rawDamage,
          element: spec.element,
          fx: `fx_${spec.id}`,
          hitFlags,
          orbitAngle: angle,
          orbitRadius,
          orbitSpeed,
          sightPulse: isSight && deityRank > 0
            ? { radius: MAGE_DEITY.sightPulseRadiusMeters * 60 * host.stats.areaMult, damage: rawDamage * deityScale('sight', deityRank) }
            : undefined,
        });
      }

      host.emitSkillCast(spec.id, host.facingX, host.facingY, true);
      if (spec.sound) {
        host.emitSfx(spec.sound, skillCastVolume(spec.sound, isSight ? 0.35 : 0.45), isSight ? 2 : undefined);
      }
      return true;
    }
  }
}

/** 原作 nk.onPlayerHit：回擊攻擊者，再打擊玩家周圍的其他敵人。 */
export function counterPlayerHit(slot: RuntimeSkillSlot, attacker: SkillTargetRef, host: SkillExecutionHost): void {
  if (slot.id !== 'counter_kick' || slot.cooldownMs > 0) return;
  const spec = ACTIVE_SKILL_SPECS[slot.id]!;
  const eff = computeEffectiveSkillMod(slot, spec, host.stats, host.derived, host.easyMode);
  const radius = (spec.radius ?? 90) * host.stats.areaMult * eff.areaFactor;
  const rawDamage = spec.dmgBase * eff.dmgFactor;
  startSkillCooldown(slot, spec, host);
  host.emitSkillCast(spec.id, host.facingX, host.facingY, true);
  host.emitFx(host.playerX, host.playerY, radius, 'fx_counter_kick', 450);
  if (spec.sound) host.emitSfx(spec.sound, skillCastVolume(spec.sound));

  const hit = (target: SkillTargetRef, damage: number, hitFlags: SkillHitFlags): void => {
    host.dealDirectDamage({
      targetId: target.id,
      rawDamage: damage,
      skillId: spec.id,
      isBasic: false,
      element: spec.element,
      hitFlags,
      fromX: host.playerX,
      fromY: host.playerY,
    });
  };
  hit(attacker, rawDamage * 1.5, { knock: 260, ...spec.hit });
  for (const enemy of host.findEnemiesInRadius(host.playerX, host.playerY, radius)) {
    if (enemy.id !== attacker.id) hit(enemy, rawDamage, { knock: 180 });
  }
}

/**
 * 推進單一技能槽位計時（含冷卻、詠唱、雙重施法回音與 ha.cast 鉤子回調）。
 * 對齊 bundle `Weapon.step(dt, game)` 與 `Weapon.release`。
 */
export function tickSkillSlot(
  slot: RuntimeSkillSlot,
  dtMs: number,
  host: SkillExecutionHost,
): void {
  const spec = ACTIVE_SKILL_SPECS[slot.id];
  if (!spec) return;
  if (spec.id === 'counter_kick') {
    slot.cooldownMs = Math.max(0, slot.cooldownMs - dtMs);
    return;
  }

  if (slot.echoes?.length) tickSkillEchoes(slot, dtMs, host);
  if (slot.echoDelayMs > 0) {
    slot.echoDelayMs -= dtMs;
    if (slot.echoDelayMs <= 0) {
      slot.echoDelayMs = 0;
      const groundCast = slot.echoGroundCast;
      slot.echoGroundCast = undefined;
      executeActiveSkill(slot, host, { x: slot.echoAimX, y: slot.echoAimY }, undefined, groundCast);
    }
  }

  if (slot.castingMs > 0) {
    if (slot.groundCast === undefined) {
      // 舊金字塔存檔只有詠唱時間。首次推進時固定一次復原後的範圍。
      const area = readCastingArea(slot, spec, host);
      slot.groundCast = area ? { origin: { x: host.playerX, y: host.playerY }, area } : null;
    }
    slot.castingMs -= dtMs;
    if (slot.castingMs <= 0) {
      slot.castingMs = 0;
      slot.castingTotalMs = 0;
      const groundCast = slot.groundCast ?? undefined;
      slot.groundCast = undefined;
      releaseSkill(slot, spec, host, groundCast);
    }
    return;
  }

  slot.cooldownMs -= dtMs;
  const atAttackCap = host.overflowRules && slot.isBasic && slot.maxCooldownMs === BASIC_ATTACK_CAP_MS;
  if (slot.cooldownMs > (atAttackCap ? 1e-6 : 0)) return;

  const castSec = castTimeSeconds(skillBaseCastTime(spec), spec.castKind, host.stats.dex, host.stats.castHaste);
  if (castSec > 0.02) {
    const range = castCheckReach(slot, spec, host);
    if (spec.type !== SkillType.Buff && !host.findNearestEnemy(range)) {
      slot.cooldownMs = 150;
      return;
    }
    const area = readCastingArea(slot, spec, host);
    if (area === null) {
      slot.cooldownMs = 150;
      return;
    }
    slot.castingTotalMs = Math.round(castSec * 1000);
    slot.castingMs = slot.castingTotalMs;
    slot.groundCast = area ? { origin: { x: host.playerX, y: host.playerY }, area } : null;
    // 原作 Weapon.beginCast 的起始聲。音量採用本批指定的 0.35。
    host.emitSfx('ef_beginspell', skillCastVolume('ef_beginspell', 0.35), 2);
    return;
  }

  releaseSkill(slot, spec, host);
}

/** 單體、投射物與多目標的詠唱前檢查和實際選取共用射程。 */
function directSkillReach(
  spec: ActiveSkillSpec, host: SkillExecutionHost, range: number | undefined, reachFactor: number,
): number {
  if (spec.type === SkillType.Single) {
    return (range ?? (spec.tags.includes(SkillTag.Melee) ? 130 : 320)) * host.stats.reachMult * reachFactor;
  }
  return (range ?? 420) * reachFactor;
}

/** 敵人須在直接攻擊可鎖定的距離內才會開始詠唱。 */
function castCheckReach(slot: RuntimeSkillSlot, spec: ActiveSkillSpec, host: SkillExecutionHost): number {
  if (spec.type !== SkillType.Single && spec.type !== SkillType.Projectile && spec.type !== SkillType.Multi) {
    return initialCastReach(spec) * 1.2;
  }
  const range = skillLevelValue(spec.id, 'range', 1) ?? spec.range;
  const up = host.sharedSkillUpgrades?.(slot)?.up;
  const { reachFactor } = computeEffectiveSkillMod(slot, spec, host.stats, host.derived, host.easyMode, up);
  return directSkillReach(spec, host, range, reachFactor);
}

/** 詠唱前以目標距離判斷。落點至命中範圍的半徑只用於命中。 */
function initialCastReach(spec: ActiveSkillSpec): number {
  const range = skillLevelValue(spec.id, 'range', 1) ?? spec.range;
  if (range !== undefined) return range;
  if (spec.type === SkillType.Zone && spec.id !== 'signum_crucis') return 340;
  if (spec.type === SkillType.Aoe && (spec.tags.includes(SkillTag.Ground) || spec.tags.includes(SkillTag.RangedStrike))) return 360;
  return skillLevelValue(spec.id, 'radius', 1) ?? spec.radius ?? 400;
}

/** 原作 Mn.finalCastTime 在技能第 1 級的 Tp 數值。 */
function skillBaseCastTime(spec: ActiveSkillSpec): number {
  switch (spec.id) {
    case 'fire_wall': return 2;
    case 'thunderstorm':
    case 'soul_strike':
    case 'aqua_benedicta': return 1;
    case 'decrease_agi': return 1.5;
    default: return spec.castTime;
  }
}

/** 結算此次施放，並讓觸發的回音保留同一地面落點。 */
function releaseSkill(
  slot: RuntimeSkillSlot,
  spec: ActiveSkillSpec,
  host: SkillExecutionHost,
  groundCast?: SkillGroundCast,
): void {
  const attack = readAttackSpeed(slot, spec, host);
  const damageMultiplier = attack?.damageMultiplier ?? 1;
  const castHost = damageMultiplier > 1 ? withSkillHitContext(host, { attackMultiplier: damageMultiplier }) : host;
  const fired = executeActiveSkill(slot, castHost, undefined, undefined, groundCast);
  if (!fired) {
    slot.cooldownMs = 150;
    return;
  }

  slot.casts += 1;
  host.onSkillCastComplete?.(spec.id);

  startSkillCooldown(slot, spec, host, attack);

  if (usesMarketCry(slot, spec)) host.spendBuff?.('marketCry');

  if (!canEcho(spec)) return;
  const windWalk = !slot.isBasic && host.spendBuff?.('windWalk');
  const chance = host.stats.doubleChance;
  if (host.overflowRules) {
    const count = windWalk && chance <= 1 ? 1 : Math.max(windWalk ? 1 : 0, rollOverflow(chance, host.rng(), 3));
    scheduleSkillEchoes(slot, host, count, groundCast);
    if (count === 2 || count === 3) host.emitMultiCast?.(count === 2 ? 3 : 4);
  } else if (windWalk || host.rng() < chance) {
    slot.echoDelayMs = Math.round(DOUBLE_CAST_ECHO_DELAY_SEC * 1000);
    slot.echoAimX = host.aimX;
    slot.echoAimY = host.aimY;
    slot.echoGroundCast = groundCast;
  }
}

/** 以到期順序保存每次施放的回音。相同到期時間保留施放先後。 */
function scheduleSkillEchoes(
  slot: RuntimeSkillSlot, host: SkillExecutionHost, count: number, groundCast?: SkillGroundCast,
): void {
  if (count === 0) return;
  const echoes = (slot.echoes ??= []);
  for (const copyIndex of [1, 2, 3] as const) {
    if (copyIndex > count) break;
    const remainingMs = copyIndex * DOUBLE_CAST_ECHO_DELAY_SEC * 1000;
    echoes.push({ remainingMs, aimX: host.aimX, aimY: host.aimY, groundCast, copyIndex });
  }
  echoes.sort((a, b) => a.remainingMs - b.remainingMs);
}

/** 到期的回音直接執行技能，不重新啟動冷卻或排回音。 */
function tickSkillEchoes(slot: RuntimeSkillSlot, dtMs: number, host: SkillExecutionHost): void {
  const echoes = slot.echoes!;
  for (const echo of echoes) echo.remainingMs -= dtMs;
  while (echoes[0] && echoes[0].remainingMs <= 1e-6) {
    const { aimX, aimY, groundCast, copyIndex } = echoes.shift()!;
    const echoHost = copyIndex === 1
      ? { ...host, consumeSelfHp: undefined }
      : withSkillHitContext(host, { extraEcho: true });
    executeActiveSkill(slot, echoHost, { x: aimX, y: aimY }, undefined, groundCast);
  }
}

/** 保留發動時的倍率和來源，即使命中發生在之後的模擬步。 */
function withSkillHitContext(host: SkillExecutionHost, hitContext: SkillHitContext): SkillExecutionHost {
  return {
    ...host,
    skillHitContext: { ...host.skillHitContext, ...hitContext },
    ...(hitContext.extraEcho && {
      consumeSelfHp: undefined, freeDeityCast: undefined, castFrostDiverBolt: undefined,
    }),
    dealDirectDamage: (hit) => host.dealDirectDamage({
      ...hit, ...((hitContext.extraEcho || (hit.isBasic && !hit.part)) && { hitContext }),
    }),
    spawnProjectile: (projectile) => host.spawnProjectile({
      ...projectile, ...((hitContext.extraEcho || projectile.isBasic) && { hitContext: { ...projectile.hitContext, ...hitContext } }),
    }),
    spawnZone: (zone) => host.spawnZone({ ...zone, ...(hitContext.extraEcho && { hitContext }) }),
  };
}

function usesMarketCry(slot: RuntimeSkillSlot, spec: ActiveSkillSpec): boolean {
  return !slot.isBasic && spec.type !== SkillType.Buff && spec.type !== SkillType.Orbit && spec.id !== 'zeny_rain';
}

/** 受攻速上限約束時保留固定步跨過到期點的零頭。 */
function startSkillCooldown(
  slot: RuntimeSkillSlot, spec: ActiveSkillSpec, host: SkillExecutionHost, attack?: ReturnType<typeof readAttackSpeed>,
): void {
  const cdMs = (attack?.cooldownMs ?? computeSkillCooldownMs(
    slot,
    spec,
    host.stats,
    host.derived,
    host.buffs,
    host.easyMode,
    host.sharedSkillUpgrades?.(slot).up,
  )) + (host.extraSkillCooldownMs?.(spec.id) ?? 0);
  slot.maxCooldownMs = cdMs;
  slot.cooldownMs = cdMs + (attack?.capped ? Math.min(0, slot.cooldownMs) : 0);
}
