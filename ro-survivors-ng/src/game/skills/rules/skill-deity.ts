/**
 * 局內技能進化系統（Deity，對應 `soul_linker-JI7_ZzFw.js` `D0`/`JJ`/`dM`/`aT` 與 `main-B5fPZH1M.js` `syncSkillDeity`/`chooseSkillDeity`）。
 * 純 TypeScript，零 Angular / Three.js / DOM 依賴。
 */

import { ACTIVE_SKILL_SPECS } from '../skill-specs.catalog';
import { deityScale, MAGE_DEITY } from '../deity-values.constants';
import { SkillType, type SkillUpgradeAspect } from '../skill.constants';
import type { ActiveSkillSpec, SkillHitFlags } from '../skill-specs.schema';

/** 原作 `D0 = { level: 20, every: 10 }`（`soul_linker-JI7_ZzFw.js` `@2566656`）。 */
export const SKILL_DEITY_RULE = {
  level: 20,
  every: 10,
} as const;

/** 原作 `JJ(level)` / `WE(level)`：Lv 20 為 1 階，之後每 +10 級升 1 階。 */
export function skillDeityRankForLevel(level: number): number {
  const lv = Math.trunc(level);
  if (lv < SKILL_DEITY_RULE.level) return 0;
  return 1 + Math.floor((lv - SKILL_DEITY_RULE.level) / SKILL_DEITY_RULE.every);
}

/** 單一技能在指定 Deity 階級下的數值修飾與命中旗標（對齊 `kp.deityMod(e)`）。 */
export interface SkillDeityMod {
  readonly mod: Readonly<Partial<Record<SkillUpgradeAspect, number>>>;
  readonly hit: SkillHitFlags;
}

/** 奇數階先增加一次，後續每兩階再增加一次。 */
function addHalfCeil(rank: number): number {
  return Math.ceil(rank / 2);
}

/** 從第一階起增加目標，之後每三階再增加一個。 */
function addTargetStep(rank: number): number {
  return 1 + Math.floor((rank - 1) / 3);
}

/** 依元素增加原型規則使用的命中效果。 */
function applyElementHit(element: string, rank: number, hit: Record<string, number | boolean | string | undefined>): void {
  switch (element) {
    case 'fire':
      hit['burn'] = (Number(hit['burn'] ?? 0)) + 0.25 + 0.03 * rank;
      break;
    case 'water':
      hit['freezeChance'] = (Number(hit['freezeChance'] ?? 0)) + 0.1 + 0.01 * rank;
      hit['freeze'] = Math.max(Number(hit['freeze'] ?? 0), 1.5);
      break;
    case 'wind':
      hit['stunChance'] = (Number(hit['stunChance'] ?? 0)) + 0.1 + 0.01 * rank;
      hit['stun'] = Math.max(Number(hit['stun'] ?? 0), 1);
      break;
    case 'ghost':
    case 'holy':
      hit['mark'] = Math.max(Number(hit['mark'] ?? 0), 0.15 + 0.02 * rank);
      hit['markTime'] = 4;
      break;
    default:
      hit['bleed'] = (Number(hit['bleed'] ?? 0)) + 0.2 + 0.02 * rank;
      break;
  }
}

/**
 * 依原作 `dM(weapon)` 計算指定技能在 Deity `rank` 階的完整增幅（`soul_linker-JI7_ZzFw.js` `@2589032`）。
 */
export function computeSkillDeityMod(skillId: string, rank: number): SkillDeityMod | null {
  if (rank <= 0) return null;
  const spec = ACTIVE_SKILL_SPECS[skillId];
  if (!spec) return null;

  // 普通攻擊（`atk_*`）使用 `T7`（時間疊加增益，由常駐節奏套用）
  if (skillId.startsWith('atk_')) {
    const step = deityScale('basic', rank);
    return { mod: { dmg: step, cd: step }, hit: {} };
  }

  const mod: Record<SkillUpgradeAspect, number> = {
    dmg: 0,
    cd: 0,
    area: 0,
    reach: 0,
    count: 0,
    targets: 0,
    pierce: 0,
    speed: 0,
    duration: 0,
    effect: 0,
  };
  const hit: Record<string, number | boolean | string | undefined> = {};

  if (!applyJobSkillDeity(skillId, rank, mod, hit)) {
    applyArchetypeDeity(spec, rank, mod, hit);
  }

  return { mod, hit };
}

