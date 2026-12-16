import {
  FORGE_QUALITIES, FORGE_RANDOM_STATS, FORGE_MAX_REFINE, FORGE_SHIELD_SKILLS,
} from './forge.catalog';
import { ForgeQuality } from './forge.constants';
import { forgeAffixAt, forgeChoices, isForgeBase, materializeForge, rollKey, type ForgeRoll } from './forge.rules';
import { innateEffectKeys } from './affix-overlap.rules';
import { getEquipmentById, getCardSlotCount, getTierDefinition } from './equipment.rules';
import { GearSlotKind, type GearAffix, type GearInstance } from './equipment.types';

/** 轉換使用的舊實例欄位可包含尚未解讀的匯入詞條。 */
type LegacyForgeGear = Omit<GearInstance, 'affixes' | 'jewels'> & {
  readonly unid?: boolean;
  readonly owner?: string;
  readonly affixes?: readonly unknown[];
  readonly jewels?: readonly unknown[];
};

/** 預覽當前裝備的品質、可保留詞條及依原順序完整拆卸的孔位。 */
export interface ForgeConversionPreview {
  readonly start: ForgeQuality;
  readonly quality: ForgeQuality;
  readonly level: number;
  readonly rolls: readonly ForgeRoll[];
  readonly keepLimit: number;
  readonly cards: readonly (number | null)[];
  readonly jewels: readonly (string | null)[];
  readonly returnedCards: readonly number[];
  readonly returnedJewels: readonly string[];
}

/** 將舊詞條的原始數值定位到新品質合法數值。 */
function legacyRoll(affix: GearAffix, quality: ForgeQuality, tierMultiplier: number): ForgeRoll {
  const normalized = affix.value / tierMultiplier;
  const matches = [0, 0.75].flatMap((tierRoll) => Array.from({ length: 8 }, (_, index) => {
    const roll = { stat: affix.stat, skill: affix.skill, tierRoll, valueRoll: (index + 0.5) / 8 };
    return { roll, distance: Math.abs(forgeAffixAt(quality, roll).value - normalized) };
  }));
  return matches.reduce((best, match) => match.distance < best.distance ? match : best).roll;
}

/** 辨識能以原效果和目標轉成測試盾牌新詞條的舊值。 */
function canMapLegacyAffix(value: unknown): value is GearAffix {
  if (!value || typeof value !== 'object') return false;
  const affix = value as Partial<GearAffix>;
  if (typeof affix.value !== 'number' || !Number.isFinite(affix.value) || affix.value <= 0) return false;
  return affix.stat === 'skill'
    ? (FORGE_SHIELD_SKILLS as readonly (string | undefined)[]).includes(affix.skill)
    : (FORGE_RANDOM_STATS as readonly unknown[]).includes(affix.stat);
}

/** 建立純預覽，取消時庫存完全保留。需要額外孔位時列出尾端返還。 */
export function previewForgeConversion(gear: LegacyForgeGear, legacyJewelSlots: number): ForgeConversionPreview | undefined {
  const start = gear.quality ?? ForgeQuality.Common;
  const level = gear.refine ?? 0;
  if (gear.baseProgress || !isForgeBase(gear.itemId) || gear.forge !== undefined || gear.qualityUpgrade || gear.unid || gear.owner ||
      !Number.isInteger(start) || start < ForgeQuality.Poor || start > ForgeQuality.Artifact ||
      !Number.isInteger(level) || level < 0 || level > FORGE_MAX_REFINE) return undefined;
  const quality = start as ForgeQuality;
  const rule = FORGE_QUALITIES[quality];
  const cardLimit = rule.cardSockets[getEquipmentById(gear.itemId)?.slot === GearSlotKind.Weapon ? 0 : 1];
  const cards = Array.from({ length: Math.max(gear.cards.length, getCardSlotCount(gear.itemId, start)) },
    (_, index) => gear.cards[index] ?? null);
  const jewels = Array.from({ length: Math.max(gear.jewels?.length ?? 0, legacyJewelSlots) }, (_, index) => {
    const value = gear.jewels?.[index];
    return typeof value === 'string' ? value : null;
  });
  const rolls = new Map<string, ForgeRoll>();
  for (const affix of gear.affixes ?? []) {
    if (!canMapLegacyAffix(affix) || (affix.stat === 'skill' && !rule.specialLimit)) continue;
    const roll = legacyRoll(affix, quality, getTierDefinition(gear.tier).mult);
    if (!rolls.has(rollKey(roll))) rolls.set(rollKey(roll), roll);
  }
  return {
    start: start as ForgeQuality, quality, level, rolls: [...rolls.values()], keepLimit: rule.random,
    cards: cards.slice(0, cardLimit),
    jewels: [],
    returnedCards: cards.slice(cardLimit).filter((card): card is number => card !== null),
    returnedJewels: jewels.filter((jewel): jewel is string => jewel !== null),
  };
}

/** 以預覽核對保留詞條與特殊額度。 */
export function canConfirmForgeConversion(preview: ForgeConversionPreview, keep: ReadonlySet<number>): boolean {
  const specialLimit = FORGE_QUALITIES[preview.quality].specialLimit;
  const specials = preview.rolls.filter((roll) => roll.stat === 'skill').length;
  const necessary = Math.min(preview.keepLimit, preview.rolls.length - Math.max(0, specials - specialLimit));
  const chosen = [...keep].map((index) => preview.rolls[index]);
  return chosen.length === necessary && chosen.every(Boolean) &&
    chosen.filter((roll) => roll?.stat === 'skill').length <= specialLimit;
}

/** 完成轉換並保存原實例欄位以及首個尚待選擇的欄位。 */
export function confirmForgeConversion<G extends LegacyForgeGear>(
  gear: G, preview: ForgeConversionPreview, keep: ReadonlySet<number>, rng: () => number,
): G | undefined {
  if (gear.forge !== undefined || !canConfirmForgeConversion(preview, keep)) return undefined;
  const rolls = preview.rolls.filter((_, index) => keep.has(index));
  const pending = rolls.length < preview.keepLimit
    ? { level: preview.level, conversion: true as const, choices: forgeChoices(preview.quality, rolls, rng, innateEffectKeys(gear.itemId)) }
    : undefined;
  return materializeForge({ ...gear, cards: preview.cards, jewels: preview.jewels }, preview.level, {
    version: 1, startQuality: preview.start, refineQuality: preview.quality, failures: 0, rolls,
    legacy: { quality: gear.quality, refine: gear.refine, cards: gear.cards, jewels: gear.jewels, affixes: gear.affixes },
    ...(pending ? { pending } : {}),
  });
}
