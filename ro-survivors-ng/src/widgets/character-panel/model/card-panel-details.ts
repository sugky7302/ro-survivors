import type { GearInstance } from '@entities/account-stash';
import {
  collectCardBonusTexts,
  getCardArtworkId,
  getCardArtworkPath,
  getOriginalCardExpandedStatusInflicts,
  isExpandedCard,
  type CardDefinition,
} from '@entities/card';
import { getCardSlotCount } from '@entities/item';
import { resolveAssetUrl, type AssetManifest } from '@shared/lib/assets';

/** 取得卡片頁及插卡提示共用的效果語系鍵。 */
export function cardPanelEffects(card: CardDefinition, expanded: boolean) {
  return {
    bonusTexts: collectCardBonusTexts(card).map((_, index) => `card.${card.id}.effect.${index + 1}`),
    expandedExtraTexts: getOriginalCardExpandedStatusInflicts(card.id, expanded)
      .filter(({ text }) => Boolean(text))
      .map((_, index) => `card.${card.id}.expandedEffect.${index + 1}`),
  };
}

/** 讀取卡片的立繪。原作素材須出現在素材索引中。 */
export function cardPanelImage(cardId: number, manifest: AssetManifest | null): string | null {
  if (isExpandedCard(cardId)) return getCardArtworkPath(cardId);
  return manifest?.cards[String(getCardArtworkId(cardId))] ? resolveAssetUrl(getCardArtworkPath(cardId)) : null;
}

/** 整理全部已開卡槽。保留舊存檔已使用的索引，未寫入的空卡槽補為 null。 */
export function gearCardSlots(gear: GearInstance): readonly (number | null)[] {
  const count = Math.max(gear.cards.length, getCardSlotCount(gear.itemId, gear.quality ?? 0, gear));
  return Array.from({ length: count }, (_, index) => gear.cards[index] ?? null);
}
