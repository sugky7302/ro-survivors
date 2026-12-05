import { describe, expect, it } from 'vitest';

import { normalizeAccountStash } from '@entities/account-stash';
import { festivalCosmeticIds, type CosmeticCollection } from '@entities/cosmetics';
import { createBrowserStorage } from '@shared/lib/storage';
import {
  FESTIVAL_BALL_IDS,
  FESTIVAL_BOSS_CARD_POOLS,
  FESTIVAL_FRAGMENT_IDS,
  FESTIVAL_HISTORY_MAX_ENTRIES,
  FESTIVAL_HISTORY_STORAGE_KEY,
  FESTIVAL_INCENSE_COSTS,
  FESTIVAL_INCENSE_ID,
  FESTIVAL_MAX_MULTI_ROLL,
  FESTIVAL_REEL_LENGTH,
  FESTIVAL_REEL_STOP_INDEX,
  FESTIVAL_REEL_TRAIL,
  FESTIVAL_SFX,
  appendFestivalHistory,
  buildFestivalReelStrip,
  computeFestivalAudioSchedule,
  consumeFestivalIncense,
  craftFestivalIncense,
  getFestivalBalances,
  isFestivalActive,
  parseFestivalHistory,
  readFestivalHistory,
  rollFestivalBalls,
  writeFestivalHistory,
} from '../index';

