import type { JobId } from '@game/jobs';
import { type GearInstance, PET_CATALOG } from '@game/inventory';
import { getCardArtworkId, getCardArtworkPath, getCardById, getExpandedCardById } from '@game/items';
import { translateItemAssetName } from '@web/ui/item';
import { getEquipmentById } from '@game/equipment';
import {
  resolveManifestCardImageUrl, resolveManifestIconUrl, resolveManifestItemIconUrl, type AssetManifest,
} from '@web/adapters/assets';
import type { Locale, Translator } from '@web/adapters/locale';
import { buildGearTooltip } from '@web/ui/inspect-gear';
import type { DropRevealItemView } from '@web/ui/drop-reveal';
import type { BattleEvent } from '@game';

/** 只接受待揭曉的掉落事件。 */
type DropRevealEvent = Extract<BattleEvent, { type: 'drop_reveal' }>;

/** 由模擬器 `drop_reveal` 事件組裝 `DropRevealItemView`（供 `<app-drop-reveal>` 顯示）。 */
export function buildDropRevealItemView(
  event: DropRevealEvent,
  manifest: AssetManifest | null,
  translate: Translator = (k) => k,
  locale: Locale = 'es',
  gear?: GearInstance,
  job: JobId = 'swordsman',
): DropRevealItemView {
  if (event.kind === 'card') {
    const baseCard = getCardById(event.itemId);
    const expandedCard = baseCard ? undefined : getExpandedCardById(event.itemId);
    const card = baseCard ?? expandedCard;
    const nameKey = card?.name ?? manifest?.cards[String(event.itemId)]?.name ?? `#${event.itemId}`;
    const artUrl = expandedCard
      ? getCardArtworkPath(event.itemId)
      : manifest
        ? (resolveManifestCardImageUrl(manifest, getCardArtworkId(event.itemId)) ?? undefined)
        : undefined;
    const iconUrl = manifest
      ? (resolveManifestIconUrl(manifest, 'card') ?? undefined)
      : undefined;
    const details = [
      ...(card?.bonuses.map((bonus) => ({ key: bonus.text })) ?? []),
      ...(expandedCard?.attackModifiers ?? [])
        .filter((m): m is typeof m & { readonly text: string } => Boolean(m.text))
        .map((m) => ({ key: m.text })),
      ...(expandedCard?.defenseModifiers ?? [])
        .filter((m): m is typeof m & { readonly text: string } => Boolean(m.text))
        .map((m) => ({ key: m.text })),
    ];
    return {
      id: event.id,
      nameKey,
      name: card ? translate(nameKey) : nameKey,
      kind: 'card',
      quality: event.quality,
      ...(artUrl ? { artUrl } : {}),
      ...(iconUrl ? { iconUrl } : {}),
      ...(details.length ? { details } : {}),
    };
  }

  if (event.kind === 'egg') {
    const pet = PET_CATALOG.find((p) => p.egg === event.itemId);
    const nameKey = manifest?.items[String(event.itemId)]?.name ?? pet?.id ?? `#${event.itemId}`;
    const iconUrl = manifest
      ? (resolveManifestItemIconUrl(manifest, event.itemId) ?? undefined)
      : undefined;
    return {
      id: event.id,
      nameKey,
      name: translateItemAssetName(event.itemId, nameKey, translate),
      kind: 'egg',
      quality: event.quality,
      ...(iconUrl ? { iconUrl } : {}),
      details: [{ key: 'battle.ui.itHatchesWhenTheRunEndsTakeItAlongFromTheCharacterSPets' }],
    };
  }

  const item = gear ?? { ...event, uid: event.id, cards: [] };
  const tooltip = buildGearTooltip(item, job, manifest, translate, locale);
  return {
    id: event.id,
    nameKey: getEquipmentById(event.itemId)?.name ?? tooltip.title,
    name: tooltip.title,
    kind: 'gear',
    quality: event.quality,
    gearTooltip: tooltip,
  };
}
