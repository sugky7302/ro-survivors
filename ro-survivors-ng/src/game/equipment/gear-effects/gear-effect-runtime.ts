import { gearEffectParam, getGearEffect } from '../gear-effects.catalog';
import type { GearEffectDefinition } from '../gear-effects.schema';

import {
  type GearEffectState, countGearTrigger, gearCooldownReady, gearTimerActive, setGearCooldown,
} from './gear-effect-state';

/**
 * 裝備效果的觸發規則。
 *
 * 這裡只放「什麼事件讓哪個效果做什麼」，傷害或狀態的實際套用仍由戰鬥核心執行；
 * 所有函式都不直接改動戰鬥狀態，方便單元測試與第 407 批搬移時沿用。
 */

/** 一次受傷前的減傷結果。 */
export interface GearIncomingDamage {
  /** 套用減傷後的傷害。 */
  readonly damage: number;
  /** 這次觸發的效果 ID（供 HUD 與測試）。 */
  readonly triggered: readonly string[];
}

/** 守夜：受傷後短時間提高護甲。 */
export function applyVigilReduction(state: GearEffectState, activeIds: readonly string[], damage: number): GearIncomingDamage {
  if (!activeIds.includes('vigil')) return { damage, triggered: [] };
  const effect = getGearEffect('vigil');
  if (!effect) return { damage, triggered: [] };
  const active = gearTimerActive(state, 'vigil');
  if (!active) return { damage, triggered: [] };
  const factor = gearEffectParam(effect, 'defMult', 1.06);
  return { damage: damage / factor, triggered: ['vigil'] };
}

/** 守夜：受傷後刷新減傷時間。 */
export function refreshVigil(state: GearEffectState, activeIds: readonly string[]): boolean {
  if (!activeIds.includes('vigil')) return false;
  const effect = getGearEffect('vigil');
  if (!effect) return false;
  state.timers['vigil'] = gearEffectParam(effect, 'durationMs', 5000);
  countGearTrigger(state, 'vigil');
  return true;
}

/** 決意：一段時間未受傷後，下一次受傷減傷一次。 */
export function consumeResolve(
  state: GearEffectState, activeIds: readonly string[], damage: number, rules: 1 | 2 = 1,
): GearIncomingDamage {
  if (!activeIds.includes('resolve')) return { damage, triggered: [] };
  const effect = getGearEffect('resolve');
  if (!effect) return { damage, triggered: [] };
  if (rules === 2) {
    if (damage <= 0) return { damage, triggered: [] };
    const ready = (state.counters['resolve'] ?? 0) >= gearEffectParam(effect, 'idleMs', 5000);
    state.counters['resolve'] = 0;
    if (!ready) return { damage, triggered: [] };
  } else {
    if ((state.timers['resolve'] ?? 0) <= 0) return { damage, triggered: [] };
    state.timers['resolve'] = 0;
  }
  countGearTrigger(state, 'resolve');
  const reduction = gearEffectParam(effect, 'damageReduction', 0.15);
  return { damage: damage * (1 - reduction), triggered: ['resolve'] };
}

/** 累計未扣除生命的時間。續玩以同一個計數接回就緒狀態。 */
export function advanceResolve(state: GearEffectState, dtMs: number): void {
  const effect = getGearEffect('resolve');
  if (!effect) return;
  const idleMs = gearEffectParam(effect, 'idleMs', 5000);
  state.counters['resolve'] = Math.min(idleMs, (state.counters['resolve'] ?? 0) + dtMs);
}

/** 裝甲類減傷：把守夜與決意合併成單一入口，回傳最終傷害。 */
export function mitigateIncomingDamage(
  state: GearEffectState, activeIds: readonly string[], damage: number, rules: 1 | 2 = 1,
): GearIncomingDamage {
  const resolve = consumeResolve(state, activeIds, damage, rules);
  const vigil = applyVigilReduction(state, activeIds, resolve.damage);
  return { damage: vigil.damage, triggered: [...resolve.triggered, ...vigil.triggered] };
}

/** 疾風殘影：移動速度加成達門檻時追加閃避機率。 */
export function galeDodgeChance(
  state: GearEffectState, activeIds: readonly string[], moveBonus: number, rules: 1 | 2 = 1,
): number {
  if (!activeIds.includes('gale_afterimage')) return 0;
  const effect = getGearEffect('gale_afterimage');
  if (!effect) return 0;
  if (moveBonus < gearEffectParam(effect, 'moveSpeedThreshold', 0.08)) return 0;
  if (rules === 1) countGearTrigger(state, 'gale_afterimage');
  return gearEffectParam(effect, 'fleeBonus', 0.04);
}

