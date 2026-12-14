import { canSocketJewelInSlot, parseJewelKey } from './jewel.rules';
import type { JewelSocketMutationResult, JewelStockMap } from './jewel.types';

/** 更新操作中的寶石庫存副本，數量用盡時移除對應的寶石鍵。 */
function addJewelToStock(stock: Record<string, number>, key: string, delta: number): void {
  const next = (stock[key] ?? 0) + delta;
  if (next > 0) {
    stock[key] = next;
  } else {
    delete stock[key];
  }
}

/** 免費鑲嵌寶石（替換舊寶石時自動退回庫存） */
export function socketJewel(
  slots: readonly (string | null)[],
  stock: JewelStockMap,
  slotIndex: number,
  jewelKey: string,
  gearSlot: string,
): JewelSocketMutationResult {
  const parsed = parseJewelKey(jewelKey);
  if (
    !parsed ||
    slotIndex < 0 ||
    slotIndex >= slots.length ||
    !canSocketJewelInSlot(parsed.color, gearSlot)
  ) {
    return { changed: false, slots, stock: { ...stock }, removedJewelKey: null };
  }
  const existing = slots[slotIndex] ?? null;
  if (existing === jewelKey || (stock[jewelKey] ?? 0) <= 0) {
    return { changed: false, slots, stock: { ...stock }, removedJewelKey: null };
  }

  const nextSlots = [...slots];
  const nextStock: Record<string, number> = { ...stock };
  if (existing !== null) {
    addJewelToStock(nextStock, existing, 1);
  }
  addJewelToStock(nextStock, jewelKey, -1);
  nextSlots[slotIndex] = jewelKey;

  return {
    changed: true,
    slots: nextSlots,
    stock: nextStock,
    removedJewelKey: existing,
  };
}

/** 免費拆除指定孔位的寶石並退回庫存 */
export function unsocketJewel(
  slots: readonly (string | null)[],
  stock: JewelStockMap,
  slotIndex: number,
): JewelSocketMutationResult {
  if (slotIndex < 0 || slotIndex >= slots.length) {
    return { changed: false, slots, stock: { ...stock }, removedJewelKey: null };
  }
  const existing = slots[slotIndex] ?? null;
  if (existing === null) {
    return { changed: false, slots, stock: { ...stock }, removedJewelKey: null };
  }
  const nextSlots = [...slots];
  const nextStock: Record<string, number> = { ...stock };
  nextSlots[slotIndex] = null;
  addJewelToStock(nextStock, existing, 1);
  return {
    changed: true,
    slots: nextSlots,
    stock: nextStock,
    removedJewelKey: existing,
  };
}
