import { FESTIVAL_FRAGMENT_IDS } from '../../inventory/inventory-options.catalog';
import { festivalCosmeticIds, grantCosmetics } from '../../cosmetics/cosmetics.rules';
import type { CosmeticCollection } from '../../cosmetics/cosmetics.types';
import type { AccountStash } from '../../inventory/account-stash';

export { FESTIVAL_FRAGMENT_IDS };

/** 依活動球與碎片清單的順序指定顏色。 */
export type FestivalBallIndex = 0 | 1 | 2;

export const FESTIVAL_BALL_INDICES: readonly FestivalBallIndex[] = [0, 1, 2];

/** 3 色轉蛋球物品 ID（對應 bundle Fc） */
export const FESTIVAL_BALL_IDS = [25761, 25764, 25759] as const;

/** 香火物品 ID（對應 bundle ku） */
export const FESTIVAL_INCENSE_ID = 7555;

/** 合成 1 個香火所需各色碎片數（對應 bundle $b.incense） */
export const FESTIVAL_INCENSE_COSTS = [20, 10, 5] as const;

/** 點香後稀有頭目 Evil Snake Lord 出現機率（對應 bundle $b.incenseChance = 1） */
export const FESTIVAL_INCENSE_CHANCE = 1;

/** 未點香時稀有頭目 Evil Snake Lord 出現機率（對應 soul_linker pt.louyang.rare.chance = 0.2） */
export const FESTIVAL_BASE_RARE_CHANCE = 0.2;

/** 單次連抽上限（對應 bundle em = 9 與 openLocalFestivalBalls count > 9） */
export const FESTIVAL_MAX_MULTI_ROLL = 9;

/** 原作線上版花燈節開放期間（bundle @1142526 "abierto hasta el 7 de diciembre"）。單機版永久開放。 */
export const FESTIVAL_SEASON_START_UTC = Date.UTC(2026, 10, 1, 0, 0, 0, 0);
export const FESTIVAL_SEASON_END_UTC = Date.UTC(2026, 11, 7, 23, 59, 59, 999);

/** 本機抽獎紀錄儲存鍵與上限。 */
export const FESTIVAL_HISTORY_STORAGE_KEY = 'ro-survivors.festival.v1';
export const FESTIVAL_HISTORY_MAX_ENTRIES = 50;

/** 各色轉蛋球稀有 Boss 卡片池（對應 bundle oR） */
export const FESTIVAL_BOSS_CARD_POOLS: readonly (readonly number[])[] = [
  [4210, 4259, 4227, 4217],
  [4372],
  [4330],
];

/** 各色轉蛋球抽出稀有 Boss 卡片機率（對應 bundle localFestivalCardRates） */
export const FESTIVAL_CARD_RATES = [0.01, 0.02, 0.02] as const;

/** 記錄同一份庫存內可供抽獎與合成的材料數量。 */
export interface FestivalBalances {
  readonly balls: readonly [number, number, number];
  readonly fragments: readonly [number, number, number];
  readonly incense: number;
}

/** 每次抽獎保留獎品及重複時的碎片補償。 */
export interface FestivalDrawResultItem {
  readonly kind: 'cosmetic' | 'card';
  readonly itemId: number;
  readonly ballIndex: FestivalBallIndex;
  readonly duplicate: boolean;
  readonly fragmentGranted?: number;
}

