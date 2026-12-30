import type { CardProc } from '../../cards/cards.schema';
import { canCardFitGearSlot, getCardById, getExpandedCardById } from '../../cards/card.rules';
import type { GearInstance } from '../../inventory/account-stash';
import { expeditionSets } from '../expedition-sets';
import { getEquipmentById } from '../equipment.rules';
import { countGearTrigger, gearCooldownReady, setGearCooldown, type GearEffectState } from './gear-effect-state';
import type { TriggerEvent } from './trigger-event';
import type { GearTrigger } from './trigger-schema';

/** 相同事件、技能、等級及冷卻共用一次判定，鍵值也供續玩還原計時。 */
export type EquippedTrigger = GearTrigger & { readonly key: string; readonly inheritLevel?: true };

/** 相同卡號的直接效果共用機率和冷卻，不會與其他同類卡片合併。 */
export type EquippedCardProc = CardProc & { readonly key: string };

/** 供配裝預覽查詢合併後的地面法術。 */
export function collectGearTriggers(gear: readonly GearInstance[], expanded: boolean): EquippedTrigger[] {
  return collectBattleTriggers(gear, expanded).gearTriggers;
}

/** 加總同組機率。避免十張 10% 相加後仍略小於 1。 */
function stackChance(previous: number | undefined, added: number): number {
  const sum = (previous ?? 0) + added;
  return sum >= 1 - Number.EPSILON ? 1 : sum;
}

/** 只從開局鎖定的穿戴清單推導效果，並固定判定順序，避免換位改變亂數消耗順序。 */
export function collectBattleTriggers(gear: readonly GearInstance[], expanded: boolean) {
  const cards = new Map<string, EquippedCardProc>();
  const { mage } = expeditionSets(gear);
  const groups = new Map<string, EquippedTrigger>();
  for (const item of gear) {
    const def = getEquipmentById(item.itemId);
    if (!def) continue;
    const bonuses = [...def.bonuses];
    for (const id of item.cards) {
      if (!id || !canCardFitGearSlot(id, def.slot)) continue;
      const card = getCardById(id) ?? (expanded ? getExpandedCardById(id) : undefined);
      if (!card) continue;
      bonuses.push(...card.bonuses);
      for (const { proc } of card.bonuses) {
        if (!proc) continue;
        const key = `card_${id}_${proc.event}_${proc.kind}`;
        const chance = stackChance(cards.get(key)?.chance, proc.chance);
        cards.set(key, { ...proc, key, chance });
      }
    }
    for (const [index, { trigger }] of bonuses.entries()) {
      const inheritLevel = mage && index >= def.bonuses.length;
      if (!trigger) continue;
      const key = ['cast', trigger.event, trigger.skill, trigger.level, trigger.cooldownMs].join('_') + (inheritLevel ? '_mage' : '');
      const chance = stackChance(groups.get(key)?.chance, trigger.chance * (inheritLevel ? 1.5 : 1));
      groups.set(key, { ...trigger, key, chance, ...(inheritLevel && { inheritLevel: true as const }) });
    }
  }
  return {
    gearTriggers: [...groups.values()].sort(byKey),
    cardProcs: [...cards.values()].sort(byKey),
  };
}

/** 依穩定鍵排序，不受執行環境語系影響。 */
function byKey(a: EquippedTrigger | EquippedCardProc, b: EquippedTrigger | EquippedCardProc): number {
  return a.key < b.key ? -1 : a.key > b.key ? 1 : 0;
}

/** 事件不符或冷卻未結束時不消耗亂數。先記錄冷卻，再交給戰鬥排程。 */
export function dispatchGearTriggers<T extends EquippedTrigger | EquippedCardProc>(
  triggers: readonly T[], event: TriggerEvent, state: GearEffectState,
  rng: () => number, cast: (trigger: T) => void,
): void {
  for (const trigger of triggers) {
    if (trigger.event !== event || !gearCooldownReady(state, trigger.key)) continue;
    if (rng() >= trigger.chance) continue;
    if (trigger.cooldownMs) setGearCooldown(state, trigger.key, trigger.cooldownMs);
    countGearTrigger(state, trigger.key);
    cast(trigger);
  }
}
