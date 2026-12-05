/**
 * 花燈節活動純規則（單機本地化 3 色轉蛋球抽獎、重複外觀轉碎片、碎片合成香火、
 * 進場消耗香火、活動期間判定、拉霸捲軸與音效排程、本機抽獎紀錄）。
 * 來源對齊：
 * - ro-survivors-frontend-2026-12-02/build/main-B5fPZH1M.js
 *   識別名稱：Xl, $b, Xs, Fc, oR, vi, ku, em, localFestivalCardRates,
 *   openLocalFestivalBalls, craftLocalFestivalIncense, useLocalFestivalIncense, x9 (M/C/N)
 * - ro-survivors-frontend-2026-12-02/build/soul_linker-JI7_ZzFw.js
 *   識別名稱：pt.louyang.rare ({ id: "dark_snake_lord", t: 846, chance: 0.2 })
 */

import type { AccountStash } from '@entities/account-stash';
import {
  festivalCosmeticIds,
  grantCosmetics,
  type CosmeticCollection,
} from '@entities/cosmetics';
import type { StoragePort } from '@shared/lib/storage';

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

/** 點香後稀有頭目 Evil Snake Lord 出現機率（對應 bundle $b.incenseChance = 1） */
export const FESTIVAL_INCENSE_CHANCE = 1;

/** 未點香時稀有頭目 Evil Snake Lord 出現機率（對應 soul_linker pt.louyang.rare.chance = 0.2） */
export const FESTIVAL_BASE_RARE_CHANCE = 0.2;

/** 單次連抽上限（對應 bundle em = 9 與 openLocalFestivalBalls count > 9） */
export const FESTIVAL_MAX_MULTI_ROLL = 9;

/** 拉霸捲軸參數（對應 bundle x9 中 b = 28, v = 3, x = 2, k = 0.18, j = 0.45） */
export const FESTIVAL_REEL_LENGTH = 28;
export const FESTIVAL_REEL_STOP_INDEX = FESTIVAL_REEL_LENGTH - 1;
export const FESTIVAL_REEL_TRAIL = 2;

/** 原作線上版花燈節開放期間（bundle @1142526 "abierto hasta el 7 de diciembre"）。單機版永久開放。 */
export const FESTIVAL_SEASON_START_UTC = Date.UTC(2026, 10, 1, 0, 0, 0, 0);
export const FESTIVAL_SEASON_END_UTC = Date.UTC(2026, 11, 7, 23, 59, 59, 999);

/** 本機抽獎紀錄儲存鍵與上限。 */
export const FESTIVAL_HISTORY_STORAGE_KEY = 'ro-survivors.festival.v1';
export const FESTIVAL_HISTORY_MAX_ENTRIES = 50;

/** 節慶轉蛋與合成音效路徑（對應 bundle x9 中 gc_roulette / ef_coin / peco_egg_crash / ef_blessing / ef_angelus）。 */
export const FESTIVAL_SFX = {
  roulette: 'assets/sounds/gc_roulette.wav',
  coin: 'assets/sounds/ef_coin.wav',
  duplicateBreak: 'assets/sounds/peco_egg_crash.wav',
  blessing: 'assets/sounds/ef_blessing.wav',
  rare: 'assets/sounds/ef_angelus.wav',
} as const;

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

export interface FestivalConsumeIncenseOutcome {
  readonly ok: boolean;
  readonly stash: AccountStash;
}

export interface FestivalAvailabilityOptions {
  readonly now?: Date;
  /** 單機離線版預設為 true，永久開放（對齊 bundle isStandaloneGame() ? localFestivalControls : ...）。 */
  readonly standalone?: boolean;
}

export interface FestivalReelCell {
  readonly itemId: number;
  readonly isCard: boolean;
  readonly isTarget: boolean;
}

export interface FestivalAudioCue {
  readonly atMs: number;
  readonly sound: (typeof FESTIVAL_SFX)[keyof typeof FESTIVAL_SFX];
  readonly group: 'ui' | 'sfx';
}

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

/**
 * 建立單格拉霸捲軸圖示陣列（對齊 bundle x9 的 M 函式）：
 * 前 27 格穿插該色外觀與轉蛋球，索引 27（FESTIVAL_REEL_STOP_INDEX）固定停在目標獎項，後接 2 格尾端圖示。
 */
