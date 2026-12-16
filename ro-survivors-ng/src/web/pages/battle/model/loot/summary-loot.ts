import type { JobId } from '@game/jobs';
import {
  CARD_FILTER_SLOTS, getCardArtworkId, getCardArtworkPath, getCardById, getExpandedCardById,
  isExpandedCard,
} from '@game/items';
import { translateItemAssetName } from '@web/ui/item';
import type { GearAffix } from '@game/equipment';
import { PET_CATALOG } from '@game/inventory';
import { FESTIVAL_RECIPES, FESTIVAL_FRAGMENT_IDS, type BattleSummary, QUALITY_EPIC } from '@game/stages';
import {
  resolveManifestCardImageUrl, resolveManifestIconUrl, resolveManifestItemIconUrl, type AssetManifest,
} from '@web/adapters/assets';
import { type Locale, type Translator } from '@web/adapters/locale';
import { buildGearTooltip } from '@web/ui/inspect-gear';
import type { SummaryLootItemView } from '@web/ui/pause-summary';
import { describeFieldReward } from './field-reward-info';

/** 略過舊存檔中缺少數值或屬性名稱的詞綴。 */
function isGearAffix(value: unknown): value is GearAffix {
  return (
    value !== null &&
    typeof value === 'object' &&
    typeof (value as { stat?: unknown }).stat === 'string' &&
    typeof (value as { value?: unknown }).value === 'number'
  );
}

/** 詞綴碎片與底材石沒有道具編號，改用現有圖示庫中的對應圖示；材料沿用道具圖示。 */
function fieldRewardIcon(
  manifest: AssetManifest,
  kind: 'materials' | 'baseStones' | 'affixShards',
  id: string,
): string | null {
  if (kind === 'materials') return resolveManifestItemIconUrl(manifest, id);
  return resolveManifestIconUrl(manifest, kind === 'affixShards' ? 'sp_amethyst_fragment' : `acc_stone_${id}`)
    ?? resolveManifestIconUrl(manifest, 'acc_stone_1');
}

/** 由本局戰利品組裝暫停與結算畫面的圖示和提示。 */
export function buildSummaryLootItems(
  summary: Pick<BattleSummary, 'fieldRewards' | 'lootGear' | 'lootCards' | 'lootJewels' | 'runBalls' | 'lootEggs'>,
  manifest: AssetManifest | null,
  translate: Translator,
  locale: Locale = 'es',
  job: JobId = 'swordsman',
): { readonly items: readonly SummaryLootItemView[]; readonly cards: readonly SummaryLootItemView[] } {
  const items: SummaryLootItemView[] = [];
  const cards: SummaryLootItemView[] = [];

  const field = summary.fieldRewards;
  if (field) {
    for (const key of ['materials', 'baseStones', 'affixShards'] as const) {
      for (const [id, amount] of Object.entries(field[key])) {
        const info = describeFieldReward(key, id, translate);
        items.push({
          icon: manifest ? (fieldRewardIcon(manifest, key, id) ?? '') : '',
          title: info.title + ' ×' + amount,
          quality: key === 'baseStones' ? 2 : 1,
          subtitle: info.subtitle,
          details: info.details,
        });
      }
    }
    if (field.salvaged) items.push({
      title: translate('stage.hunt.salvaged') + ' ×' + field.salvaged + ' · +' + field.salvaged * 10 + ' Zeny', quality: 0,
    });
  }

  for (const gear of summary.lootGear) {
    const visibleGear = { ...gear, affixes: gear.affixes?.filter(isGearAffix) };
    const tooltip = buildGearTooltip(visibleGear, job, manifest, translate, locale);
    items.push({
      title: tooltip.title,
      quality: tooltip.quality ?? 0,
      gearTooltip: tooltip,
    });
  }

  for (const cardId of summary.lootCards) {
    const expanded = getExpandedCardById(cardId);
    const card = getCardById(cardId) ?? expanded;
    const rawName = card?.englishName ?? card?.name ?? manifest?.cards[String(cardId)]?.name ?? `#${cardId}`;
    const icon = isExpandedCard(cardId)
      ? getCardArtworkPath(cardId)
      : manifest
        ? (resolveManifestCardImageUrl(manifest, getCardArtworkId(cardId)) ??
          resolveManifestIconUrl(manifest, 'card') ??
          '')
        : '';
    const descriptions = [
      ...(card?.bonuses ?? []),
      ...(expanded?.attackModifiers ?? []),
      ...(expanded?.defenseModifiers ?? []),
      ...(expanded?.statusInflicts ?? []),
      ...(expanded?.statusOnHitTaken ?? []),
    ].flatMap((effect) => effect.text ? [translate(effect.text)] : []);
    const slot = CARD_FILTER_SLOTS.find((entry) => entry.id === card?.compound);
    cards.push({
      icon,
      title: card ? translate(rawName) : rawName,
      quality: QUALITY_EPIC,
      subtitle: slot ? `${translate('battle.ui.slotsInto')} · ${translate(slot.label)}` : translate('battle.ui.card'),
      details: [...new Set(descriptions)],
    });
  }

  for (const ballIndex of summary.runBalls) {
    const recipe = FESTIVAL_RECIPES[ballIndex];
    if (!recipe) continue;
    items.push({
      icon: manifest ? (resolveManifestItemIconUrl(manifest, FESTIVAL_FRAGMENT_IDS[recipe.index]) ?? '') : '',
      title: translate(recipe.nameKey), quality: 0, subtitle: translate('battle.ui.festival'),
      details: [translate('festival.event.fragmentsUsedToCraftIncense')],
    });
  }

  for (const eggId of summary.lootEggs) {
    const pet = PET_CATALOG.find((p) => p.egg === eggId);
    const rawName = manifest?.items[String(eggId)]?.name ?? pet?.id ?? `#${eggId}`;
    items.push({
      icon: manifest ? (resolveManifestItemIconUrl(manifest, eggId) ?? '') : '',
      title: translateItemAssetName(eggId, rawName, translate),
      quality: QUALITY_EPIC,
      subtitle: translate('battle.ui.petEgg'),
      details: [translate('battle.ui.itHatchesWhenTheRunEndsTakeItAlongFromTheCharacterSPets')],
    });
  }

  return { items, cards };
}
