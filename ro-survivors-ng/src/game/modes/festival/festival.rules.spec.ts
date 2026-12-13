import { describe, expect, it } from 'vitest';
import { normalizeAccountStash } from '../../inventory/account-stash';
import { festivalCosmeticIds, type CosmeticCollection } from '../../cosmetics';
import {
  FESTIVAL_BALL_IDS,
  FESTIVAL_BOSS_CARD_POOLS,
  FESTIVAL_FRAGMENT_IDS,
  FESTIVAL_INCENSE_COSTS,
  FESTIVAL_INCENSE_ID,
  FESTIVAL_MAX_MULTI_ROLL,
  consumeFestivalIncense,
  craftFestivalIncense,
  getFestivalBalances,
  isFestivalActive,
  rollFestivalBalls,
} from './festival.rules';

describe('花燈節抽獎與香火', () => {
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
});