/** 聖痕：治療時額外恢復最大生命的比例。 */
export function stigmataBonus(state: GearEffectState, activeIds: readonly string[], maxHp: number): number {
  if (!activeIds.includes('stigmata')) return 0;
  const effect = getGearEffect('stigmata');
  if (!effect) return 0;
  countGearTrigger(state, 'stigmata');
  return maxHp * gearEffectParam(effect, 'healMaxHp', 0.04);
}

/** 星火：暴擊後提高攻速。 */
export function applySpark(state: GearEffectState, activeIds: readonly string[]): number {
  if (!activeIds.includes('spark')) return 0;
  const effect = getGearEffect('spark');
  if (!effect) return 0;
  state.timers['spark'] = gearEffectParam(effect, 'durationMs', 4000);
  countGearTrigger(state, 'spark');
  return gearEffectParam(effect, 'aspdBonus', 0.04);
}

/** 星火有效時只提高自然普攻的頻率。 */
export function sparkAttackRate(state: GearEffectState): number {
  if (!gearTimerActive(state, 'spark')) return 1;
  const effect = getGearEffect('spark');
  return effect ? 1 + gearEffectParam(effect, 'aspdBonus', 0.04) : 1;
}

/** 血債：低生命時的技能傷害加成。 */
export function bloodDebtMultiplier(state: GearEffectState, activeIds: readonly string[], hp: number, maxHp: number): number {
  if (!activeIds.includes('blood_debt')) return 1;
  const effect = getGearEffect('blood_debt');
  if (!effect || maxHp <= 0) return 1;
  if (hp / maxHp >= gearEffectParam(effect, 'hpThreshold', 0.35)) return 1;
  return 1 + gearEffectParam(effect, 'skillDamage', 0.1);
}

/** 金幣磁石：拾取金幣時額外增加的數量；`roll` 由呼叫端提供亂數。 */
export function coinMagnetExtraZeny(state: GearEffectState, activeIds: readonly string[], roll: number): number {
  if (!activeIds.includes('coin_magnet')) return 0;
  const effect = getGearEffect('coin_magnet');
  if (!effect) return 0;
  if (roll >= gearEffectParam(effect, 'chance', 0.2)) return 0;
  countGearTrigger(state, 'coin_magnet');
  return gearEffectParam(effect, 'extraZeny', 1);
}

/** 囤積：依規則版本提高當前或下一顆結晶的價值。 */
export function hoardGemMultiplier(state: GearEffectState, activeIds: readonly string[], rules: 1 | 2 = 1): number {
  if (!activeIds.includes('hoard')) return 1;
  const effect = getGearEffect('hoard');
  if (!effect) return 1;
  const every = Math.max(1, Math.round(gearEffectParam(effect, 'everyGems', 5)));
  const count = (state.counters['hoard'] ?? 0) + 1;
  if (count >= (rules === 2 ? every + 1 : every)) {
    state.counters['hoard'] = 0;
    countGearTrigger(state, 'hoard');
    return rules === 1 ? 3 : gearEffectParam(effect, 'valueFactor', 1.9);
  }
  state.counters['hoard'] = count;
  return 1;
}

/** 獵人的直覺：擊殺菁英後提高尋寶。 */
export function applyHunterInstinct(state: GearEffectState, activeIds: readonly string[], elite: boolean): number {
  if (!activeIds.includes('hunter_instinct') || !elite) return 0;
  const effect = getGearEffect('hunter_instinct');
  if (!effect) return 0;
  state.timers['hunter_instinct'] = gearEffectParam(effect, 'durationMs', 10000);
  countGearTrigger(state, 'hunter_instinct');
  return gearEffectParam(effect, 'lootBonus', 0.12);
}

/** 尋寶加成是否仍在作用中（掉落判定讀這個值）。 */
export function hunterInstinctLootBonus(state: GearEffectState): number {
  if (!gearTimerActive(state, 'hunter_instinct')) return 0;
  const effect = getGearEffect('hunter_instinct');
  return effect ? gearEffectParam(effect, 'lootBonus', 0.12) : 0.12;
}

/** 霜棺：冰凍目標死亡時的爆裂傷害；首領上限為玩家攻擊力的倍數。 */
export function frostCoffinDamage(
  state: GearEffectState, activeIds: readonly string[], monsterMaxHp: number, playerAttack: number, isBoss: boolean,
  rules: 1 | 2 = 1,
): number {
  if (!activeIds.includes('frost_coffin') || (rules === 1 && !gearCooldownReady(state, 'frost_coffin'))) return 0;
  const effect = getGearEffect('frost_coffin');
  if (!effect) return 0;
  // 版 1 快照及重播保留當時實際使用的係數。
  const raw = monsterMaxHp * (rules === 1 ? 0.2 : gearEffectParam(effect, 'maxHpFactor', 0.08));
  const cap = isBoss ? playerAttack * gearEffectParam(effect, 'bossAttackFactor', 3) : raw;
  if (rules === 1) setGearCooldown(state, 'frost_coffin', 3000);
  countGearTrigger(state, 'frost_coffin');
  return Math.max(0, Math.min(raw, cap));
}

