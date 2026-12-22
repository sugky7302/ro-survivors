import type { BattleMonsterStatuses } from '../combat/damage.types';
import type { GearEffectState } from '../equipment/gear-effects/gear-effect-state';

/** 區域卡片須等戰鬥事件發生才結算的數值。 */
export const REGIONAL_EFFECTS = new Set([
  'xmasCookieHeal', 'xmasChillChance', 'xmasFrozenDamage', 'xmasRangedPhysicalDamage',
  'xmasPumpkin', 'xmasIceGuard', 'xmasGiftHeal', 'xmasSnowball',
  'xmasLowHpGuard', 'xmasStormGust', 'xmasHowl',
  'neutralResist', 'aliceGuard', 'giantWhisper', 'darkIllusion', 'performerDamage', 'sonicBlowChance',
  'counterStunChance', 'counterSleepChance', 'undeadExp', 'humanDrain',
  'slowSpecialist', 'stunSpecialist', 'markedSpecialist', 'poisonSpecialist',
  'burnSpecialist', 'freezeSpecialist', 'petrifySpecialist', 'bleedSpecialist',
  'marionette', 'silenceResist', 'nightmareSlowResist', 'nightmareCurseChance', 'killExpBonus', 'basicAttackSpeed',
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

/** 以命中前狀態判斷卡片特化。同時符合多種狀態時合併至同一乘區。 */
export function statusCardBonus(ext: Readonly<Record<string, number>>, status: BattleMonsterStatuses): number {
  return (status.slowMs > 0 ? ext['slowSpecialist'] ?? 0 : 0) +
    (status.stunMs > 0 ? ext['stunSpecialist'] ?? 0 : 0) +
    (status.markedMs > 0 ? ext['markedSpecialist'] ?? 0 : 0) +
    (status.poisonMs > 0 ? ext['poisonSpecialist'] ?? 0 : 0) +
    (status.burnMs > 0 ? ext['burnSpecialist'] ?? 0 : 0) +
    (status.freezeMs > 0 ? ext['freezeSpecialist'] ?? 0 : 0) +
    (status.petrifyMs > 0 ? ext['petrifySpecialist'] ?? 0 : 0) +
    (status.bleedMs > 0 ? ext['bleedSpecialist'] ?? 0 : 0);
}
