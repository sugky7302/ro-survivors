/**
 * 花燈節活動純規則（單機本地化 3 色轉蛋球抽獎、重複外觀轉碎片與碎片合成香火）。
 * 來源對齊：ro-survivors-frontend-2026-12-02/build/main-B5fPZH1M.js
 * 識別名稱：Xl, $b, Xs, Fc, oR, vi, ku, localFestivalCardRates
 */

import type { AccountStash } from '@entities/account-stash';
import {
  festivalCosmeticIds,
  grantCosmetics,
  type CosmeticCollection,
} from '@entities/cosmetics';

export type FestivalBallIndex = 0 | 1 | 2;

export const FESTIVAL_BALL_INDICES: readonly FestivalBallIndex[] = [0, 1, 2];

/** 3 色轉蛋球物品 ID（對應 bundle Fc） */
export const FESTIVAL_BALL_IDS = [25761, 25764, 25759] as const;

/** 3 色碎片物品 ID（對應 bundle vi） */
export const FESTIVAL_FRAGMENT_IDS = [22682, 6481, 11723] as const;

/** 香火物品 ID（對應 bundle ku） */
export const FESTIVAL_INCENSE_ID = 7555;

/** 合成 1 個香火所需各色碎片數（對應 bundle $b.incense） */
export const FESTIVAL_INCENSE_COSTS = [20, 10, 5] as const;

/** 各色轉蛋球稀有 Boss 卡片池（對應 bundle oR） */
export const FESTIVAL_BOSS_CARD_POOLS: readonly (readonly number[])[] = [
  [4210, 4259, 4227, 4217],
  [4372],
  [4330],
];

/** 各色轉蛋球抽出稀有 Boss 卡片機率（對應 bundle localFestivalCardRates） */
export const FESTIVAL_CARD_RATES = [0.01, 0.02, 0.02] as const;

/** 3 色轉蛋球西班牙文翻譯鍵（對應 bundle Xs） */
export const FESTIVAL_BALL_NAME_KEYS = [
  'Bola del Festival',
  'Bola de White Lady',
  'Bola de Evil Snake Lord',
] as const;

export interface FestivalBalances {
  readonly balls: readonly [number, number, number];
  readonly fragments: readonly [number, number, number];
  readonly incense: number;
}

export interface FestivalDrawResultItem {
  readonly kind: 'cosmetic' | 'card';
  readonly itemId: number;
  readonly ballIndex: FestivalBallIndex;
  readonly duplicate: boolean;
  readonly fragmentGranted?: number;
}

export interface FestivalRollOutcome {
  readonly ok: boolean;
  readonly draws: readonly FestivalDrawResultItem[];
  readonly stash: AccountStash;
  readonly cosmetics: CosmeticCollection;
}

export interface FestivalCraftIncenseOutcome {
  readonly ok: boolean;
  readonly crafted: number;
  readonly stash: AccountStash;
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
 * 單機執行轉蛋球抽獎（單抽或連抽）：
 * - 消耗 `count` 顆對應轉蛋球；
 * - 每次抽獎依 `FESTIVAL_CARD_RATES[ballIndex]` 機率抽出節慶 Boss 卡，其餘抽出該球對應之外觀；
 * - 若外觀已擁有，改為發放 1 片對應色碎片。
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
  const rolls = Math.min(ownedBalls, Math.max(0, Math.trunc(count)));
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
