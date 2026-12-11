/**
 * 裝備提示的共用內容建構器。
 * 角色視窗裝備欄、背包、鐵匠、珠寶商與比較視窗都使用同一份結構，
 * 避免各處自行拼字串而出現格式或標記不一致（使用者 2026-12-09）。
 */

import type { DetailFooter, QualityTooltipContent } from '@shared/ui';
import type { Translator } from '@shared/lib/i18n';

import { getEffectiveItemTier, getEquipmentById, getRarityByIndex } from './equipment.rules';
import { affixTierRange } from './affix-tiers';
import { GearEffectKind, resolveGearEffects } from './gear-effects';
import type { GearAffix, GearInstance } from './types';
import { computeRefinedBaseStats } from './refine.rules';
import { EQUIPMENT_SLOTS } from './rarity';
import { EquipmentSlotId } from './item-identifiers';
import { buildGearAffixLines, formatGearAffixLine } from './gear-affix-lines';
import { FORGE_QUALITIES, ForgeQuality } from './forge.data';
import { forgeQualityForState, readForgeState } from './forge.rules';
/** 提示只需要讀取裝備的顯示欄位，存檔格式與裝備模組的實例都可直接傳入。 */
export type GearTooltipGear = Pick<
  GearInstance, 'itemId' | 'quality' | 'tier' | 'refine' | 'forge' | 'refinement' | 'cards' | 'gearEffects'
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
  /** 裝備分數與逐孔插槽。 */
  readonly detailFooter: DetailFooter;
}

/** 基礎攻防的單行摘要，例如「+25 ATK · DEF 2」；沒有數值時回傳空字串。 */
export function gearBaseStatsSummary(gear: GearTooltipGear): string {
  const stats = computeRefinedBaseStats(gear);
  const parts: string[] = [];
  if (stats.atk > 0) parts.push(`+${stats.atk} ATK`);
  if (stats.matk > 0) parts.push(`+${stats.matk} MATK`);
  if (stats.def > 0) parts.push(`DEF ${Math.round(stats.def)}`);
  return parts.join(' · ');
}

/** 顯示品質與部位。舊式精煉明細沿用 Tier，提示與清單可隱藏。 */
export function gearMetaText(
  gear: GearTooltipGear,
  t: Translator,
  slotId = gearSlotId(gear),
  options: { readonly hideTier?: boolean } = {},
): string {
  const forge = readForgeState(gear);
  const forgeQuality = forge ? forgeQualityForState(forge, gear.refine ?? 0)
    : gear.quality === ForgeQuality.Poor ? gear.quality : undefined;
  const qualityKey = forgeQuality !== undefined
    ? `equipment.forge.quality.${FORGE_QUALITIES[forgeQuality].key}`
    : getRarityByIndex(gear.quality ?? 0).name;
  const quality = t(qualityKey);
  const slotLabel = t(GEAR_SLOT_LABEL_KEYS[slotId]);
  const tier = options.hideTier ? undefined : `Tier ${getEffectiveItemTier(gear)}`;
  return [quality, tier, slotLabel].filter(Boolean).join(' · ');
}

/**
 * 建立裝備提示，含品質、部位、屬性、裝備效果及逐孔資訊。
 * 屬性行沿用 `◆`（固定）與 `◇`（隨機）標記，但不含項目符號與圖例。
 */
export function gearTooltipContent(input: GearTooltipInput, t: Translator): QualityTooltipContent {
  const { gear } = input;
  const affixes = buildGearAffixLines(gear, t, (id) => id).map(formatGearAffixLine);
  // 有階級的詞綴才套用新制限制。舊存檔可能有同品質的舊制詞綴。
  const hasTieredAffix = (gear.affixes as readonly GearAffix[] | undefined)
    ?.some((affix) => affix?.tier !== undefined);
  const levelLimited = hasTieredAffix && affixTierRange(gear.quality ?? 0, getEffectiveItemTier(gear)).clamped;
  const descriptions = resolveGearEffects(gear.gearEffects).map((effect) => ({
    label: t(`equipment.${effect.name}`),
    description: t(`equipment.${effect.desc}`),
    emphasized: effect.kind === GearEffectKind.Gameplay,
  }));
  return {
    title: input.title,
    quality: gear.quality === ForgeQuality.Poor
      ? gear.quality : getRarityByIndex(gear.quality).index,
    body: {
      gearItemId: gear.itemId,
      subtitle: gearMetaText(gear, t, input.slotId, { hideTier: true }),
      // 裝備提示不使用項目符號，行首直接是 ◆／◇。
      plainLines: true,
      lines: [gearBaseStatsSummary(gear), ...affixes].filter(Boolean),
      ...(levelLimited ? { note: t('equipment.tooltip.levelLimited') } : {}),
      ...(descriptions.length ? { descriptions } : {}),
      detailFooter: input.detailFooter,
    },
  };
}
