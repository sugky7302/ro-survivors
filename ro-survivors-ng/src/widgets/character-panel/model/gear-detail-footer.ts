import type { GearInstance } from '@entities/account-stash';
import { cardNameKey, getCardArtworkId, getCardArtworkPath, getCardById, getExpandedCardById } from '@entities/card';
import { getCardSlotCount, isRuneId, RUNES } from '@entities/item';
import {
  getJewelSocketCount, JEWEL_BASIC_SKILL_PREFIX, JEWEL_COLOR_META, JEWEL_FIXED_STAT_LABELS,
  JewelColor, parseJewelKey, type FixedJewelStatKey, type JewelUtilityKind,
} from '@entities/jewel';
import { resolveManifestCardImageUrl, resolveManifestIconUrl, type AssetManifest } from '@shared/lib/assets';
import { localeKeySegment, type Translator } from '@shared/lib/i18n';
import type { DetailFooter, DetailIconRow } from '@shared/ui';

/** 使用既有的五語寶石名稱，與珠寶商的顏色選單一致。 */
const JEWEL_NAME_KEYS: Readonly<Record<JewelColor, string>> = {
  [JewelColor.Emerald]: 'npc.jeweler.color.emerald',
  [JewelColor.Ruby]: 'npc.jeweler.color.ruby',
  [JewelColor.Citrine]: 'npc.jeweler.color.citrine',
  [JewelColor.Topaz]: 'npc.jeweler.color.topaz',
  [JewelColor.Aquamarine]: 'npc.jeweler.color.aquamarine',
};

const JEWEL_STAT_KEYS: Readonly<Partial<Record<FixedJewelStatKey, string>>> = {
  crit: 'equipment.affix.crit',
  cd: 'equipment.affix.cd',
  area: 'equipment.affix.area',
  critDmg: 'equipment.affix.critMult',
  hp: 'equipment.affix.hp',
  regen: 'equipment.affix.regen',
  dr: 'equipment.affix.damageReduction',
};

const JEWEL_SKILL_ASPECT_KEYS: Readonly<Record<JewelUtilityKind, string>> = {
  haste: 'wiki.skillAspect.cd',
  area: 'wiki.skillAspect.area',
  reach: 'wiki.skillAspect.reach',
  pierce: 'wiki.skillAspect.pierce',
};

/** 按孔位順序回傳卡片。補齊舊存檔省略的空槽，並將舊制的 0 視為空槽。 */
export function gearCardContents(gear: GearInstance): readonly (number | null)[] {
  const count = Math.max(gear.cards.length, getCardSlotCount(gear.itemId, gear.quality, gear));
  return Array.from({ length: count }, (_, i) => gear.cards[i] || null);
}

/** 依已鑲入的卡片選擇原作卡面或擴充卡面。未知卡片可依編號辨識。 */
function cardRow(id: number | null, manifest: AssetManifest | null, t: Translator): DetailIconRow {
  if (id === null) return { label: t('equipment.tooltip.emptyCardSlot'), shape: 'card', filled: false };
  const expanded = getExpandedCardById(id);
  const art = expanded ? getCardArtworkPath(id) : manifest && resolveManifestCardImageUrl(manifest, getCardArtworkId(id));
  return {
    label: expanded || getCardById(id) ? t(cardNameKey(id)) : `#${id}`,
    icon: art || (manifest && resolveManifestIconUrl(manifest, 'card')),
    shape: 'card',
    filled: true,
  };
}

/** 顯示寶石本身、對應能力及顏色。未知的舊存檔鍵保留原值。 */
function jewelRow(key: unknown, manifest: AssetManifest | null, t: Translator): DetailIconRow {
  if (typeof key !== 'string' || !key) return { label: t('equipment.tooltip.emptyInlay'), shape: 'gem', filled: false };
  const parsed = parseJewelKey(key);
  if (!parsed) return { label: key, shape: 'gem', filled: true };
  const meta = JEWEL_COLOR_META[parsed.color];
  const effect = parsed.color === JewelColor.Ruby || parsed.color === JewelColor.Citrine
    ? t(parsed.what.startsWith(JEWEL_BASIC_SKILL_PREFIX)
        ? 'equipment.affix.basic' : `skill.${localeKeySegment(parsed.what)}.name`)
    : t(JEWEL_STAT_KEYS[parsed.what as FixedJewelStatKey] ?? JEWEL_FIXED_STAT_LABELS[parsed.what as FixedJewelStatKey]);
  const utility = parsed.util ? ` (${t(JEWEL_SKILL_ASPECT_KEYS[parsed.util])})` : '';
  return {
    label: `${t(JEWEL_NAME_KEYS[parsed.color])} · ${effect}${utility}`,
    icon: manifest && resolveManifestIconUrl(manifest, meta.icon),
    shape: 'gem',
    filled: true,
  };
}

/** 組合角色面板的逐孔資訊。舊制孔數依品質與階級，新制只顯示已開孔位。 */
export function buildGearDetailFooter(
  gear: GearInstance, score: number, manifest: AssetManifest | null, t: Translator,
): DetailFooter {
  const jewelCount = gear.forge === undefined
    ? Math.max(gear.jewels?.length ?? 0, getJewelSocketCount(gear.tier ?? 1, gear.quality ?? 0))
    : gear.jewels?.length ?? 0;
  return {
    rows: [
      ...gearCardContents(gear).map((id) => cardRow(id, manifest, t)),
      ...Array.from({ length: jewelCount }, (_, i) => jewelRow(gear.jewels?.[i], manifest, t)),
      ...(gear.runes ?? []).map((id): DetailIconRow => ({
        label: t(!id ? 'equipment.tooltip.emptyInlay' : isRuneId(id) ? RUNES[id].nameKey : 'equipment.rune.unknown'),
        shape: 'gem',
        filled: !!id,
      })),
    ],
    badge: t('equipment.tooltip.gsBadge', { score }),
  };
}
