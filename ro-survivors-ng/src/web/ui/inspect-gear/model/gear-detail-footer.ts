import { getCardSlotCount } from '@game/equipment';
import type { GearInstance } from '@game/inventory';
import {
  cardNameKey, collectCardBonusTexts, getCardArtworkId, getCardArtworkPath, getCardById,
  getExpandedCardById,
} from '@game/items';
import { resolveManifestCardImageUrl, resolveManifestIconUrl, type AssetManifest } from '@web/adapters/assets';
import { type Locale, type Translator } from '@web/adapters/locale';
import type { DetailFooter, DetailIconRow } from '@web/ui/controls';

/** 按孔位順序回傳卡片。補齊舊存檔省略的空槽，並將舊制的 0 視為空槽。 */
function gearCardContents(gear: GearInstance): readonly (number | null)[] {
  const count = Math.max(gear.cards.length, getCardSlotCount(gear.itemId, gear.quality, gear));
  return Array.from({ length: count }, (_, i) => gear.cards[i] || null);
}

/** 依已鑲入的卡片選擇原作卡面或擴充卡面。未知卡片可依編號辨識。 */
function cardRow(id: number | null, manifest: AssetManifest | null, t: Translator): DetailIconRow {
  if (id === null) return { label: t('equipment.tooltip.emptyCardSlot'), shape: 'card', filled: false };
  const expanded = getExpandedCardById(id);
  const card = expanded ?? getCardById(id);
  const art = expanded ? getCardArtworkPath(id) : manifest && resolveManifestCardImageUrl(manifest, getCardArtworkId(id));
  return {
    label: card ? t(cardNameKey(id)) : `#${id}`,
    quality: card ? card.tier - 1 : undefined,
    bonus: card ? collectCardBonusTexts(card).map((text) => t(text)).join(' · ') : undefined,
    icon: art || (manifest && resolveManifestIconUrl(manifest, 'card')),
    shape: 'card',
    filled: true,
  };
}

/** 組合裝備提示的逐孔資訊。舊制孔數依品質與階級，新制只顯示已開孔位。 */
export function buildGearDetailFooter(
  gear: GearInstance, score: number, manifest: AssetManifest | null, t: Translator, _locale: Locale,
): DetailFooter {
  return {
    rows: [
      ...gearCardContents(gear).map((id) => cardRow(id, manifest, t)),
      ...(gear.runes ?? []).map((id): DetailIconRow => {
        if (!id) return { label: t('equipment.tooltip.emptyInlay'), shape: 'gem', filled: false };
        const rune = isRuneId(id) ? RUNES[id] : undefined;
        const talent = gear.baseProgress && RUNE_TALENTS.find(node => node.rune === id);
        return {
          label: t(talent?.name ?? rune?.nameKey ?? 'equipment.rune.unknown'),
          shape: 'gem',
          filled: true,
          quality: gear.quality,
          bonus: talent ? t('talent.pool.card') : rune ? t(rune.effectKey) : undefined,
        };
      }),
    ],
    badge: t('equipment.tooltip.gsBadge', { score }),
  };
}
