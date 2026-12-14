import { canCardFitGearSlot, getCardById, getExpandedCardById } from '../../cards/card.rules';
import type { GearInstance } from '../../inventory/account-stash';
import { expeditionSets } from '../expedition-sets';
import { getEquipmentById } from '../equipment.rules';
import { countGearTrigger, gearCooldownReady, setGearCooldown, type GearEffectState } from './gear-effect-state';
import type { TriggerEvent } from './trigger-event';
import type { GearTrigger } from './trigger-schema';

/** 相同事件、技能、等級及冷卻共用一次判定，鍵值也供續玩還原計時。 */
export type EquippedTrigger = GearTrigger & { readonly key: string; readonly inheritLevel?: true };

/** 只讀取開局鎖定的穿戴清單。不同來源提供相同效果時機率相加，最高百分之百。 */
export function collectGearTriggers(gear: readonly GearInstance[], expanded: boolean): EquippedTrigger[] {
  const { mage } = expeditionSets(gear);
  const groups = new Map<string, EquippedTrigger>();
  for (const item of gear) {
    const def = getEquipmentById(item.itemId);
    if (!def) continue;
    const bonuses = [...def.bonuses];
    for (const id of item.cards) {
      if (!id || !canCardFitGearSlot(id, def.slot)) continue;
      const card = getCardById(id) ?? (expanded ? getExpandedCardById(id) : undefined);
      if (card) bonuses.push(...card.bonuses);
    }
    for (const [index, { trigger }] of bonuses.entries()) {
      const inheritLevel = mage && index >= def.bonuses.length;
      if (!trigger) continue;
      const key = ['cast', trigger.event, trigger.skill, trigger.level, trigger.cooldownMs].join('_') + (inheritLevel ? '_mage' : '');
      // 避免十張 10% 相加後仍略小於 1。
      const sum = (groups.get(key)?.chance ?? 0) + trigger.chance * (inheritLevel ? 1.5 : 1);
      const chance = sum >= 1 - Number.EPSILON ? 1 : sum;
      groups.set(key, { ...trigger, key, chance, ...(inheritLevel && { inheritLevel: true as const }) });
    }
  }
  return [...groups.values()].sort((a, b) => a.key < b.key ? -1 : a.key > b.key ? 1 : 0);
}

/** 事件不符或冷卻未結束時不消耗亂數。先記錄冷卻，再交給戰鬥排程。 */
export function dispatchGearTriggers(
  triggers: readonly EquippedTrigger[], event: TriggerEvent, state: GearEffectState,
  rng: () => number, cast: (trigger: EquippedTrigger) => void,
): void {
  for (const trigger of triggers) {
    if (trigger.event !== event || !gearCooldownReady(state, trigger.key)) continue;
    if (rng() >= trigger.chance) continue;
    if (trigger.cooldownMs) setGearCooldown(state, trigger.key, trigger.cooldownMs);
    countGearTrigger(state, trigger.key);
    cast(trigger);
  }
}
