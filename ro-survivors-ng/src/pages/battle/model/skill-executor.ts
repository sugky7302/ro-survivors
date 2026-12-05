/**
 * 全 199 技能執行與升級引擎（168 主動／普攻＋31 被動）。
 * 涵蓋全部 8 種主動技能原型（single、aoe、control、projectile、buff、multi、zone、orbit）
 * 與所有客製化施放技能（增益、治療、護盾、地面陣、環繞、衝鋒、傳送背刺等）。
 * 零 Angular / Three.js / DOM 依賴。
 */

import {
  DIMINISH_AREA_RUN,
  DIMINISH_SKILL_MODS,
  DOUBLE_CAST_ECHO_DELAY_SEC,
  RARITY_UPGRADE_MULTS,
  UPGRADE_ASPECT_SPECS,
  castTimeSeconds,
  createEmptySkillMod,
  diminishCurve,
  hasteFactor,
  integerAspectGain,
} from './battle-constants';
import type {
  BattlePlayerStats,
  BattleSkillModDelta,
  BattleSkillSlotState,
  BattleSkillUpgradeEntry,
} from './battle-state';
import {
  type ActiveBuffSnapshot,
  computeSkillPower,
} from './damage-pipeline';
import {
  ACTIVE_SKILL_SPECS,
  PASSIVE_SKILL_SPECS,
  type ActiveSkillSpec,
  type SkillHitFlags,
} from './data/skill-specs.data';
import { type BattleDerivedPower, addSkillMod } from './player-init';

/** 內部可變主動技能槽位執行期資料 */
export interface RuntimeSkillSlot {
  readonly id: string;
  readonly isBasic: boolean;
  level: number;
  cooldownMs: number;
  maxCooldownMs: number;
  castingMs: number;
  castingTotalMs: number;
  echoDelayMs: number;
  echoAimX: number;
  echoAimY: number;
  mods: BattleSkillModDelta;
  history: BattleSkillUpgradeEntry[];
  casts: number;
}

/** 供技能執行器讀取的精簡怪物目標描述 */
export interface SkillTargetRef {
  readonly id: number;
  readonly defId: string;
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly hp: number;
  readonly maxHp: number;
  readonly isBoss: boolean;
  readonly dead: boolean;
}

/** 技能施放時回調給主模擬器的純動作介面（解耦實作，方便單測） */
export interface SkillExecutionHost {
  readonly playerX: number;
  readonly playerY: number;
  readonly playerHp: number;
  readonly playerMaxHp: number;
  readonly facingX: number;
  readonly facingY: number;
  readonly aimX: number;
  readonly aimY: number;
  readonly stats: BattlePlayerStats;
  readonly derived: BattleDerivedPower;
  readonly buffs: ActiveBuffSnapshot;
  readonly easyMode: boolean;
  readonly rng: () => number;

  findNearestEnemy(maxRange: number): SkillTargetRef | null;
  findNearestEnemies(count: number, maxRange: number): SkillTargetRef[];
  findEnemiesInRadius(x: number, y: number, radius: number): SkillTargetRef[];
  findRandomEnemies(count: number, maxRange: number): SkillTargetRef[];

  dealDirectDamage(params: {
    readonly targetId: number;
    readonly rawDamage: number;
    readonly skillId: string;
    readonly isBasic: boolean;
    readonly element: string;
    readonly hitFlags?: SkillHitFlags;
    readonly fromX: number;
    readonly fromY: number;
  }): void;

  spawnProjectile(params: {
    readonly skillId: string;
    readonly isBasic: boolean;
    readonly x: number;
    readonly y: number;
    readonly vx: number;
    readonly vy: number;
    readonly radius: number;
    readonly ttlMs: number;
    readonly pierce: number;
    readonly rawDamage: number;
    readonly element: string;
    readonly fx: string;
    readonly hitFlags?: SkillHitFlags;
    readonly returning?: boolean;
  }): void;

  spawnZone(params: {
    readonly skillId: string;
    readonly kind: 'aoe' | 'ground' | 'aura' | 'orbit' | 'totem' | 'wall';
    readonly x: number;
    readonly y: number;
    readonly radius: number;
    readonly ttlMs: number;
    readonly tickMs: number;
    readonly rawDamagePerTick: number;
    readonly healPerTick?: number;
    readonly element: string;
    readonly fx: string;
    readonly hitFlags?: SkillHitFlags;
    readonly orbitAngle?: number;
    readonly orbitRadius?: number;
    readonly orbitSpeed?: number;
  }): void;

