import { bagDestination, EXPEDITION_ITEM_BY_ID } from '../run-items/expedition-items';
import { isSecondJobSkill } from '../skills/second-job-skills.catalog';
import { EXPANDED_RUN_ITEM_SPECS } from '../run-items/expanded-run-items.catalog';
import { runItemStatBonus, sumRunItemPoints } from '../run-items/run-item-bonuses.rules';
import type { BattleRunItemSlotEntry, BattleRunItemSlotId } from '../characters/player-state';
import { RUN_ITEM_SPECS } from '../run-items/run-item-specs.catalog';
import { PASSIVE_SKILL_SPECS } from '../skills/skill-specs.catalog';
import { passiveBonuses } from '../characters/stats/passive-upgrade';
import type { BattleSimulationContext } from './battle-simulation-context';

/** 本模組需要的單局狀態與回呼。 */
type BattleRunItems = Pick<BattleSimulationContext,
  | 'config' | 'expandedContent' | 'passives' | 'runItemSlots' | 'secondJobSkillRules'
>;

/** 限制續玩及測試入口，保留塔和舊局的技能集合。 */
export function isRunSkillAllowed(this: BattleRunItems, id: string): boolean {
  return this.secondJobSkillRules || !isSecondJobSkill(id);
}

/** 新局先按道具 ID 合併增量。舊局沿用原分類鍵，保留最高品質。 */
export function chooseRunItem(
  this: BattleRunItems,
  slot: BattleRunItemSlotId,
  itemId: string,
  value: number,
  quality: number,
  slots = this.runItemSlots,
): void {
  if (slot === 'skill' || (slot as string) === 'deity' || itemId.startsWith('g_')) return;
  if (slot.startsWith('bag')) {
    const destination = bagDestination(slots, itemId);
    if (!destination) return;
    slot = destination;
  }
  const existing = slots.get(slot);
  const sameItem = existing?.item === itemId;
  slots.set(slot, {
    item: itemId,
    vals: sameItem ? [...existing.vals, value] : [value],
    quality: sameItem ? Math.max(existing.quality, quality) : quality,
  });
}

/** 優先依道具規格決定槽位，舊卡沒有對應規格時使用保存欄位。 */
export function resolveRunItemSlot(this: BattleRunItems, slotOrKey: string | undefined, itemId: string): BattleRunItemSlotId | null {
  // 舊神器也可能採用道具 ID 作為鍵，不讓備援槽位復活已移除的道具。
  if (slotOrKey === 'deity' || slotOrKey === 'skill' || itemId.startsWith('g_')) return null;
  if (slotOrKey?.startsWith('bag') || (this.config.expeditionPlan && EXPEDITION_ITEM_BY_ID.has(itemId))) {
    return bagDestination(this.runItemSlots, itemId) ?? null;
  }
  const spec =
    RUN_ITEM_SPECS[itemId] ?? (this.expandedContent ? EXPANDED_RUN_ITEM_SPECS[itemId] : undefined);
  if (spec) return spec.slot;
  if (
    slotOrKey === 'potion' ||
    slotOrKey === 'elixir' ||
    slotOrKey === 'blessing' ||
    slotOrKey === 'dish'
  ) {
    return slotOrKey;
  }
  return null;
}

/** 加總本局被動及寶箱卡在遞減前的點數，供選卡顯示。 */
export function playerRunCardBonuses(this: BattleRunItems): Readonly<Record<string, number>> {
  const totals: Record<string, number> = {};
  for (const [id, progress] of Object.entries(this.passives)) {
    const spec = PASSIVE_SKILL_SPECS[id];
    if (!spec || (typeof progress === 'number' && progress <= 0)) continue;
    for (const [key, amount] of Object.entries(passiveBonuses(spec.stats, progress))) {
      totals[key] = (totals[key] ?? 0) + amount;
    }
  }
  for (const [slot, { item, vals }] of this.runItemSlots) {
    if ((slot as string) === 'deity' || slot === 'skill') continue;
    // 貪婪與崇高祕藥的收益獨立計算。選卡沿用道具提示逐張取整的百分點。
    if (item === 'elixir_greed' || item === 'elixir_exalted') {
      totals[item] = sumRunItemPoints(vals, 100);
      continue;
    }
    const spec = RUN_ITEM_SPECS[item] ?? (this.expandedContent ? EXPANDED_RUN_ITEM_SPECS[item] : undefined);
    for (const effect of spec?.effects ?? []) {
      totals[effect.key] = (totals[effect.key] ?? 0) + runItemStatBonus(vals, effect);
    }
  }
  return totals;
}

/** 以道具 ID 索引局內槽位，供屬性規則讀取。 */
export function toItemKeyedRunItems(this: BattleRunItems, slots = this.runItemSlots): Readonly<
    Record<string, { readonly stacks: number; readonly vals: readonly number[]; readonly quality: number }>
  > {
  const out: Record<string, { readonly stacks: number; readonly vals: readonly number[]; readonly quality: number }> = {};
  for (const entry of slots.values()) {
    out[entry.item] = { stacks: entry.vals.length, vals: [...entry.vals], quality: entry.quality };
  }
  return out;
}

/** 以槽位為鍵輸出 HUD 可讀取的局內道具。 */
export function toPublicRunItemSlots(this: BattleRunItems): Readonly<Partial<Record<BattleRunItemSlotId, BattleRunItemSlotEntry>>> {
  const out: Partial<Record<BattleRunItemSlotId, BattleRunItemSlotEntry>> = {};
  for (const [slotId, entry] of this.runItemSlots) {
    out[slotId] = {
      item: entry.item,
      vals: [...entry.vals],
      quality: entry.quality,
    };
  }
  return out;
}
