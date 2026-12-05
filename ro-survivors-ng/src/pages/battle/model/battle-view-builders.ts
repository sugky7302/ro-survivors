/**
 * 戰鬥頁面 HUD 局內道具列、小地圖區域名稱與結算畫面戰利品／DPS 檢視組裝純函式。
 * 來源對齊：
 * - 局內道具槽順序與上限：main-B5fPZH1M.js `Hi = ['potion', 'elixir', 'blessing', 'dish', 'deity']`、`df()`
 * - 節慶轉蛋球物品 ID 與名稱鍵：main-B5fPZH1M.js `Fc = [25761, 25764, 25759]`、`Xs`
 * - 小地圖區域名稱：main-B5fPZH1M.js `Th(stageId)`
 */

import { getCardById } from '@entities/card';
import { getEquipmentById } from '@entities/item';
import {
  JEWEL_COLOR_META,
  JEWEL_FIXED_STAT_LABELS,
  JEWEL_UTILITY_LABELS,
  parseJewelKey,
} from '@entities/jewel';
import { PET_CATALOG } from '@entities/pet';
import { getSpecialStageById, getStageById } from '@entities/stage';
import {
  resolveManifestCardImageUrl,
  resolveManifestIconUrl,
  resolveManifestItemIconUrl,
  type AssetManifest,
} from '@shared/lib/assets';
import type { RunItemHudView } from '@widgets/battle-hud';
import type { SummaryDpsView, SummaryLootItemView } from '@widgets/pause-summary';

import type { BattleSkillDamageEntry, BattleSummary } from './battle-state';
import { RUN_ITEM_SPECS } from './data/battle-tables.data';
import { getActiveSkillSpec } from './skill-executor';

/** 原作局內道具 5 格槽位順序（`Hi.length === 5`）。 */
export const RUN_ITEM_SLOT_ORDER = ['potion', 'elixir', 'blessing', 'dish', 'deity'] as const;
export const RUN_ITEM_MAX_SLOTS = RUN_ITEM_SLOT_ORDER.length;

const FESTIVAL_BALL_ITEM_IDS = [25761, 25764, 25759] as const;
const FESTIVAL_BALL_NAME_KEYS = [
  'Bola del Festival',
  'Bola de White Lady',
  'Bola de Evil Snake Lord',
] as const;

export type TranslateFn = (key: string) => string;

/** 依原作 `Th(stageId)` 解析小地圖顯示名稱並套用目前語系翻譯。 */
export function resolveBattleAreaName(
  stageId: string,
  mapId: string,
  translate: TranslateFn,
): string {
  const key = getStageById(stageId)?.name ?? getSpecialStageById(stageId)?.name ?? mapId;
  return translate(key);
}

/** 由 `player.runItems` 與 `RUN_ITEM_SPECS` 組裝 HUD 局內道具格（最多 5 格，等級 = vals.length - 1）。 */
export function buildRunItemHudView(
  runItems: Readonly<Record<string, { readonly stacks: number; readonly vals: readonly number[] }>>,
  manifest: AssetManifest | null,
): {
  readonly runItems: readonly RunItemHudView[];
  readonly runItemSlots: number;
  readonly runItemMaxSlots: number;
} {
  const entries = Object.entries(runItems)
    .map(([id, entry]) => ({ id, entry, spec: RUN_ITEM_SPECS[id] }))
    .filter((row): row is { id: string; entry: { readonly stacks: number; readonly vals: readonly number[] }; spec: NonNullable<typeof row.spec> } =>
      Boolean(row.spec) && row.entry.vals.length > 0,
    )
    .sort((a, b) => {
      const slotDiff =
        RUN_ITEM_SLOT_ORDER.indexOf(a.spec.slot) - RUN_ITEM_SLOT_ORDER.indexOf(b.spec.slot);
      return slotDiff !== 0 ? slotDiff : a.id.localeCompare(b.id);
    })
    .slice(0, RUN_ITEM_MAX_SLOTS);

  const items: RunItemHudView[] = entries.map(({ entry, spec }) => ({
    id: spec.name,
    icon: manifest ? (resolveManifestItemIconUrl(manifest, spec.icon) ?? '') : '',
    level: Math.max(0, entry.vals.length - 1),
  }));

  return {
    runItems: items,
    runItemSlots: items.length,
    runItemMaxSlots: RUN_ITEM_MAX_SLOTS,
  };
}