  applyBuff(id: string, value: number, durationMs: number, stacks?: number): void;
  healPlayer(amount: number): void;
  grantShield(amount: number): void;
  emitSkillCast(skillId: string, dirX: number, dirY: number, isCast: boolean): void;
  emitFx(x: number, y: number, radius: number, fx: string, durationMs?: number): void;
  emitSfx(sound: string, volume?: number): void;
  scheduleAction(delayMs: number, fn: () => void): void;
}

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
    cooldownMs: isBasic ? 150 : 400, // 對齊 bundle `timer: 0.4`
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
export function toPublicSkillSlot(slot: RuntimeSkillSlot): BattleSkillSlotState {
  return {
    id: slot.id,
    isBasic: slot.isBasic,
    level: slot.level,
    cooldownMs: Math.max(0, Math.round(slot.cooldownMs)),
    maxCooldownMs: Math.max(1, Math.round(slot.maxCooldownMs)),
    mods: { ...slot.mods },
    history: [...slot.history],
  };
}

/** 合併裝備／天賦／寶石修飾與局內升級修飾（對齊 `Weapon.mod`） */
export function computeEffectiveSkillMod(
  slot: RuntimeSkillSlot,
  spec: ActiveSkillSpec,
  stats: BattlePlayerStats,
  derived: BattleDerivedPower,
  easyMode: boolean,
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
} {
  const gearMod = stats.skillMods[slot.id] ?? createEmptySkillMod();
  const up = slot.mods;

  const upDmg = easyMode ? up.dmg : diminishCurve(up.dmg, DIMINISH_SKILL_MODS.dmg);
  const upCd = easyMode ? up.cd : diminishCurve(up.cd, DIMINISH_SKILL_MODS.cd);

  const power = computeSkillPower(spec, derived);
  const dmgFactor = (1 + gearMod.dmg + upDmg) * power * spec.dmgScale;
  const cdBonus = gearMod.cd + upCd;

  const areaRunTotal = stats.areaRun + up.area;
  const areaFactor =
    (1 + stats.areaBase + gearMod.area + diminishCurve(areaRunTotal, DIMINISH_AREA_RUN)) /
    Math.max(0.01, stats.areaMult);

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
  };
}

/** 計算技能最終冷卻（毫秒，對齊 `Weapon.finalCooldown`） */
export function computeSkillCooldownMs(
  slot: RuntimeSkillSlot,
  spec: ActiveSkillSpec,
  stats: BattlePlayerStats,
  derived: BattleDerivedPower,
  buffs: ActiveBuffSnapshot,
  easyMode: boolean,
): number {
  const eff = computeEffectiveSkillMod(slot, spec, stats, derived, easyMode);
  const totalHaste = stats.haste + eff.cdBonus + buffs.haste / 100 + buffs.adrenaline / 100;
  const cdSec = spec.cdBase * hasteFactor(totalHaste);
  return Math.max(120, Math.round(cdSec * 1000));
}

/** 取得技能某個自定義效果值（如 endure 減傷、heal 治療量、provoke 易傷） */
function getEffectVal(spec: ActiveSkillSpec, key: string, effectRank: number, fallback: number): number {
  const found = spec.effects?.find((e) => e.key === key);
  if (!found) return fallback;
  const raw = found.base + found.step * effectRank;
  return found.max !== undefined ? Math.min(found.max, raw) : raw;
}

/** 為已習得主動技能隨機骰出一筆合法升級（對齊 soul_linker `DU`） */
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

  const available = candidateAspects.filter((aspect) => {
    const rule = UPGRADE_ASPECT_SPECS[aspect];
    const current = slot.mods[aspect];
    return rule.max - current > 1e-9;
  });

  if (available.length === 0) return null;
  const chosen = available[Math.floor(rng() * available.length)] ?? 'dmg';
  const rule = UPGRADE_ASPECT_SPECS[chosen];
  const clampedRarity = Math.max(0, Math.min(RARITY_UPGRADE_MULTS.length - 1, rarity));
  const rarityMult = RARITY_UPGRADE_MULTS[clampedRarity] ?? 1;

  const rawAmount = rule.int
    ? integerAspectGain(clampedRarity)
    : chosen === 'pierce'
      ? rule.base * (clampedRarity + 1)
      : rule.base * rarityMult;

  const remaining = rule.max - slot.mods[chosen];
  const amount = Number(Math.min(rawAmount, remaining).toFixed(4));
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

