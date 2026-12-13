import { describe, expect, it } from 'vitest';

import { createBrowserStorage } from '@web/adapters/storage';
import {
  FESTIVAL_FRAGMENT_IDS,
  FESTIVAL_HISTORY_MAX_ENTRIES,
  FESTIVAL_HISTORY_STORAGE_KEY,
  FESTIVAL_REEL_LENGTH,
  FESTIVAL_REEL_STOP_INDEX,
  FESTIVAL_REEL_TRAIL,
  FESTIVAL_SFX,
  appendFestivalHistory,
  buildFestivalReelStrip,
  computeFestivalAudioSchedule,
  parseFestivalHistory,
  readFestivalHistory,
  writeFestivalHistory,
} from '../index';

describe('花燈節捲軸、音效與本機紀錄', () => {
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
