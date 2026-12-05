import { RUN_ITEMS } from './data/run-items.data';
import type { RunItemDef, RunItemSlot } from './run-item';

/** 依 id 查詢局內道具。 */
export function getRunItem(id: string): RunItemDef | undefined {
  return RUN_ITEMS.find((item) => item.id === id);
}

/** 依欄位（potion/elixir/blessing）篩選。 */
export function runItemsBySlot(slot: RunItemSlot): readonly RunItemDef[] {
  return RUN_ITEMS.filter((item) => item.slot === slot);
}

export function isPotion(id: string): boolean {
  return getRunItem(id)?.slot === 'potion';
}

export function isElixir(id: string): boolean {
  return getRunItem(id)?.slot === 'elixir';
}

export function isBlessing(id: string): boolean {
  return getRunItem(id)?.slot === 'blessing';
}