/** 成功時一併保存抽獎後的倉庫與外觀收藏。 */
export interface FestivalRollOutcome {
  readonly ok: boolean;
  readonly draws: readonly FestivalDrawResultItem[];
  readonly stash: AccountStash;
  readonly cosmetics: CosmeticCollection;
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

/** 供本機紀錄重現單次抽獎及補償結果。 */
export interface FestivalHistoryEntry {
  readonly at: number;
  readonly ballIndex: FestivalBallIndex;
  readonly kind: 'cosmetic' | 'card';
  readonly itemId: number;
  readonly duplicate: boolean;
  readonly fragmentGranted?: number;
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

/** 讀取倉庫內 3 色轉蛋球、碎片與香火持有數 */
export function getFestivalBalances(stash: AccountStash): FestivalBalances {
  const m = stash.materials;
  return {
    balls: [
      m[FESTIVAL_BALL_IDS[0]] ?? 0,
      m[FESTIVAL_BALL_IDS[1]] ?? 0,
      m[FESTIVAL_BALL_IDS[2]] ?? 0,
    ],
    fragments: [
      m[FESTIVAL_FRAGMENT_IDS[0]] ?? 0,
      m[FESTIVAL_FRAGMENT_IDS[1]] ?? 0,
      m[FESTIVAL_FRAGMENT_IDS[2]] ?? 0,
    ],
    incense: m[FESTIVAL_INCENSE_ID] ?? 0,
  };
}

/**
 * 單機執行轉蛋球抽獎（單抽或連抽，單次上限 em = 9）：
 * - 消耗 `rolls` 顆對應轉蛋球（materials 25761 / 25764 / 25759）；
 * - 每次抽獎依 `FESTIVAL_CARD_RATES[ballIndex]` 機率抽出節慶 Boss 卡寫入 `stash.cards`，其餘抽出該球對應外觀；
 * - 未擁有外觀寫入 `cosmetics.owned`；已擁有外觀改發放 1 片對應色碎片（materials 22682 / 6481 / 11723）。
 */
export function rollFestivalBalls(
  stash: AccountStash,
  cosmetics: CosmeticCollection,
  ballIndex: FestivalBallIndex,
  count: number,
  rng: () => number = Math.random,
): FestivalRollOutcome {
  const ballId = FESTIVAL_BALL_IDS[ballIndex];
  const ownedBalls = stash.materials[ballId] ?? 0;
  const rolls = Math.min(FESTIVAL_MAX_MULTI_ROLL, ownedBalls, Math.max(0, Math.trunc(count)));
  if (rolls <= 0) {
    return { ok: false, draws: [], stash, cosmetics };
  }

  const cosmeticPool = festivalCosmeticIds(ballIndex);
  const cardPool = FESTIVAL_BOSS_CARD_POOLS[ballIndex] ?? [];
  const cardRate = FESTIVAL_CARD_RATES[ballIndex];
  const fragmentId = FESTIVAL_FRAGMENT_IDS[ballIndex];

  const nextMaterials: Record<number, number> = { ...stash.materials };
  const nextCards: Record<number, number> = { ...stash.cards };
  let nextCosmetics = cosmetics;
  const ownedCosSet = new Set(cosmetics.owned);

  const leftBalls = ownedBalls - rolls;
  if (leftBalls > 0) nextMaterials[ballId] = leftBalls;
  else delete nextMaterials[ballId];

  const draws: FestivalDrawResultItem[] = [];
  for (let i = 0; i < rolls; i++) {
    const isCard = cardPool.length > 0 && rng() < cardRate;
    if (isCard) {
      const cardId = cardPool[Math.min(cardPool.length - 1, Math.floor(rng() * cardPool.length))]!;
      nextCards[cardId] = (nextCards[cardId] ?? 0) + 1;
      draws.push({ kind: 'card', itemId: cardId, ballIndex, duplicate: false });
      continue;
    }

    if (cosmeticPool.length === 0) continue;
    const cosId =
      cosmeticPool[Math.min(cosmeticPool.length - 1, Math.floor(rng() * cosmeticPool.length))]!;
    const duplicate = ownedCosSet.has(cosId);
    if (duplicate) {
      nextMaterials[fragmentId] = (nextMaterials[fragmentId] ?? 0) + 1;
      draws.push({
        kind: 'cosmetic',
        itemId: cosId,
        ballIndex,
        duplicate: true,
        fragmentGranted: fragmentId,
      });
    } else {
      ownedCosSet.add(cosId);
      nextCosmetics = grantCosmetics(nextCosmetics, [cosId]);
      draws.push({ kind: 'cosmetic', itemId: cosId, ballIndex, duplicate: false });
    }
  }

  return {
    ok: true,
    draws,
    stash: { ...stash, materials: nextMaterials, cards: nextCards },
    cosmetics: nextCosmetics,
  };
}

/** 消耗指定顏色的碎片合成香火（Incienso，物品 ID 7555） */
export function craftFestivalIncense(
  stash: AccountStash,
  ballIndex: FestivalBallIndex,
  count: number = 1,
): FestivalCraftIncenseOutcome {
  const fragId = FESTIVAL_FRAGMENT_IDS[ballIndex];
  const costEach = FESTIVAL_INCENSE_COSTS[ballIndex];
  const ownedFrags = stash.materials[fragId] ?? 0;
  const maxCraft = Math.floor(ownedFrags / costEach);
  const craftCount = Math.min(maxCraft, Math.max(0, Math.trunc(count)));
  if (craftCount <= 0) {
    return { ok: false, crafted: 0, stash };
  }

  const nextMaterials: Record<number, number> = { ...stash.materials };
  const remaining = ownedFrags - craftCount * costEach;
  if (remaining > 0) nextMaterials[fragId] = remaining;
  else delete nextMaterials[fragId];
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

/** 驗證並正規化本機花燈節抽獎紀錄。 */
export function parseFestivalHistory(raw: string | null): readonly FestivalHistoryEntry[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const entries: FestivalHistoryEntry[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== 'object') continue;
      const rec = item as Record<string, unknown>;
      const ballIndex = rec['ballIndex'];
      const kind = rec['kind'];
      const itemId = rec['itemId'];
      const at = rec['at'];
      if (
        (ballIndex !== 0 && ballIndex !== 1 && ballIndex !== 2) ||
        (kind !== 'cosmetic' && kind !== 'card') ||
        typeof itemId !== 'number' ||
        !Number.isFinite(itemId)
      ) {
        continue;
      }
      const fragmentGranted = typeof rec['fragmentGranted'] === 'number' ? rec['fragmentGranted'] : undefined;
      entries.push({
        at: typeof at === 'number' && Number.isFinite(at) ? at : 0,
        ballIndex,
        kind,
        itemId,
        duplicate: Boolean(rec['duplicate']),
        ...(fragmentGranted !== undefined ? { fragmentGranted } : {}),
      });
      if (entries.length >= FESTIVAL_HISTORY_MAX_ENTRIES) break;
    }
    return entries;
  } catch {
    return [];
  }
}

/** 將本次抽獎結果附加至本機紀錄（最新在前，最多保留 FESTIVAL_HISTORY_MAX_ENTRIES 筆）。 */
export function appendFestivalHistory(
  existing: readonly FestivalHistoryEntry[],
  draws: readonly FestivalDrawResultItem[],
  at: number = Date.now(),
): readonly FestivalHistoryEntry[] {
  if (draws.length === 0) return existing;
  const fresh: FestivalHistoryEntry[] = draws.map((draw) => ({
    at,
    ballIndex: draw.ballIndex,
    kind: draw.kind,
    itemId: draw.itemId,
    duplicate: draw.duplicate,
    ...(draw.fragmentGranted !== undefined ? { fragmentGranted: draw.fragmentGranted } : {}),
  }));
  return [...fresh.reverse(), ...existing].slice(0, FESTIVAL_HISTORY_MAX_ENTRIES);
}
