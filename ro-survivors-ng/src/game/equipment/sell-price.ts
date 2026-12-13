import { getEquipmentById } from './equipment.rules';
import { getRefineKind, getRefineSellRefund } from './refine.rules';
import type { GearInstance } from './equipment.types';

// 來源：build/main-B5fPZH1M.js 的 x_、q5、M_()、$_()、E_()、C_()、A_()。
const qualityMultipliers = [1, 2, 4, 8, 16, 24] as const;
const cardBase = { normal: 150, mini: 3400, mvp: 9000 } as const;
/** 以第一階為基準計算販售倍率，未指定階級時採用第一階。 */
const tierMultiplier = (tier?: number) => 1.35 ** Math.max(0, Math.floor(tier ?? 1) - 1);

/** 計算裝備售價與精煉礦石退款。無法辨識的裝備和新手裝不計價。 */
export function computeItemSellPrice(
  gear: Pick<GearInstance, 'itemId' | 'cards' | 'quality' | 'tier' | 'refine'> & {
    readonly affixes?: readonly unknown[];
  },
): number {
  const item = getEquipmentById(gear.itemId);
  if (!item || item.starter) return 0;
  const base = (20 + item.bonuses.length * 10) * (item.rare ? 3 : 1);
  const raw =
    base * (qualityMultipliers[gear.quality ?? 0] ?? 1) +
    15 * (gear.affixes?.length ?? 0) +
    10 * gear.cards.length;
  const refine = Math.min(10, Math.max(0, Math.trunc(gear.refine ?? 0)));
  let bonus = 0;
  for (let level = 5; level <= refine; level++) bonus += level <= 7 ? 0.08 : 0.2;
  const price = Math.round(raw * tierMultiplier(gear.tier) * (1 + bonus));
  return price + getRefineSellRefund(getRefineKind(item) ?? 'weapon', refine);
}

/** 按卡片階級與首領分類計算整數售價，未指定分類時採普通怪物價格。 */
export function computeCardSellPrice(
  tier?: number,
  boss: keyof typeof cardBase = 'normal',
): number {
  return Math.round(cardBase[boss] * tierMultiplier(tier));
}