/** 執行客製化增益／治療／護盾／特殊技能（對應 bundle `onFire`） */
function executeBuffOrSpecialSkill(
  slot: RuntimeSkillSlot,
  spec: ActiveSkillSpec,
  eff: ReturnType<typeof computeEffectiveSkillMod>,
  host: SkillExecutionHost,
): boolean {
  const durMs = (baseSec: number): number => Math.round(baseSec * 1000 * eff.durationFactor);

  switch (spec.id) {
    case 'endure': {
      if (host.findEnemiesInRadius(host.playerX, host.playerY, 240).length === 0) return false;
      const val = Math.min(0.5, getEffectVal(spec, 'reduction', eff.effectRank, 0.24));
      host.applyBuff('reduction', val, durMs(8));
      host.emitFx(host.playerX, host.playerY, 70, 'fx_endure', 600);
      host.emitSfx('ef_endure', 0.5);
      return true;
    }
    case 'hp_recovery': {
      if (host.playerHp >= host.playerMaxHp * 0.85) return false;
      const pctPerSec = getEffectVal(spec, 'heal', eff.effectRank, 0.01);
      host.applyBuff('regen', host.playerMaxHp * pctPerSec, durMs(8));
      host.emitFx(host.playerX, host.playerY, 60, 'fx_heal', 700);
      host.emitSfx('heal', 0.4);
      return true;
    }
    case 'heal': {
      const healAmount =
        getEffectVal(spec, 'heal', eff.effectRank, 13) *
        (1 + host.stats.int * 0.04) *
        eff.dmgFactor *
        0.5;
      const r = (spec.radius ?? 140) * host.stats.areaMult * eff.areaFactor;
      const undeadOrNear = host.findEnemiesInRadius(host.playerX, host.playerY, r);
      if (host.playerHp >= host.playerMaxHp && undeadOrNear.length === 0) return false;
      if (host.playerHp < host.playerMaxHp) {
        host.healPlayer(Math.max(10, Math.round(healAmount)));
      }
      for (const target of undeadOrNear) {
        host.dealDirectDamage({
          targetId: target.id,
          rawDamage: Math.max(8, healAmount),
          skillId: spec.id,
          isBasic: false,
          element: 'holy',
          hitFlags: { undeadMult: 2 },
          fromX: host.playerX,
          fromY: host.playerY,
        });
      }
      host.emitFx(host.playerX, host.playerY, r, 'fx_heal', 500);
      host.emitSfx('heal', 0.5);
      return true;
    }
    case 'potion_pitcher': {
      if (host.playerHp > host.playerMaxHp * 0.8) return false;
      host.healPlayer(Math.round(host.playerMaxHp * 0.25 * host.stats.potionMult));
      host.emitFx(host.playerX, host.playerY, 55, 'fx_heal', 500);
      host.emitSfx('heal', 0.5);
      return true;
    }
    case 'concentration': {
      if (!host.findNearestEnemy(500)) return false;
      const val = getEffectVal(spec, 'agiDex', eff.effectRank, 0.12);
      host.applyBuff('agiDex', val, durMs(10));
      host.emitFx(host.playerX, host.playerY, 70, 'str_concentration', 600);
      host.emitSfx('ac_concentration', 0.5);
      return true;
    }
    case 'blessing': {
      const dmg = getEffectVal(spec, 'dmg', eff.effectRank, 0.12);
      host.applyBuff('blessing', dmg, durMs(12));
      host.emitFx(host.playerX, host.playerY, 70, 'fx_blessing', 600);
      host.emitSfx('ef_blessing', 0.45);
      return true;
    }
    case 'hiding': {
      if (host.findEnemiesInRadius(host.playerX, host.playerY, 160).length === 0) return false;
      const dmg = getEffectVal(spec, 'dmg', eff.effectRank, 0.15);
      host.applyBuff('flee', 0.35, durMs(3));
      host.applyBuff('ambush', dmg, durMs(5));
      host.emitFx(host.playerX, host.playerY, 60, 'fx_smoke', 500);
      host.emitSfx('ef_hiding', 0.5);
      return true;
    }
    case 'shadowstep': {
      const near = host.findNearestEnemy(260);
      if (!near) return false;
      const stun = getEffectVal(spec, 'stun', eff.effectRank, 1.5);
      const flee = getEffectVal(spec, 'flee', eff.effectRank, 0.15);
      host.applyBuff('flee', flee, durMs(5));
      host.dealDirectDamage({
        targetId: near.id,
        rawDamage: 12 * eff.dmgFactor,
        skillId: spec.id,
        isBasic: false,
        element: spec.element,
        hitFlags: { stun },
        fromX: host.playerX,
        fromY: host.playerY,
      });
      host.emitFx(near.x, near.y, 55, 'fx_shadowstep', 450);
      return true;
    }
    case 'sprint': {
      if (!host.findNearestEnemy(450)) return false;
      const spd = getEffectVal(spec, 'speed', eff.effectRank, 0.35);
      host.applyBuff('speed', spd, durMs(5));
      host.emitFx(host.playerX, host.playerY, 55, 'str_dust', 500);
      host.emitSfx('ef_incagility', 0.45);
      return true;
    }
    case 'spear_quicken': {
      if (!host.findNearestEnemy(450)) return false;
      const haste = getEffectVal(spec, 'haste', eff.effectRank, 25);
      host.applyBuff('haste', haste, durMs(10));
      host.applyBuff('crit', 0.04, durMs(10));
      host.emitSfx('ac_concentration', 0.5);
      return true;
    }
    case 'auto_guard': {
      if (host.findEnemiesInRadius(host.playerX, host.playerY, 260).length === 0) return false;
      const block = getEffectVal(spec, 'block', eff.effectRank, 0.25);
      host.applyBuff('autoguard', block, durMs(12));
      host.emitSfx('ef_endure', 0.5);
      return true;
    }
    case 'safety_wall': {
      host.grantShield(Math.max(20, Math.round(host.playerMaxHp * 0.25 * eff.durationFactor)));
      host.emitFx(host.playerX, host.playerY, 75, 'fx_safety_wall', 700);
      host.emitSfx('ef_angelus', 0.45);
      return true;
    }
    case 'magnificat': {
      const haste = getEffectVal(spec, 'haste', eff.effectRank, 30);
      host.applyBuff('haste', haste, durMs(12));
      host.emitSfx('ef_blessing', 0.45);
      return true;
    }
    case 'impositio':
    case 'weapon_perfection':
    case 'crazy_uproar':
    case 'drum_battlefield': {
      if (!host.findNearestEnemy(450)) return false;
      host.applyBuff('damage', 0.18 + eff.effectRank * 0.03, durMs(12));
      host.emitFx(host.playerX, host.playerY, 75, 'fx_buff', 600);
      host.emitSfx('mc_loud', 0.45);
      return true;
    }
    case 'enlarge_weight': {
      host.applyBuff('brace', 0.4, durMs(8));
      for (const e of host.findEnemiesInRadius(host.playerX, host.playerY, 160)) {
        host.dealDirectDamage({
          targetId: e.id,
          rawDamage: 8 * eff.dmgFactor,
          skillId: spec.id,
          isBasic: false,
          element: 'neutral',
          hitFlags: { knock: 260 },
          fromX: host.playerX,
          fromY: host.playerY,
        });
      }
      host.emitSfx('ef_magnumbreak', 0.5);
      return true;
    }
    case 'fury': {
      if (!host.findNearestEnemy(450)) return false;
      host.applyBuff('crit', 0.2 + eff.effectRank * 0.03, durMs(12));
      host.applyBuff('damage', 0.15, durMs(12));
      return true;
    }
    case 'cloaking': {
      if (host.findEnemiesInRadius(host.playerX, host.playerY, 200).length === 0) return false;
      host.applyBuff('speed', 0.2, durMs(6));
      host.applyBuff('damage', 0.2, durMs(6));
      host.applyBuff('flee', 0.3, durMs(6));
      host.emitSfx('cloaking', 0.5);
      return true;
    }
    case 'siegfried':
    case 'chemical_protection': {
      if (host.findEnemiesInRadius(host.playerX, host.playerY, 320).length === 0) return false;
      host.applyBuff('reduction', 0.15 + eff.effectRank * 0.02, durMs(15));
      host.applyBuff('armor', 2, durMs(15));
      host.emitSfx('ef_angelus', 0.4);
      return true;
    }
    case 'enchant_poison': {
      if (!host.findNearestEnemy(420)) return false;
      host.applyBuff('damage', 0.12 + eff.effectRank * 0.02, durMs(12));
      host.emitSfx('ef_poisonattack', 0.5);
      return true;
    }
    case 'hindsight': {
      if (!host.findNearestEnemy(450)) return false;
      host.applyBuff('haste', 20 + eff.effectRank * 4, durMs(10));
      return true;
    }
    case 'union': {
      if (!host.findNearestEnemy(450)) return false;
      host.applyBuff('damage', 0.22 + eff.effectRank * 0.04, durMs(15));
      host.applyBuff('haste', 20, durMs(15));
      host.emitSfx('ef_angelus', 0.5);
      return true;
    }
    case 'kaizel': {
      if (!host.findNearestEnemy(450)) return false;
      host.applyBuff('kaizel', 1, durMs(30));
      host.emitSfx('ef_angelus', 0.4);
      return true;
    }
    case 'kaahi': {
      if (host.findEnemiesInRadius(host.playerX, host.playerY, 320).length === 0) return false;
      host.applyBuff('regen', host.playerMaxHp * 0.02, durMs(15));
      host.emitSfx('heal', 0.4);
      return true;
    }
    case 'kaupe': {
      if (host.findEnemiesInRadius(host.playerX, host.playerY, 260).length === 0) return false;
      host.applyBuff('kaupe', 1, durMs(20), 3);
      host.emitSfx('ef_hiding', 0.4);
      return true;
    }
    default: {
      // 通用 buff 退回處理：依第一個 effect 或給予基礎傷害增益
      const firstEff = spec.effects?.[0];
      if (firstEff) {
        const val = getEffectVal(spec, firstEff.key, eff.effectRank, 0.15);
        host.applyBuff(firstEff.key === 'dmg' ? 'damage' : firstEff.key, val, durMs(10));
      } else {
        host.applyBuff('damage', 0.15, durMs(10));
      }
      host.emitFx(host.playerX, host.playerY, 65, `fx_${spec.id}`, 500);
      return true;
    }
  }
}

