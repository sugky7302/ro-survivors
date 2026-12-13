import { festivalCosmeticIds } from '@game/inventory';
import type { StoragePort } from '@web/adapters/storage';
import {
  FESTIVAL_BALL_IDS, FESTIVAL_HISTORY_MAX_ENTRIES, FESTIVAL_HISTORY_STORAGE_KEY, parseFestivalHistory,
  type FestivalBallIndex, type FestivalDrawResultItem, type FestivalHistoryEntry,
} from '@game/stages';
export {
  type FestivalBallIndex, FESTIVAL_BALL_INDICES, FESTIVAL_BALL_IDS, FESTIVAL_INCENSE_ID,
  FESTIVAL_INCENSE_COSTS, FESTIVAL_INCENSE_CHANCE, FESTIVAL_BASE_RARE_CHANCE, FESTIVAL_MAX_MULTI_ROLL,
  FESTIVAL_SEASON_START_UTC, FESTIVAL_SEASON_END_UTC, FESTIVAL_HISTORY_STORAGE_KEY,
  FESTIVAL_HISTORY_MAX_ENTRIES, FESTIVAL_BOSS_CARD_POOLS, FESTIVAL_CARD_RATES, type FestivalBalances,
  type FestivalDrawResultItem, type FestivalRollOutcome, type FestivalCraftIncenseOutcome,
  type FestivalConsumeIncenseOutcome, type FestivalAvailabilityOptions, type FestivalHistoryEntry,
  isFestivalActive, getFestivalBalances, rollFestivalBalls, craftFestivalIncense,
  consumeFestivalIncense, parseFestivalHistory, appendFestivalHistory, FESTIVAL_FRAGMENT_IDS,
} from '@game/stages';


/** 拉霸捲軸參數（對應 bundle x9 中 b = 28, v = 3, x = 2, k = 0.18, j = 0.45） */
export const FESTIVAL_REEL_LENGTH = 28;
export const FESTIVAL_REEL_STOP_INDEX = FESTIVAL_REEL_LENGTH - 1;
export const FESTIVAL_REEL_TRAIL = 2;

/** 節慶轉蛋與合成音效路徑（對應 bundle x9 中 gc_roulette / ef_coin / peco_egg_crash / ef_blessing / ef_angelus）。 */
export const FESTIVAL_SFX = {
  roulette: 'assets/sounds/gc_roulette.wav',
  coin: 'assets/sounds/ef_coin.wav',
  duplicateBreak: 'assets/sounds/peco_egg_crash.wav',
  blessing: 'assets/sounds/ef_blessing.wav',
  rare: 'assets/sounds/ef_angelus.wav',
} as const;

/** 3 色轉蛋球的語言 key（對應 bundle Xs） */
export { FESTIVAL_BALL_NAME_KEYS } from '@web/ui/stage';

/** 標示轉盤格的圖示及是否為停靠目標。 */
export interface FestivalReelCell {
  readonly itemId: number;
  readonly isCard: boolean;
  readonly isTarget: boolean;
}

/** 指定音效播放時機與音量群組。 */
export interface FestivalAudioCue {
  readonly atMs: number;
  readonly sound: (typeof FESTIVAL_SFX)[keyof typeof FESTIVAL_SFX];
  readonly group: 'ui' | 'sfx';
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

/** 讀取節慶抽獎紀錄。儲存空間無法存取時沿用空清單。 */
export function readFestivalHistory(storage: StoragePort): readonly FestivalHistoryEntry[] {
  try {
    return parseFestivalHistory(storage.read(FESTIVAL_HISTORY_STORAGE_KEY));
  } catch {
    return [];
  }
}

/** 依新到舊的順序儲存紀錄，超出上限時捨棄最舊紀錄。 */
export function writeFestivalHistory(
  storage: StoragePort,
  entries: readonly FestivalHistoryEntry[],
): void {
  storage.write(FESTIVAL_HISTORY_STORAGE_KEY, JSON.stringify(entries.slice(0, FESTIVAL_HISTORY_MAX_ENTRIES)));
}