/** 取得霜棺爆裂的碰撞與演出半徑。 */
export function frostCoffinRadius(rules: 1 | 2): number {
  const effect = getGearEffect('frost_coffin');
  return rules === 2 && effect ? gearEffectParam(effect, 'radius', 100) : 80;
}

/** 裂空：主投射物第一次命中後的分裂設定；回傳 undefined 代表不分裂。 */
export function skyrendSplit(
  state: GearEffectState, activeIds: readonly string[], splitAlready: boolean, rules: 1 | 2 = 1,
): { count: number; angleRad: number; damageFactor: number } | undefined {
  if (!activeIds.includes('skyrend') || splitAlready) return undefined;
  const effect = getGearEffect('skyrend');
  if (!effect) return undefined;
  countGearTrigger(state, 'skyrend');
  return {
    count: Math.max(2, Math.round(gearEffectParam(effect, 'splitCount', 2))),
    angleRad: gearEffectParam(effect, 'splitAngleDeg', 25) * Math.PI / 180,
    damageFactor: rules === 1 ? 0.5 : gearEffectParam(effect, 'damageFactor', 0.3),
  };
}

/** 取得本局匠擊的普攻門檻，供觸發判定與 HUD 共用。 */
export function artisanStrikeHitCount(effect: GearEffectDefinition, rules: 1 | 2): number {
  return rules === 1 ? 7 : Math.max(1, Math.round(gearEffectParam(effect, 'everyHits', 9)));
}

/** 匠擊每第 N 次普攻就緒。新版在結算範圍傷害時才累計觸發。 */
export function artisanStrike(
  state: GearEffectState, activeIds: readonly string[], rules: 1 | 2 = 1,
): { radiusFactor: number } | undefined {
  if (!activeIds.includes('artisan_strike')) return undefined;
  const effect = getGearEffect('artisan_strike');
  if (!effect) return undefined;
  const every = artisanStrikeHitCount(effect, rules);
  const count = (state.counters['artisan_strike'] ?? 0) + 1;
  if (count < every) {
    state.counters['artisan_strike'] = count;
    return undefined;
  }
  state.counters['artisan_strike'] = 0;
  if (rules === 1) countGearTrigger(state, 'artisan_strike');
  return { radiusFactor: gearEffectParam(effect, 'radiusFactor', 1.25) };
}

/** 殘影步：閃避成功後縮短技能冷卻；受冷卻限制。 */
export function afterimageStepCooldownCut(
  state: GearEffectState, activeIds: readonly string[], rules: 1 | 2 = 1,
): number {
  if (!activeIds.includes('afterimage_step') || !gearCooldownReady(state, 'afterimage_step')) return 0;
  const effect = getGearEffect('afterimage_step');
  if (!effect) return 0;
  setGearCooldown(state, 'afterimage_step', rules === 1 ? 4000 : gearEffectParam(effect, 'cooldownMs', 3000));
  countGearTrigger(state, 'afterimage_step');
  return rules === 1 ? 0.2 : gearEffectParam(effect, 'cooldownCut', 0.4);
}

/** 靜默守望：靜止足夠時間後給予護盾；同一次靜止只給一次。 */
export function silentWatchShield(
  state: GearEffectState, activeIds: readonly string[], stillMs: number, maxHp: number, rules: 1 | 2 = 1,
): number {
  if (!activeIds.includes('silent_watch')) return 0;
  const effect = getGearEffect('silent_watch');
  if (!effect) return 0;
  if (stillMs < gearEffectParam(effect, 'idleMs', 2000)) return 0;
  if ((state.counters['silent_watch'] ?? 0) > 0) return 0;
  state.counters['silent_watch'] = 1;
  countGearTrigger(state, 'silent_watch');
  return maxHp * (rules === 1 ? 0.1 : gearEffectParam(effect, 'shieldMaxHp', 0.025));
}

/** 推進冷卻與計時器；由戰鬥步進每格呼叫。 */
export function tickGearEffectState(state: GearEffectState, dtMs: number, stillMs: number): void {
  for (const key of Object.keys(state.cooldowns)) {
    state.cooldowns[key] = Math.max(0, (state.cooldowns[key] ?? 0) - dtMs);
  }
  for (const key of Object.keys(state.timers)) {
    state.timers[key] = Math.max(0, (state.timers[key] ?? 0) - dtMs);
  }
  // 靜默守望：離開靜止就重置，下次靜止可以再取得護盾。
  if (stillMs < 100 && (state.counters['silent_watch'] ?? 0) > 0) state.counters['silent_watch'] = 0;
}