/** 執行單一技能（涵蓋全部 8 種原型：single / aoe / control / projectile / buff / multi / zone / orbit） */
export function executeActiveSkill(
  slot: RuntimeSkillSlot,
  host: SkillExecutionHost,
  aimOverride?: { readonly x: number; readonly y: number },
): boolean {
  const spec = ACTIVE_SKILL_SPECS[slot.id];
  if (!spec) return false;

  const eff = computeEffectiveSkillMod(slot, spec, host.stats, host.derived, host.easyMode);
  const baseDmg = spec.dmgBase > 0 ? spec.dmgBase : 14;
  const rawDamage = baseDmg * eff.dmgFactor;
  const hitFlags: SkillHitFlags = spec.hit ? { ...spec.hit } : {};

  switch (spec.type) {
    case 'buff': {
      const ok = executeBuffOrSpecialSkill(slot, spec, eff, host);
      if (ok) {
        host.emitSkillCast(spec.id, host.facingX, host.facingY, true);
      }
      return ok;
    }

    case 'single': {
      const baseRange = spec.range ?? (spec.tags.includes('melee') ? 130 : 320);
      const reach = baseRange * host.stats.reachMult * eff.reachFactor;
      const targetCount = Math.max(1, (spec.count ?? 1) + eff.targetsBonus + eff.countBonus);
      const targets = host.findNearestEnemies(targetCount, reach);
      if (targets.length === 0) return false;

      const primary = targets[0]!;
      const dx = primary.x - host.playerX;
      const dy = primary.y - host.playerY;
      const len = Math.hypot(dx, dy) || 1;

      const singleFlags: SkillHitFlags = {
        ...hitFlags,
        ...(spec.id === 'frost_diver'
          ? { freeze: getEffectVal(spec, 'freeze', eff.effectRank, 2.25) }
          : {}),
        ...(spec.id === 'charge_attack'
          ? { stun: getEffectVal(spec, 'stun', eff.effectRank, 0.8), knock: 120 }
          : {}),
        ...(spec.id === 'back_stab' ? { critBonus: 0.35 } : {}),
        knock: hitFlags.knock ?? 40,
      };

      for (const target of targets) {
        host.dealDirectDamage({
          targetId: target.id,
          rawDamage,
          skillId: spec.id,
          isBasic: slot.isBasic,
          element: spec.element,
          hitFlags: singleFlags,
          fromX: host.playerX,
          fromY: host.playerY,
        });
        host.emitFx(target.x, target.y, 44, `fx_${spec.id}`, 320);

        // 若具備濺射半徑（如 bowling_bash / splash）
        const splashRadius = spec.splash
          ? spec.splash * host.stats.areaMult * eff.areaFactor
          : spec.id === 'bowling_bash'
            ? 90 * host.stats.areaMult * eff.areaFactor
            : 0;
        if (splashRadius > 0) {
          const splashPct = spec.splashPct ?? 0.6;
          for (const extra of host.findEnemiesInRadius(target.x, target.y, splashRadius)) {
            if (extra.id === target.id) continue;
            host.dealDirectDamage({
              targetId: extra.id,
              rawDamage: rawDamage * splashPct,
              skillId: spec.id,
              isBasic: slot.isBasic,
              element: spec.element,
              hitFlags: singleFlags,
              fromX: target.x,
              fromY: target.y,
            });
          }
        }
      }

      host.emitSkillCast(spec.id, dx / len, dy / len, !slot.isBasic);
      if (spec.sound) host.emitSfx(spec.sound, 0.45);
      return true;
    }

    case 'aoe': {
      if (spec.id === 'heal') {
        const ok = executeBuffOrSpecialSkill(slot, spec, eff, host);
        if (ok) host.emitSkillCast(spec.id, host.facingX, host.facingY, true);
        return ok;
      }

      const baseRadius = spec.radius ?? 145;
      const radius = baseRadius * host.stats.areaMult * eff.areaFactor;
      const isRangedAoe = spec.tags.includes('ranged_strike') || spec.tags.includes('ground');
      let centerX = host.playerX;
      let centerY = host.playerY;

      if (isRangedAoe) {
        const target = host.findNearestEnemy((spec.range ?? 360) * eff.reachFactor);
        if (!target) return false;
        centerX = target.x;
        centerY = target.y;
      } else if (host.findEnemiesInRadius(centerX, centerY, radius + 30).length === 0) {
        return false;
      }

      const hits = Math.max(1, (spec.ticks ?? 1) + (spec.grow ? eff.countBonus : 0));
      const hitDelayMs = Math.round((spec.burstGap ?? 0.25) * 1000);
      const aoeFlags: SkillHitFlags = {
        ...hitFlags,
        ...(spec.id === 'shield_charge'
          ? { stun: getEffectVal(spec, 'stun', eff.effectRank, 0.3), knock: 140 }
          : {}),
      };

      const applyWave = (waveIdx: number): void => {
        const waveRadius = radius * (1 + (spec.grow ?? 0) * waveIdx);
        const enemies = host.findEnemiesInRadius(centerX, centerY, waveRadius);
        const waveDmg = rawDamage * (waveIdx === 0 ? 1 : spec.repeatHit ?? 1);
        for (const e of enemies) {
          host.dealDirectDamage({
            targetId: e.id,
            rawDamage: waveDmg,
            skillId: spec.id,
            isBasic: slot.isBasic,
            element: spec.element,
            hitFlags: aoeFlags,
            fromX: centerX,
            fromY: centerY,
          });
        }
        host.emitFx(centerX, centerY, waveRadius, `fx_${spec.id}`, 450);
      };

      applyWave(0);
      for (let i = 1; i < hits; i++) {
        host.scheduleAction(hitDelayMs * i, () => applyWave(i));
      }

      host.emitSkillCast(spec.id, host.facingX, host.facingY, true);
      if (spec.sound) host.emitSfx(spec.sound, 0.45);
      return true;
    }

    case 'control': {
      const radius = (spec.radius ?? 200) * host.stats.areaMult * eff.areaFactor;
      const targets = host.findEnemiesInRadius(host.playerX, host.playerY, radius);
      if (targets.length === 0) return false;

      const controlFlags: SkillHitFlags = {
        ...hitFlags,
        ...(spec.id === 'provoke' || spec.id === 'detecting'
          ? {
              mark: getEffectVal(spec, 'mark', eff.effectRank, 0.2),
              markTime: getEffectVal(spec, 'markTime', eff.effectRank, 5),
            }
          : {}),
        ...(spec.id === 'sandman' || spec.id === 'lullaby'
          ? { stun: getEffectVal(spec, 'sleep', eff.effectRank, 2.5) }
          : {}),
        ...(spec.id === 'divest_weapon' || spec.id === 'lokis_veil'
          ? { weak: 0.25, weakTime: 6, slow: 0.35, slowTime: 5 }
          : {}),
      };

      for (const e of targets) {
        host.dealDirectDamage({
          targetId: e.id,
          rawDamage: spec.dmgBase > 0 ? rawDamage : 1,
          skillId: spec.id,
          isBasic: false,
          element: spec.element,
          hitFlags: controlFlags,
          fromX: host.playerX,
          fromY: host.playerY,
        });
      }

      host.emitFx(host.playerX, host.playerY, radius, `fx_${spec.id}`, 500);
      host.emitSkillCast(spec.id, host.facingX, host.facingY, true);
      if (spec.sound) host.emitSfx(spec.sound, 0.45);
      return true;
    }

    case 'projectile': {
      const range = (spec.range ?? 420) * eff.reachFactor;
      const target = host.findNearestEnemy(range);
      if (!target && !aimOverride) return false;

      const dirX = aimOverride
        ? aimOverride.x
        : target
          ? target.x - host.playerX
          : host.aimX;
      const dirY = aimOverride
        ? aimOverride.y
        : target
          ? target.y - host.playerY
          : host.aimY;
      const baseAngle = Math.atan2(dirY, dirX);

      const totalCount = Math.max(
        1,
        (spec.count ?? 1) + eff.countBonus + host.stats.extraProjectiles,
      );
      const spread = spec.spread ?? (totalCount > 1 ? 0.16 : 0);
      const speed = (spec.speed ?? 480) * host.stats.projSpeedMult * (1 + eff.speedBonus);
      const lifeSec = (spec.life ?? Math.max(0.45, range / Math.max(120, speed))) * eff.durationFactor;
      const radius = (spec.radius ?? 18) * host.stats.areaMult * eff.areaFactor;
      const basePierce = spec.pierce ?? 0;
      const extraPierce = host.rng() < host.stats.pierceChance + eff.pierceBonus ? 1 : 0;

      for (let i = 0; i < totalCount; i++) {
        const offset = totalCount === 1 ? 0 : (i - (totalCount - 1) / 2) * spread;
        const angle = baseAngle + offset;
        host.spawnProjectile({
          skillId: spec.id,
          isBasic: slot.isBasic,
          x: host.playerX,
          y: host.playerY,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          radius,
          ttlMs: Math.round(lifeSec * 1000),
          pierce: basePierce + extraPierce + eff.targetsBonus,
          rawDamage,
          element: spec.element,
          fx: `fx_${spec.id}`,
          hitFlags,
        });
      }

      host.emitSkillCast(spec.id, Math.cos(baseAngle), Math.sin(baseAngle), !slot.isBasic);
      if (spec.sound) host.emitSfx(spec.sound, 0.4);
      return true;
    }

    case 'multi': {
      const range = (spec.range ?? 420) * eff.reachFactor;
      const totalHits = Math.max(1, (spec.count ?? 3) + eff.countBonus * spec.countStep);
      const pool =
        spec.target === 'random'
          ? host.findRandomEnemies(totalHits, range)
          : host.findNearestEnemies(totalHits, range);
      if (pool.length === 0) return false;

      const gapMs = Math.round((spec.burstGap ?? 0.15) * 1000);
      const first = pool[0]!;
      const dx = first.x - host.playerX;
      const dy = first.y - host.playerY;
      const len = Math.hypot(dx, dy) || 1;

      for (let i = 0; i < totalHits; i++) {
        const target = pool[i % pool.length]!;
        const strike = (): void => {
          host.dealDirectDamage({
            targetId: target.id,
            rawDamage,
            skillId: spec.id,
            isBasic: false,
            element: spec.element,
            hitFlags,
            fromX: host.playerX,
            fromY: host.playerY,
          });
          host.emitFx(target.x, target.y, 40, `fx_${spec.id}`, 300);
        };
        if (i === 0 || gapMs <= 0) strike();
        else host.scheduleAction(gapMs * i, strike);
      }

      host.emitSkillCast(spec.id, dx / len, dy / len, true);
      if (spec.sound) host.emitSfx(spec.sound, 0.45);
      return true;
    }

    case 'zone': {
      const range = (spec.range ?? 340) * eff.reachFactor;
      const isSelfZone = spec.id === 'sanctuary' || spec.id === 'warmth_sun' || spec.id === 'vending';
      const target = isSelfZone ? null : host.findNearestEnemy(range);
      if (!isSelfZone && !target) return false;

      const cx = target ? target.x : host.playerX;
      const cy = target ? target.y : host.playerY;
      const radius = (spec.radius ?? 95) * host.stats.areaMult * eff.areaFactor;
      const durationMs = Math.round((spec.duration ?? 6) * 1000 * eff.durationFactor);
      const tickMs = Math.max(200, Math.round((spec.tick ?? 0.5) * 1000));
      const zoneCount = Math.max(1, Math.min(4, (spec.count ?? 1) + eff.countBonus));
      const isHealZone = spec.id === 'sanctuary';

      for (let i = 0; i < zoneCount; i++) {
        const angle = (i / zoneCount) * Math.PI * 2;
        const dist = zoneCount === 1 ? 0 : radius * 0.65;
        host.spawnZone({
          skillId: spec.id,
          kind: spec.id === 'fire_wall' ? 'wall' : 'ground',
          x: cx + Math.cos(angle) * dist,
          y: cy + Math.sin(angle) * dist,
          radius,
          ttlMs: durationMs,
          tickMs,
          rawDamagePerTick: rawDamage,
          healPerTick: isHealZone ? Math.max(8, Math.round(host.playerMaxHp * 0.03)) : undefined,
          element: spec.element,
          fx: `fx_${spec.id}`,
          hitFlags: {
            ...hitFlags,
            ...(spec.id === 'venom_dust' ? { poison: 0.3 } : {}),
            ...(spec.id === 'graffiti' ? { slow: 0.5, mark: 0.1 } : {}),
          },
        });
      }

      host.emitSkillCast(spec.id, host.facingX, host.facingY, true);
      if (spec.sound) host.emitSfx(spec.sound, 0.45);
      return true;
    }

    case 'orbit': {
      const orbCount = Math.max(1, (spec.count ?? 2) + eff.countBonus);
      const orbitRadius = (spec.radius ?? 90) * host.stats.areaMult * eff.areaFactor;
      const durationMs = Math.round((spec.duration ?? 8) * 1000 * eff.durationFactor);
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
        });
      }

      host.emitSkillCast(spec.id, host.facingX, host.facingY, true);
      if (spec.sound) host.emitSfx(spec.sound, 0.45);
      return true;
    }
  }
}

