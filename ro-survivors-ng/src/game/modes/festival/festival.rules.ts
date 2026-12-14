import { FESTIVAL_FRAGMENT_RECIPES } from '../../stages/stages.catalog';
import { MONSTER_CARD_DROPS } from '../../loot/monster-drops.catalog';
import { festivalCosmeticIds, grantCosmetics } from '../../cosmetics/cosmetics.rules';
import type { CosmeticCollection } from '../../cosmetics/cosmetics.types';
import { FESTIVAL_BOSS_BALLS } from '../../saves/run-session/run-snapshot.catalog';
import { REGION_ACHIEVEMENTS } from '../../achievements/region-achievements';
import { FESTIVAL_FRAGMENT_IDS } from '../../inventory/inventory-options.catalog';
import type { AccountStash } from '../../inventory/account-stash';

export { FESTIVAL_FRAGMENT_IDS };

/** 沿用舊存檔的三種色號，決定碎片、兌換項目與香火成本。 */
export type FestivalFragmentIndex = 0 | 1 | 2;

export const FESTIVAL_FRAGMENT_INDICES: readonly FestivalFragmentIndex[] = [0, 1, 2];

/** 僅用於折抵舊庫存，新的結算一律發放碎片。 */
export const FESTIVAL_BALL_IDS = [25761, 25764, 25759] as const;

/** 香火物品 ID（對應 bundle ku） */
export const FESTIVAL_INCENSE_ID = 7555;

/** 合成 1 個香火所需各色碎片數（對應 bundle $b.incense） */
export const FESTIVAL_INCENSE_COSTS = [20, 10, 5] as const;

/** 點香後稀有頭目 Evil Snake Lord 出現機率（對應 bundle $b.incenseChance = 1） */
export const FESTIVAL_INCENSE_CHANCE = 1;

/** 未點香時稀有頭目 Evil Snake Lord 出現機率（對應 soul_linker pt.louyang.rare.chance = 0.2） */
export const FESTIVAL_BASE_RARE_CHANCE = 0.2;

/** 原作線上版花燈節開放期間（bundle @1142526 "abierto hasta el 7 de diciembre"）。單機版永久開放。 */
export const FESTIVAL_SEASON_START_UTC = Date.UTC(2026, 10, 1, 0, 0, 0, 0);
export const FESTIVAL_SEASON_END_UTC = Date.UTC(2026, 11, 7, 23, 59, 59, 999);

/** 舊庫存的活動球按同色碎片計入可兌換餘額。 */
export interface FestivalBalances {
  readonly fragments: readonly [number, number, number];
  readonly incense: number;
}

/** 記錄實際合成數量與扣除碎片後的倉庫。 */
export interface FestivalCraftIncenseOutcome {
  readonly ok: boolean;
  readonly crafted: number;
  readonly stash: AccountStash;
}

/** 記錄是否成功消耗香火及入場後的倉庫。 */
export interface FestivalConsumeIncenseOutcome {
  readonly ok: boolean;
  readonly stash: AccountStash;
}

/** 依單機設定或指定時間查詢活動是否開放。 */
export interface FestivalAvailabilityOptions {
  readonly now?: Date;
  /** 單機離線版預設為 true，永久開放（對齊 bundle isStandaloneGame() ? localFestivalControls : ...）。 */
  readonly standalone?: boolean;
}

/**
 * 判定花燈節活動是否開放。
 * 單機版（standalone = true）永久開放；若以線上模式評估，則比對活動截止日期（12 月 7 日）。
 */
export function isFestivalActive(options: FestivalAvailabilityOptions = {}): boolean {
  if (options.standalone ?? true) return true;
  const time = (options.now ?? new Date()).getTime();
  return Number.isFinite(time) && time >= FESTIVAL_SEASON_START_UTC && time <= FESTIVAL_SEASON_END_UTC;
}

