import { RUN_ITEMS } from './run-items.catalog';
import type { RunItemDef } from './run-items.schema';
import { RunItemSlot } from './run-item.constants';

/** 依 id 查詢局內道具。 */
export function getRunItem(id: string): RunItemDef | undefined {
  return RUN_ITEMS.find((item) => item.id === id);
}

/** 依欄位（potion/elixir/blessing）篩選。 */
export function runItemsBySlot(slot: RunItemSlot): readonly RunItemDef[] {
  return RUN_ITEMS.filter((item) => item.slot === slot);
}

/** 判斷道具是否使用藥水欄位，未知識別碼回傳 false。 */
export function isPotion(id: string): boolean {
  return getRunItem(id)?.slot === RunItemSlot.Potion;
}

/** 判斷道具是否使用靈藥欄位，未知識別碼回傳 false。 */
export function isElixir(id: string): boolean {
  return getRunItem(id)?.slot === RunItemSlot.Elixir;
}

/** 判斷道具是否使用祝福欄位，未知識別碼回傳 false。 */
export function isBlessing(id: string): boolean {
  return getRunItem(id)?.slot === RunItemSlot.Blessing;
}