export function buildFestivalReelStrip(
  draw: FestivalDrawResultItem,
  ballIndex: FestivalBallIndex,
  rng: () => number = Math.random,
): readonly FestivalReelCell[] {
  const pool = festivalCosmeticIds(ballIndex);
  const ballId = FESTIVAL_BALL_IDS[ballIndex];
  const cells: FestivalReelCell[] = [];

  const pickPoolItem = (): number => {
    if (pool.length === 0) return ballId;
    return pool[Math.min(pool.length - 1, Math.floor(rng() * pool.length))]!;
  };

  for (let i = 0; i < FESTIVAL_REEL_STOP_INDEX; i++) {
    let id = i % 4 === 3 ? ballId : pickPoolItem();
    const prev = cells[i - 1]?.itemId;
    if (prev !== undefined && id === prev && pool.length > 1) {
      const idx = pool.indexOf(id);
      id = pool[(idx + 1) % pool.length]!;
    }
    cells.push({ itemId: id, isCard: false, isTarget: false });
  }

  cells.push({ itemId: draw.itemId, isCard: draw.kind === 'card', isTarget: true });

  for (let i = 0; i < FESTIVAL_REEL_TRAIL; i++) {
    cells.push({ itemId: pickPoolItem(), isCard: false, isTarget: false });
  }

  return cells;
}

/** 計算拉霸總時間（ms，對應 bundle x9 中 C(n)）。 */
export function festivalRevealDurationMs(drawCount: number): number {
  const singleSec = 3;
  const multiSec = 2;
  const stepSec = 0.18;
  return drawCount > 1 ? Math.round((multiSec + stepSec * (drawCount - 1)) * 1000) : singleSec * 1000;
}

/**
 * 計算拉霸轉動、停格、重複碎裂與結尾提示的音效排程（對齊 bundle x9 的 N 與 D）。
 */
export function computeFestivalAudioSchedule(draws: readonly FestivalDrawResultItem[]): readonly FestivalAudioCue[] {
  if (draws.length === 0) return [];
  const cues: FestivalAudioCue[] = [];
  const totalMs = festivalRevealDurationMs(draws.length);
  const spinMs = totalMs * 0.9;
  const steps = FESTIVAL_REEL_STOP_INDEX;

  for (let i = 1; i <= steps; i++) {
    const atMs = Math.round(spinMs * (1 - Math.cbrt(1 - i / steps)));
    cues.push({ atMs, sound: FESTIVAL_SFX.roulette, group: 'ui' });
  }

  const singleSec = 3;
  const multiSec = 2;
  const stepSec = 0.18;
  const breakDelaySec = 0.45;
  for (let i = 0; i < draws.length; i++) {
    const stopSec = draws.length > 1 ? multiSec + stepSec * i : singleSec;
    cues.push({ atMs: Math.trunc(stopSec * 1000), sound: FESTIVAL_SFX.coin, group: 'ui' });
    const draw = draws[i]!;
    if (draw.kind === 'cosmetic' && draw.duplicate) {
      cues.push({ atMs: Math.trunc((stopSec + breakDelaySec) * 1000), sound: FESTIVAL_SFX.duplicateBreak, group: 'ui' });
    }
  }

  const hasRare = draws.some((d) => (d.kind === 'cosmetic' && !d.duplicate) || d.kind === 'card');
  cues.push({
    atMs: totalMs,
    sound: hasRare ? FESTIVAL_SFX.rare : FESTIVAL_SFX.blessing,
    group: hasRare ? 'sfx' : 'ui',
  });

  return cues.sort((a, b) => a.atMs - b.atMs);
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

export function readFestivalHistory(storage: StoragePort): readonly FestivalHistoryEntry[] {
  try {
    return parseFestivalHistory(storage.read(FESTIVAL_HISTORY_STORAGE_KEY));
  } catch {
    return [];
  }
}

export function writeFestivalHistory(
  storage: StoragePort,
  entries: readonly FestivalHistoryEntry[],
): void {
  storage.write(FESTIVAL_HISTORY_STORAGE_KEY, JSON.stringify(entries.slice(0, FESTIVAL_HISTORY_MAX_ENTRIES)));
}