/** 合成或兌換時才消耗舊物品，讀取餘額不改寫存檔。 */
export function getFestivalBalances(stash: AccountStash): FestivalBalances {
  const m = stash.materials;
  return {
    fragments: FESTIVAL_FRAGMENT_INDICES.map(index =>
      (m[FESTIVAL_FRAGMENT_IDS[index]] ?? 0) + (m[FESTIVAL_BALL_IDS[index]] ?? 0)) as [number, number, number],
    incense: m[FESTIVAL_INCENSE_ID] ?? 0,
  };
}

/** 使用同色碎片合成香火，數量不足時最多合成現有材料可負擔的數量。 */
export function craftFestivalIncense(
  stash: AccountStash,
  ballIndex: FestivalFragmentIndex,
  count: number = 1,
): FestivalCraftIncenseOutcome {
  const costEach = FESTIVAL_INCENSE_COSTS[ballIndex];
  if (!Number.isSafeInteger(count)) return { ok: false, crafted: 0, stash };
  const ownedFrags = getFestivalBalances(stash).fragments[ballIndex];
  const maxCraft = Math.floor(ownedFrags / costEach);
  const craftCount = Math.min(maxCraft, Math.max(0, Math.trunc(count)));
  if (craftCount <= 0) {
    return { ok: false, crafted: 0, stash };
  }

  const nextMaterials = spendFragments(stash, ballIndex, craftCount * costEach);
  nextMaterials[FESTIVAL_INCENSE_ID] = (nextMaterials[FESTIVAL_INCENSE_ID] ?? 0) + craftCount;

  return {
    ok: true,
    crafted: craftCount,
    stash: { ...stash, materials: nextMaterials },
  };
}

/**
 * 進入花燈節關卡（louyang）並勾選點香時消耗 1 支香火（對應 bundle useLocalFestivalIncense）。
 */
export function consumeFestivalIncense(stash: AccountStash): FestivalConsumeIncenseOutcome {
  const owned = stash.materials[FESTIVAL_INCENSE_ID] ?? 0;
  if (owned <= 0) return { ok: false, stash };
  const nextMaterials: Record<number, number> = { ...stash.materials };
  const remaining = owned - 1;
  if (remaining > 0) nextMaterials[FESTIVAL_INCENSE_ID] = remaining;
  else delete nextMaterials[FESTIVAL_INCENSE_ID];
  return { ok: true, stash: { ...stash, materials: nextMaterials } };
}

/** 同色碎片必須來自對應的洛陽首領。成就限定造型不能用碎片兌換。 */
export const FESTIVAL_RECIPES = FESTIVAL_FRAGMENT_INDICES.map(index => ({
  index, sources: FESTIVAL_BOSS_BALLS.filter(source => source.ball === index)
    .map(({ id }) => ({ id, cardId: MONSTER_CARD_DROPS[id] })),
  ...FESTIVAL_FRAGMENT_RECIPES[index]!,
  choices: festivalCosmeticIds(index).filter(id => !REGION_ACHIEVEMENTS.some(goal => goal.reward === id)),
}));

/** 呼叫前須確認餘額足夠。一次抵扣舊庫存並將剩餘數量存為碎片。 */
function spendFragments(stash: AccountStash, index: FestivalFragmentIndex, amount: number): Record<number, number> {
  const materials = { ...stash.materials };
  const remaining = getFestivalBalances(stash).fragments[index] - amount;
  delete materials[FESTIVAL_BALL_IDS[index]];
  if (remaining) materials[FESTIVAL_FRAGMENT_IDS[index]] = remaining;
  else delete materials[FESTIVAL_FRAGMENT_IDS[index]];
  return materials;
}

/** 以目錄決定來源與成本。結果需一次保存，已擁有或未知造型不扣料。 */
export function redeemFestivalCosmetic(stash: AccountStash, cosmetics: CosmeticCollection, id: number) {
  const recipe = FESTIVAL_RECIPES.find(row => row.choices.includes(id));
  if (!recipe || getFestivalBalances(stash).fragments[recipe.index] < recipe.price) return;
  const granted = grantCosmetics(cosmetics, [id]);
  if (granted === cosmetics) return;
  return {
    cosmetics: granted,
    stash: { ...stash, materials: spendFragments(stash, recipe.index, recipe.price) },
  };
}
