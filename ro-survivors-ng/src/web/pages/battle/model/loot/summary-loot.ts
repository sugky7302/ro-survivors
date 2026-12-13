import type { JobId } from '@game/jobs';
import {
  CARD_FILTER_SLOTS, getCardArtworkId, getCardArtworkPath, getCardById, getExpandedCardById,
  isExpandedCard, JEWEL_COLOR_META, JEWEL_FIXED_STAT_LABELS, JEWEL_UTILITY_LABELS, getJewelValue,
  parseJewelKey, JewelColor,
} from '@game/items';
import { translateItemAssetName } from '@web/ui/item';
import type { GearAffix } from '@game/equipment';
import { getRarityByIndex } from '@web/shared/rarity';
import { PET_CATALOG } from '@game/inventory';
import { FESTIVAL_BALL_CARD_SOURCES, type BattleSummary, getActiveSkillSpec, QUALITY_EPIC } from '@game/stages';
import {
  resolveManifestCardImageUrl, resolveManifestIconUrl, resolveManifestItemIconUrl, type AssetManifest,
} from '@web/adapters/assets';
import { formatLocale, type Locale, type Translator } from '@web/adapters/locale';
import { buildGearTooltip } from '@web/ui/inspect-gear';
import type { SummaryLootItemView } from '@web/ui/pause-summary';

/** 略過舊存檔中缺少數值或屬性名稱的詞綴。 */
function isGearAffix(value: unknown): value is GearAffix {
  return (
    value !== null &&
    typeof value === 'object' &&
    typeof (value as { stat?: unknown }).stat === 'string' &&
    typeof (value as { value?: unknown }).value === 'number'
  );
}

/** 由本局戰利品組裝暫停與結算畫面的圖示和提示。 */
export function buildSummaryLootItems(
  summary: Pick<BattleSummary, 'lootGear' | 'lootCards' | 'lootJewels' | 'runBalls' | 'lootEggs'>,
  manifest: AssetManifest | null,
  translate: Translator,
  locale: Locale = 'es',
  job: JobId = 'swordsman',
): { readonly items: readonly SummaryLootItemView[]; readonly cards: readonly SummaryLootItemView[] } {
  const items: SummaryLootItemView[] = [];
  const cards: SummaryLootItemView[] = [];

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

  for (const jewelKey of summary.lootJewels) {
    const parsed = parseJewelKey(jewelKey);
    if (!parsed) continue;
    const meta = JEWEL_COLOR_META[parsed.color];
    const effect = JEWEL_FIXED_STAT_LABELS[parsed.what as keyof typeof JEWEL_FIXED_STAT_LABELS] ??
      getActiveSkillSpec(parsed.what)?.name ?? parsed.what;
    const label = translate(effect);
    const utility = parsed.util ? translate(JEWEL_UTILITY_LABELS[parsed.util]) : '';
    const value = getJewelValue(parsed);
    const flat = parsed.color === JewelColor.Emerald || parsed.what === 'hp' || parsed.what === 'regen';
    const number = new Intl.NumberFormat(formatLocale(locale, 'interface'), {
      style: flat ? 'decimal' : 'percent', maximumFractionDigits: 0, signDisplay: 'always',
    });
    items.push({
      icon: manifest ? (resolveManifestIconUrl(manifest, meta.icon) ?? '') : '',
      title: `${translate(meta.name)} (${label})`,
      quality: parsed.quality,
      subtitle: translate(getRarityByIndex(parsed.quality).name),
      details: [`${number.format(value)} ${label}${utility ? ` · ${utility}` : ''}`],
    });
  }

  for (const ballIndex of summary.runBalls) {
    const ball = FESTIVAL_BALL_CARD_SOURCES.find((source) => source.ballIndex === ballIndex);
    if (!ball) continue;
    const names = ball.cardIds.map((id) => {
      const card = getCardById(id) ?? getExpandedCardById(id);
      return card ? translate(card.englishName ?? card.name) : `#${id}`;
    });
    items.push({
      icon: manifest ? (resolveManifestItemIconUrl(manifest, ball.itemId) ?? '') : '',
      title: translate(ball.nameKey),
      quality: 0,
      subtitle: translate('battle.ui.festival'),
      details: [translate('battle.ui.canDrop'), ...names],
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
