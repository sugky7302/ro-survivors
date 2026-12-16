import type { GearEffectState } from '../equipment/gear-effects/gear-effect-state';

/** 區域卡片須等戰鬥事件發生才結算的數值。 */
export const REGIONAL_EFFECTS = new Set([
  'punkSpeed', 'clockGuard', 'magicBossDamage', 'physicalMobDamage', 'rideword', 'timeholderMatk', 'marionette', 'silenceResist', 'nightmareSlowResist', 'nightmareCurseChance', 'killExpBonus', 'basicAttackSpeed',
  'demonResist', 'physicalBossDamage', 'orcDamage', 'orcArcherChance', 'meleeReflect', 'killerMantisChance', 'hunterFlyChance',
]);

const orcs = new Set(['orc_warrior', 'orc_lady', 'orc_baby', 'orc_archer', 'orc_skeleton', 'high_orc']);

/** 獸人女戰士卡只對原作指定的六種目標加成，不含獸人英雄與獸人酋長。 */
export function orcDamageFactor(id: string, bonus: number | undefined): number {
  return bonus && orcs.has(id) ? 1 + bonus : 1;
}

/** 赤蒼蠅卡吸血與一般吸血共用每秒最大生命 3% 的上限，剩餘額度隨裝備效果存檔。 */
export function drainWithHunterFly(
  state: GearEffectState, maxHp: number, normal: number, damage: number, chance: number, rng: () => number,
): number {
  const total = normal + (chance > 0 && damage > 0 && rng() < chance ? damage * 0.1 : 0);
  if (total <= 0) return 0;
  if ((state.cooldowns['hunterFly'] ?? 0) <= 0) {
    state.cooldowns['hunterFly'] = 1000;
    state.counters['drainLeft'] = maxHp * 0.03;
  }
  const applied = Math.min(total, state.counters['drainLeft'] ?? 0);
  state.counters['drainLeft'] = (state.counters['drainLeft'] ?? 0) - applied;
  return applied;
}