/** 套用各職業具名技能的神祇規則。無專屬規則時由技能原型處理。 */
function applyJobSkillDeity(
  skillId: string,
  rank: number,
  mod: Record<SkillUpgradeAspect, number>,
  hit: Record<string, number | boolean | string | undefined>,
): boolean {
  switch (skillId) {
    // 共用數值。
    case 'arrow_shower':
    case 'arrow_rain':
    case 'holy_light':
      mod.dmg += 0.15 * rank;
      mod.area += 0.1 + 0.02 * rank;
      return true;
    case 'aqua_benedicta':
    case 'sand_attack':
    case 'poison_bomb':
      mod.dmg += 0.15 * rank;
      mod.area += 0.1 + 0.02 * rank;
      return true;
    case 'double_strafe':
    case 'retreat':
    case 'arcane_shot':
    case 'throw_stone':
    case 'cart_revolution':
      mod.dmg += 0.15 * rank;
      return true;

    // 劍士。
    case 'bash':
      mod.dmg += 0.2 * rank;
      mod.targets += addTargetStep(rank);
      return true;
    case 'magnum':
      mod.dmg += 0.15 * rank;
      mod.area += 0.12 + 0.03 * rank;
      return true;
    case 'shield_bash':
      mod.dmg += 0.1 * rank;
      mod.speed += 1;
      return true;
    case 'provoke':
      mod.cd += 0.1 * rank;
      mod.area += 0.12 + 0.03 * rank;
      return true;
    case 'endure':
      mod.cd += 0.12 * rank;
      return true;
    case 'hp_recovery':
      mod.cd += 0.12 * rank;
      mod.duration += 0.25 + 0.25 * rank;
      return true;
    case 'demoralizing_shout':
      mod.area += 0.12 + 0.03 * rank;
      mod.cd += 0.1 * rank;
      return true;
    case 'sword_dance':
      mod.dmg += 0.15 * rank;
      mod.area += 0.15 + 0.03 * rank;
      return true;

    // 法師。
    case 'firebolt':
      mod.dmg += 0.15 * rank;
      return true;
    case 'coldbolt':
      mod.dmg += 0.15 * rank;
      hit['deepFreezeChance'] = Math.max(Number(hit['deepFreezeChance'] ?? 0), deityScale('coldbolt', rank));
      return true;
    case 'lightning':
      mod.dmg += 0.15 * rank;
      hit['chain'] = deityScale('lightning', rank);
      return true;
    case 'soul_strike':
      mod.dmg += 0.15 * rank;
      hit['soulCharge'] = 1;
      return true;
    case 'napalm':
      mod.area += 0.1 + 0.02 * rank;
      mod.count += MAGE_DEITY.napalmExtraHits;
      hit['mark'] = Math.max(Number(hit['mark'] ?? 0), deityScale('napalm', rank));
      hit['markTime'] = MAGE_DEITY.napalmMarkSeconds;
      return true;
    case 'fire_wall':
      mod.duration += 0.2 + 0.05 * rank;
      return true;
    case 'frost_diver':
      hit['freeze'] = Number(hit['freeze'] ?? 0) + MAGE_DEITY.frostDiverFreezeSeconds;
      return true;
    case 'sight':
      mod.count += addHalfCeil(rank);
      return true;
    case 'thunderstorm':
      mod.area += 0.1 + 0.02 * rank;
      return true;

    // 弓箭手。
    case 'concentration':
      return true;
    case 'arrow_repel':
      mod.dmg += 0.15 * rank;
      mod.area += 0.1 + 0.02 * rank;
      hit['vortex'] = 1.5 + 0.1 * (rank - 1);
      return true;

    // 服事。
    case 'heal':
      mod.dmg += 0.15 * rank;
      return true;
    case 'decrease_agi':
      mod.cd += 0.1 * rank;
      mod.area += 0.15 + 0.03 * rank;
      return true;
    case 'blessing':
      mod.cd += 0.12 * rank;
      mod.duration += 0.25 + 0.25 * rank;
      return true;
    case 'holy_smite':
      mod.dmg += 0.2 * rank;
      return true;
    case 'signum_crucis':
      mod.dmg += 0.15 * rank;
      mod.duration += 0.2 + 0.05 * rank;
      return true;
    case 'ruwach':
      mod.dmg += 0.15 * rank;
      mod.count += addHalfCeil(rank);
      return true;

    // 盜賊。
    case 'fan_of_knives':
      mod.dmg += 0.15 * rank;
      mod.count += addHalfCeil(rank);
      return true;
    case 'hiding':
      mod.cd += 0.12 * rank;
      mod.duration += 0.25 + 0.25 * rank;
      return true;
    case 'shadowstep':
      mod.cd += 0.1 * rank;
      mod.duration += 0.2 + 0.05 * rank;
      return true;

    // 商人。
    case 'zeny_rain':
      return true;
    case 'cart_rush':
      mod.dmg += 0.15 * rank;
      mod.reach += 0.2;
      return true;
    case 'vending':
      mod.dmg += 0.15 * rank;
      mod.duration += 0.15 + 0.05 * rank;
      return true;
    case 'crazy_uproar':
      mod.cd += 0.12 * rank;
      return true;
    case 'enlarge_weight':
      mod.cd += 0.12 * rank;
      mod.duration += 0.25;
      return true;

    default:
      return false;
  }
}

