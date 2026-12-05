import { describe, expect, it } from 'vitest';

import { normalizeAccountStash } from '@entities/account-stash';
import { festivalCosmeticIds, type CosmeticCollection } from '@entities/cosmetics';
import {
  FESTIVAL_BALL_IDS,
  FESTIVAL_FRAGMENT_IDS,
  FESTIVAL_INCENSE_COSTS,
  FESTIVAL_INCENSE_ID,
  craftFestivalIncense,
  getFestivalBalances,
  rollFestivalBalls,
} from '../index';

describe('widgets/festival 轉蛋與香火純規則', () => {
  it('抽中未擁有外觀會解鎖，重複外觀轉為對應碎片', () => {
    const pool0 = festivalCosmeticIds(0);
    expect(pool0.length).toBeGreaterThan(0);

    const stash = normalizeAccountStash({
      materials: { [FESTIVAL_BALL_IDS[0]]: 2 },
    });
    const emptyCos: CosmeticCollection = { owned: [], worn: {} };

    // 第一次 rng 0.5 -> 非卡片，選中 pool0 中間項 -> 新解鎖
    const r1 = rollFestivalBalls(stash, emptyCos, 0, 1, () => 0.5);
    expect(r1.ok).toBe(true);
    expect(r1.draws).toHaveLength(1);
    expect(r1.draws[0]?.duplicate).toBe(false);
    expect(r1.cosmetics.owned).toContain(r1.draws[0]!.itemId);

    // 第二次相同 rng -> 已擁有 -> 轉碎片
    const r2 = rollFestivalBalls(r1.stash, r1.cosmetics, 0, 1, () => 0.5);
    expect(r2.ok).toBe(true);
    expect(r2.draws[0]?.duplicate).toBe(true);
    expect(r2.stash.materials[FESTIVAL_FRAGMENT_IDS[0]]).toBe(1);
    expect(getFestivalBalances(r2.stash).balls[0]).toBe(0);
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
});
