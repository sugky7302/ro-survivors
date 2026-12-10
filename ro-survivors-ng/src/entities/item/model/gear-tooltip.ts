/**
 * 裝備提示的共用內容建構器。
 * 角色視窗裝備欄、背包、鐵匠、珠寶商與比較視窗都使用同一份結構，
 * 避免各處自行拼字串而出現格式或標記不一致（使用者 2026-12-09）。
 */

import type { DetailFooter, QualityTooltipContent } from '@shared/ui';
import type { Translator } from '@shared/lib/i18n';

import { getEffectiveItemTier, getEquipmentById, getRarityByIndex } from './equipment.rules';
import type { GearInstance } from './types';
import { computeRefinedBaseStats } from './refine.rules';
import { EQUIPMENT_SLOTS } from './rarity';
import { EquipmentSlotId } from './item-identifiers';
import { buildGearAffixLines, formatGearAffixLine } from './gear-affix-lines';
import { FORGE_QUALITIES, ForgeQuality } from './forge.data';
import { forgeQualityAt, readForgeState } from './forge.rules';
/** 提示只需要讀取裝備的顯示欄位，存檔格式與裝備模組的實例都可直接傳入。 */
export type GearTooltipGear = Pick<
  GearInstance, 'itemId' | 'quality' | 'tier' | 'refine' | 'forge' | 'cards'
> & { readonly affixes?: readonly unknown[]; readonly affixPoolRules?: 1 | 2 };

/** 各欄位顯示名稱的語言 key；裝備提示與面板共用同一組。 */
export const GEAR_SLOT_LABEL_KEYS: Readonly<Record<EquipmentSlotId, string>> = {
  [EquipmentSlotId.HeadTop]: 'equipment.slot.headTop',
  [EquipmentSlotId.HeadMid]: 'equipment.slot.headMid',
  [EquipmentSlotId.HeadLow]: 'equipment.slot.headLow',
  [EquipmentSlotId.Armor]: 'equipment.slot.armor',
  [EquipmentSlotId.Weapon]: 'equipment.slot.weapon',
  [EquipmentSlotId.Shield]: 'equipment.slot.shield',
  [EquipmentSlotId.Garment]: 'equipment.slot.garment',
  [EquipmentSlotId.Shoes]: 'equipment.slot.shoes',
  [EquipmentSlotId.Acc1]: 'equipment.slot.accessory',
  [EquipmentSlotId.Acc2]: 'equipment.slot.accessory',
};

/** 由裝備定義找出它屬於哪個欄位；找不到時退回武器欄位。 */
export function gearSlotId(gear: Pick<GearTooltipGear, 'itemId'>): EquipmentSlotId {
  const def = getEquipmentById(gear.itemId);
  return EQUIPMENT_SLOTS.find((slot) => slot.gear === def?.slot)?.id ?? EquipmentSlotId.Weapon;
}

/** 建立裝備提示所需的已翻譯素材。 */
export interface GearTooltipInput {
  readonly gear: GearTooltipGear;
  /** 已翻譯的裝備名稱。 */
  readonly title: string;
  /** 實際顯示的裝備欄位。省略時由裝備定義取得部位。 */
  readonly slotId?: EquipmentSlotId;
  /** 裝備分數；未提供時不顯示該列。 */
  readonly score?: number;
  /** 裝備圖示網址。 */
  readonly icon?: string;
  /** 已翻譯的鑲嵌內容；`null` 代表空孔。未提供時不顯示鑲嵌列。 */
  readonly sockets?: readonly (string | null)[];
  /** 角色面板提供逐孔圖示與分數標籤。商人提示可以繼續使用摘要列。 */
  readonly detailFooter?: DetailFooter;
}

/** 裝備分數與插槽列使用的固定文字。 */
const LABEL_KEYS = {
  score: 'equipment.tooltip.score',
  sockets: 'equipment.tooltip.sockets',
  socketed: 'equipment.tooltip.socketed',
  empty: 'equipment.tooltip.empty',
} as const;

/** 基礎攻防的單行摘要，例如「+25 ATK · DEF 2」；沒有數值時回傳空字串。 */
export function gearBaseStatsSummary(gear: GearTooltipGear): string {
  const stats = computeRefinedBaseStats(gear);
  const parts: string[] = [];
  if (stats.atk > 0) parts.push(`+${stats.atk} ATK`);
  if (stats.matk > 0) parts.push(`+${stats.matk} MATK`);
  if (stats.def > 0) parts.push(`DEF ${Math.round(stats.def)}`);
  return parts.join(' · ');
}

/** 顯示品質、Tier 與部位。鑄造裝備使用目前精煉階級的品質。 */
export function gearMetaText(gear: GearTooltipGear, t: Translator, slotId = gearSlotId(gear)): string {
  const forge = readForgeState(gear);
  const forgeQuality = forge ? forgeQualityAt(forge.startQuality, gear.refine ?? 0)
    : gear.quality === ForgeQuality.Poor ? ForgeQuality.Poor : undefined;
  const qualityKey = forgeQuality !== undefined
    ? `equipment.forge.quality.${FORGE_QUALITIES[forgeQuality].key}`
    : getRarityByIndex(gear.quality ?? 0).name;
  const quality = t(qualityKey);
  const slotLabel = t(GEAR_SLOT_LABEL_KEYS[slotId]);
  const tier = `Tier ${getEffectiveItemTier(gear)}`;
  return [quality, tier, slotLabel].filter(Boolean).join(' · ');
}

/**
 * 建立完整裝備提示：名稱、品質、Tier、部位、GS、基礎數值、全部屬性與插槽。
 * 屬性行沿用 `◆`（固定）與 `◇`（隨機）標記，但不含項目符號與圖例。
 */
export function gearTooltipContent(input: GearTooltipInput, t: Translator): QualityTooltipContent {
  const { gear } = input;
  const affixes = buildGearAffixLines(gear, t, (id) => id).map(formatGearAffixLine);
  const sockets = input.sockets;
  const filled = sockets?.filter((entry) => entry !== null).length ?? 0;
  const rows = input.detailFooter ? [] : [
    ...(input.score === undefined ? [] : [{ label: t(LABEL_KEYS.score), value: String(input.score) }]),
    ...(sockets === undefined ? [] : [{ label: t(LABEL_KEYS.sockets), value: `${filled}/${sockets.length}` }]),
    ...(sockets === undefined ? [] : [{
      label: t(LABEL_KEYS.socketed),
      value: filled > 0 ? sockets.filter((entry) => entry !== null).join(', ') : t(LABEL_KEYS.empty),
    }]),
  ];
  return {
    title: input.title,
    quality: gear.quality === ForgeQuality.Poor ? ForgeQuality.Poor : getRarityByIndex(gear.quality).index,
    body: {
      ...(input.icon ? { icon: input.icon } : {}),
      subtitle: gearMetaText(gear, t, input.slotId),
      // 裝備提示不使用項目符號，行首直接是 ◆／◇。
      plainLines: true,
      lines: [gearBaseStatsSummary(gear), ...affixes].filter(Boolean),
      ...(rows.length ? { rows } : {}),
      ...(input.detailFooter ? { detailFooter: input.detailFooter } : {}),
    },
  };
}