/** 依技能原型與屬性套用預設的神祇增幅。 */
function applyArchetypeDeity(
  spec: ActiveSkillSpec,
  rank: number,
  mod: Record<SkillUpgradeAspect, number>,
  hit: Record<string, number | boolean | string | undefined>,
): void {
  switch (spec.type) {
    case SkillType.Single:
      mod.dmg += 0.2 * rank;
      if (spec.element === 'neutral') hit['bleed'] = Number(hit['bleed'] ?? 0) + 0.2 + 0.02 * rank;
      else applyElementHit(spec.element, rank, hit);
      break;
    case SkillType.Multi:
      mod.dmg += 0.15 * rank;
      mod.count += addHalfCeil(rank);
      applyElementHit(spec.element, rank, hit);
      break;
    case SkillType.Projectile:
      mod.dmg += 0.15 * rank;
      mod.count += addHalfCeil(rank);
      mod.pierce += 0.1;
      break;
    case SkillType.Aoe:
      mod.dmg += 0.15 * rank;
      mod.area += 0.15 + 0.03 * rank;
      applyElementHit(spec.element, rank, hit);
      break;
    case SkillType.Zone:
      mod.dmg += 0.15 * rank;
      mod.duration += 0.2 + 0.05 * rank;
      mod.area += 0.1 + 0.02 * rank;
      applyElementHit(spec.element, rank, hit);
      break;
    case SkillType.Orbit:
      mod.dmg += 0.15 * rank;
      mod.count += addHalfCeil(rank);
      mod.speed += 0.1 * rank;
      applyElementHit(spec.element, rank, hit);
      break;
    case SkillType.Control:
      mod.cd += 0.1 * rank;
      mod.area += 0.2 + 0.05 * rank;
      applyElementHit('ghost', rank, hit);
      break;
    default:
      mod.cd += 0.12 * rank;
      mod.duration += 0.25 + 0.25 * rank;
      break;
  }
}