describe('widgets/festival 轉蛋、期間、捲軸、香火與本機紀錄純規則', () => {
  it('抽中未擁有外觀會解鎖，重複外觀轉為對應碎片（三色轉蛋球 25761 / 25764 / 25759）', () => {
    for (const ballIndex of [0, 1, 2] as const) {
      const pool = festivalCosmeticIds(ballIndex);
      expect(pool.length).toBeGreaterThan(0);

      const stash = normalizeAccountStash({
        materials: { [FESTIVAL_BALL_IDS[ballIndex]]: 2 },
      });
      const emptyCos: CosmeticCollection = { owned: [], worn: {} };

      // 第一次 rng 0.5 -> 非卡片，選中 pool 中間項 -> 新解鎖寫入 cosmetics.owned
      const r1 = rollFestivalBalls(stash, emptyCos, ballIndex, 1, () => 0.5);
      expect(r1.ok).toBe(true);
      expect(r1.draws).toHaveLength(1);
      expect(r1.draws[0]?.duplicate).toBe(false);
      expect(r1.cosmetics.owned).toContain(r1.draws[0]!.itemId);
      expect(getFestivalBalances(r1.stash).balls[ballIndex]).toBe(1);

      // 第二次相同 rng -> 已擁有 -> 轉為對應色碎片並扣完轉蛋球
      const r2 = rollFestivalBalls(r1.stash, r1.cosmetics, ballIndex, 1, () => 0.5);
      expect(r2.ok).toBe(true);
      expect(r2.draws[0]?.duplicate).toBe(true);
      expect(r2.draws[0]?.fragmentGranted).toBe(FESTIVAL_FRAGMENT_IDS[ballIndex]);
      expect(r2.stash.materials[FESTIVAL_FRAGMENT_IDS[ballIndex]]).toBe(1);
      expect(getFestivalBalances(r2.stash).balls[ballIndex]).toBe(0);
    }
  });

  it('抽中稀有 Boss 卡時寫入倉庫 cards 並遵守單次連抽上限 em = 9', () => {
    const stash = normalizeAccountStash({
      materials: { [FESTIVAL_BALL_IDS[1]]: 12 },
    });
    const emptyCos: CosmeticCollection = { owned: [], worn: {} };

    // rng 0 -> 命中 Boss 卡片機率（0.02），單次要求 12 抽僅執行 9 抽（bundle em = 9）
    const res = rollFestivalBalls(stash, emptyCos, 1, 12, () => 0);
    expect(res.ok).toBe(true);
    expect(res.draws).toHaveLength(FESTIVAL_MAX_MULTI_ROLL);
    expect(res.draws.every((d) => d.kind === 'card' && d.itemId === FESTIVAL_BOSS_CARD_POOLS[1]![0])).toBe(true);
    expect(res.stash.cards[FESTIVAL_BOSS_CARD_POOLS[1]![0]!]).toBe(FESTIVAL_MAX_MULTI_ROLL);
    expect(res.stash.materials[FESTIVAL_BALL_IDS[1]]).toBe(3);
  });

  it('碎片足夠時可合成香火並扣除對應碎片數', () => {
    const stash = normalizeAccountStash({
      materials: { [FESTIVAL_FRAGMENT_IDS[2]]: FESTIVAL_INCENSE_COSTS[2] * 2 + 1 },
    });
    const res = craftFestivalIncense(stash, 2, 2);
    expect(res.ok).toBe(true);
    expect(res.crafted).toBe(2);
    expect(res.stash.materials[FESTIVAL_FRAGMENT_IDS[2]]).toBe(1);
    expect(res.stash.materials[FESTIVAL_INCENSE_ID]).toBe(2);
  });

  it('consumeFestivalIncense 進場消耗 1 支香火，無庫存時回傳 ok=false', () => {
    const empty = normalizeAccountStash({ materials: {} });
    expect(consumeFestivalIncense(empty).ok).toBe(false);

    const one = normalizeAccountStash({ materials: { [FESTIVAL_INCENSE_ID]: 1 } });
    const c1 = consumeFestivalIncense(one);
    expect(c1.ok).toBe(true);
    expect(c1.stash.materials[FESTIVAL_INCENSE_ID]).toBeUndefined();

    const three = normalizeAccountStash({ materials: { [FESTIVAL_INCENSE_ID]: 3 } });
    const c2 = consumeFestivalIncense(three);
    expect(c2.ok).toBe(true);
    expect(c2.stash.materials[FESTIVAL_INCENSE_ID]).toBe(2);
  });

  it('活動期間判定：單機模式永久開放，線上模式依 12/7 截止窗判定', () => {
    expect(isFestivalActive()).toBe(true);
    expect(isFestivalActive({ standalone: true, now: new Date('2027-01-15T00:00:00Z') })).toBe(true);
    expect(isFestivalActive({ standalone: false, now: new Date('2026-12-06T12:00:00Z') })).toBe(true);
    expect(isFestivalActive({ standalone: false, now: new Date('2026-12-08T00:00:01Z') })).toBe(false);
    expect(isFestivalActive({ standalone: false, now: new Date('2026-10-15T00:00:00Z') })).toBe(false);
  });

  it('拉霸捲軸固定於索引 27 停在目標獎項，並依結果排程轉盤／落定／碎裂音效', () => {
    const newDraw = { kind: 'cosmetic' as const, itemId: 2206, ballIndex: 1 as const, duplicate: false };
    const dupDraw = {
      kind: 'cosmetic' as const,
      itemId: 2206,
      ballIndex: 1 as const,
      duplicate: true,
      fragmentGranted: FESTIVAL_FRAGMENT_IDS[1],
    };
    const cardDraw = { kind: 'card' as const, itemId: 4372, ballIndex: 1 as const, duplicate: false };

    const strip = buildFestivalReelStrip(cardDraw, 1, () => 0.3);
    expect(strip).toHaveLength(FESTIVAL_REEL_LENGTH + FESTIVAL_REEL_TRAIL);
    expect(strip[FESTIVAL_REEL_STOP_INDEX]).toEqual({ itemId: 4372, isCard: true, isTarget: true });

    const cuesNew = computeFestivalAudioSchedule([newDraw]);
    expect(cuesNew.some((c) => c.sound === FESTIVAL_SFX.roulette)).toBe(true);
    expect(cuesNew.some((c) => c.sound === FESTIVAL_SFX.coin)).toBe(true);
    expect(cuesNew.some((c) => c.sound === FESTIVAL_SFX.duplicateBreak)).toBe(false);
    expect(cuesNew.some((c) => c.sound === FESTIVAL_SFX.rare)).toBe(true);

    const cuesDup = computeFestivalAudioSchedule([dupDraw]);
    expect(cuesDup.some((c) => c.sound === FESTIVAL_SFX.duplicateBreak)).toBe(true);
    expect(cuesDup.some((c) => c.sound === FESTIVAL_SFX.blessing)).toBe(true);
  });

  it('本機抽獎紀錄讀寫、上限裁剪與損毀保護', () => {
    const storage = createBrowserStorage(() => sessionStorage);
    sessionStorage.clear();

    const first = appendFestivalHistory(
      [],
      [{ kind: 'cosmetic', itemId: 2206, ballIndex: 1, duplicate: false }],
      1000,
    );
    writeFestivalHistory(storage, first);
    expect(storage.read(FESTIVAL_HISTORY_STORAGE_KEY)).toContain('"itemId":2206');
    expect(readFestivalHistory(storage)).toEqual(first);

    // 超過上限自動裁剪保留最新 50 筆
    let many = first;
    for (let i = 0; i < FESTIVAL_HISTORY_MAX_ENTRIES + 10; i++) {
      many = appendFestivalHistory(
        many,
        [{ kind: 'card', itemId: 4330, ballIndex: 2, duplicate: false }],
        2000 + i,
      );
    }
    expect(many).toHaveLength(FESTIVAL_HISTORY_MAX_ENTRIES);
    expect(many[0]?.at).toBe(2000 + FESTIVAL_HISTORY_MAX_ENTRIES + 9);

    // 損毀 JSON 安全回傳空陣列
    expect(parseFestivalHistory('{broken')).toEqual([]);
    sessionStorage.clear();
  });
});