/** 由 `BattleSummary` 組裝結算畫面的全戰利品清單（裝備、卡片、寶石、節慶球、寵物蛋）。 */
export function buildSummaryLootItems(
  summary: Pick<BattleSummary, 'lootGear' | 'lootCards' | 'lootJewels' | 'runBalls' | 'lootEggs'>,
  manifest: AssetManifest | null,
  translate: TranslateFn,
): readonly SummaryLootItemView[] {
  const items: SummaryLootItemView[] = [];

  for (const gear of summary.lootGear) {
    const rawName =
      manifest?.items[String(gear.itemId)]?.name ??
      getEquipmentById(gear.itemId)?.name ??
      `#${gear.itemId}`;
    items.push({
      kind: 'gear',
      icon: manifest ? (resolveManifestItemIconUrl(manifest, gear.itemId) ?? '') : '',
      name: translate(rawName),
    });
  }

  for (const cardId of summary.lootCards) {
    const rawName =
      getCardById(cardId)?.name ?? manifest?.cards[String(cardId)]?.name ?? `#${cardId}`;
    const icon = manifest
      ? (resolveManifestCardImageUrl(manifest, cardId) ?? resolveManifestIconUrl(manifest, 'card') ?? '')
      : '';
    items.push({
      kind: 'card',
      icon,
      name: translate(rawName),
    });
  }

  for (const jewelKey of summary.lootJewels) {
    const parsed = parseJewelKey(jewelKey);
    if (!parsed) continue;
    const meta = JEWEL_COLOR_META[parsed.color];
    const detail =
      JEWEL_FIXED_STAT_LABELS[parsed.what as keyof typeof JEWEL_FIXED_STAT_LABELS] ??
      JEWEL_UTILITY_LABELS[parsed.what as keyof typeof JEWEL_UTILITY_LABELS] ??
      getActiveSkillSpec(parsed.what)?.name ??
      parsed.what;
    items.push({
      kind: 'jewel',
      icon: manifest ? (resolveManifestIconUrl(manifest, meta.icon) ?? '') : '',
      name: `${translate(meta.name)} (${translate(detail)})`,
    });
  }

  for (const ballIndex of summary.runBalls) {
    const itemId = FESTIVAL_BALL_ITEM_IDS[ballIndex];
    const nameKey = FESTIVAL_BALL_NAME_KEYS[ballIndex];
    if (itemId === undefined || !nameKey) continue;
    items.push({
      kind: 'ball',
      icon: manifest ? (resolveManifestItemIconUrl(manifest, itemId) ?? '') : '',
      name: translate(nameKey),
    });
  }

  for (const eggId of summary.lootEggs) {
    const pet = PET_CATALOG.find((p) => p.egg === eggId);
    const rawName = manifest?.items[String(eggId)]?.name ?? pet?.id ?? `#${eggId}`;
    items.push({
      kind: 'egg',
      icon: manifest ? (resolveManifestItemIconUrl(manifest, eggId) ?? '') : '',
      name: translate(rawName),
    });
  }

  return items;
}

/** 由 `damageBySkill` 組裝結算畫面 DPS 摘要與總傷害。 */
export function buildSummaryDps(
  damageBySkill: readonly BattleSkillDamageEntry[],
): { readonly dps: readonly SummaryDpsView[]; readonly totalDamage: number } {
  const totalDamage = damageBySkill.reduce((sum, entry) => sum + entry.totalDamage, 0);
  const dps: SummaryDpsView[] = damageBySkill.map((entry) => ({
    skillKey: getActiveSkillSpec(entry.skillId)?.name ?? entry.skillId,
    damage: entry.totalDamage,
    ratio: totalDamage > 0 ? entry.totalDamage / totalDamage : 0,
  }));
  return { dps, totalDamage };
}