/**
 * 推進單一技能槽位計時（含冷卻、詠唱與雙重施法回音）。
 * 對齊 bundle `Weapon.step(dt, game)` 與 `Weapon.release`。
 */
export function tickSkillSlot(
  slot: RuntimeSkillSlot,
  dtMs: number,
  host: SkillExecutionHost,
): void {
  const spec = ACTIVE_SKILL_SPECS[slot.id];
  if (!spec) return;

  // 1. 雙重施法回音倒數（XU = 0.25s）
  if (slot.echoDelayMs > 0) {
    slot.echoDelayMs -= dtMs;
    if (slot.echoDelayMs <= 0) {
      slot.echoDelayMs = 0;
      executeActiveSkill(slot, host, { x: slot.echoAimX, y: slot.echoAimY });
    }
  }

  // 2. 詠唱中
  if (slot.castingMs > 0) {
    slot.castingMs -= dtMs;
    if (slot.castingMs <= 0) {
      slot.castingMs = 0;
      slot.castingTotalMs = 0;
      releaseSkill(slot, spec, host);
    }
    return;
  }

  // 3. 冷卻倒數
  slot.cooldownMs -= dtMs;
  if (slot.cooldownMs > 0) return;

  // 4. 檢查詠唱時間（VP）
  const castSec = castTimeSeconds(spec.castTime, spec.castKind, host.stats.dex, host.stats.castHaste);
  if (castSec > 0.02) {
    // 詠唱前先確認場上有目標避免空唱
    const range = (spec.range ?? spec.radius ?? 400) * 1.2;
    if (spec.type !== 'buff' && !host.findNearestEnemy(range)) {
      slot.cooldownMs = 150;
      return;
    }
    slot.castingTotalMs = Math.round(castSec * 1000);
    slot.castingMs = slot.castingTotalMs;
    return;
  }

  // 5. 立即釋放
  releaseSkill(slot, spec, host);
}

function releaseSkill(
  slot: RuntimeSkillSlot,
  spec: ActiveSkillSpec,
  host: SkillExecutionHost,
): void {
  const fired = executeActiveSkill(slot, host);
  if (!fired) {
    // 無目標時短暫等待再試，避免空轉浪費冷卻
    slot.cooldownMs = 150;
    return;
  }

  slot.casts += 1;
  const cdMs = computeSkillCooldownMs(
    slot,
    spec,
    host.stats,
    host.derived,
    host.buffs,
    host.easyMode,
  );
  slot.maxCooldownMs = cdMs;
  slot.cooldownMs = cdMs;

  // 雙重施法判定（buff / orbit / noRepeat 不重複）
  const canRepeat = spec.type !== 'buff' && spec.type !== 'orbit' && !spec.noRepeat;
  if (canRepeat && host.rng() < host.stats.doubleChance) {
    slot.echoDelayMs = Math.round(DOUBLE_CAST_ECHO_DELAY_SEC * 1000);
    slot.echoAimX = host.aimX;
    slot.echoAimY = host.aimY;
  }
}
