import { BASE_LIMITS } from './base-progress';
import { getEquipmentById } from './equipment.rules';
import { FORGE_QUALITIES } from './forge.catalog';
import { type ForgeQuality } from './forge.constants';
import { forgeQualityForState, readForgeState } from './forge.rules';
import { GearSlotKind, type GearQualityUpgrade, type RefineOreId } from './equipment.types';

/** 保留舊寶石識別碼供讀檔，僅卡片與符文可操作。 */
export const ForgeSocketKind = {
  Card: 'card',
  Jewel: 'jewel',
  Rune: 'rune',
} as const;

/** 由孔位種類常數取得可用值。 */
export type ForgeSocketKind = (typeof ForgeSocketKind)[keyof typeof ForgeSocketKind];

/** 讀取裝備孔位時需要的欄位。陣列長度表示已開孔數。 */
export interface ForgeSocketGear {
  readonly baseProgress?: import('./base-progress').BaseProgress;
  readonly quality?: number;
  readonly itemId: number;
  readonly refine?: number;
  readonly forge?: unknown;
  readonly qualityUpgrade?: GearQualityUpgrade;
  readonly unid?: boolean;
  readonly cards: readonly (number | null)[];
  readonly jewels?: readonly unknown[];
  readonly runes?: readonly (string | null)[];
}

/** 下一孔的位置、資格與費用。沒有材料 ID 表示使用符文碎片。 */
export interface ForgeSocketQuote {
  readonly kind: ForgeSocketKind;
  readonly quality: ForgeQuality;
  readonly opened: number;
  readonly limit: number;
  readonly count: number;
  readonly zeny: number;
  readonly material?: RefineOreId;
}

/** 允許開符文孔的裝備部位。 */
const RUNE_SLOTS: ReadonlySet<GearSlotKind> = new Set([
  GearSlotKind.Weapon, GearSlotKind.Shield, GearSlotKind.Armor, GearSlotKind.Garment, GearSlotKind.Shoes,
]);

/** 符文的空孔使用 null，卡片另兼容舊制的 0。 */
export function forgeSocketContents(gear: ForgeSocketGear, kind: ForgeSocketKind): readonly (number | string | null)[] {
  switch (kind) {
    case ForgeSocketKind.Card: return gear.cards.map((card) => card || null);
    case ForgeSocketKind.Jewel: return [];
    case ForgeSocketKind.Rune: return gear.runes ?? [];
  }
}

/** 按有效品質和部位查開孔上限。 */
export function forgeSocketLimit(quality: ForgeQuality, slot: GearSlotKind, kind: ForgeSocketKind): number {
  const rule = FORGE_QUALITIES[quality];
  switch (kind) {
    case ForgeSocketKind.Card: return rule.cardSockets[slot === GearSlotKind.Weapon ? 0 : 1];
    case ForgeSocketKind.Jewel: return 0;
    case ForgeSocketKind.Rune: return RUNE_SLOTS.has(slot) ? rule.runeSockets : 0;
  }
}

/** 待選詞及未鑑定裝備不能開孔或變更鑲嵌物。 */
export function forgeSocketQuality(gear: ForgeSocketGear): ForgeQuality | undefined {
  if (gear.baseProgress && !gear.unid) return (gear.quality ?? 0) as ForgeQuality;
  const state = readForgeState(gear);
  if (gear.unid || !state || state.pending || state.reroll || gear.qualityUpgrade?.craft?.pending) return undefined;
  return forgeQualityForState(state, gear.refine ?? 0);
}

/** 回傳下一孔的材料及金額，滿孔仍保留數量供介面顯示。 */
export function quoteForgeSocket(gear: ForgeSocketGear, kind: ForgeSocketKind): ForgeSocketQuote | undefined {
  const quality = forgeSocketQuality(gear);
  const slot = getEquipmentById(gear.itemId)?.slot;
  if (quality === undefined || !slot) return undefined;
  const opened = forgeSocketContents(gear, kind).length;
  const limit = gear.baseProgress
    ? kind === ForgeSocketKind.Card ? BASE_LIMITS[gear.baseProgress.tier].cards : BASE_LIMITS[gear.baseProgress.tier].runes
    : forgeSocketLimit(quality, slot, kind);
  const next = opened + 1;
  switch (kind) {
    case ForgeSocketKind.Card: return { kind, quality, opened, limit, count: 1, zeny: 120 * next, material: 1011 };
    case ForgeSocketKind.Jewel: return undefined;
    case ForgeSocketKind.Rune: return { kind, quality, opened, limit, count: 2 * next, zeny: 400 * next };
  }
}

/** 取得一件鑲嵌物的完整退回費用。 */
export const FORGE_SOCKET_REMOVAL_COST: Readonly<Record<ForgeSocketKind, number>> = {
  [ForgeSocketKind.Card]: 100,
  [ForgeSocketKind.Jewel]: 0,
  [ForgeSocketKind.Rune]: 300,
};
