import { describe, expect, it } from 'vitest';

import type { BattleEvent } from '@game/presentation';
import {
  BattleHitFeedback, hitSparkGroups, isDirectMonsterHit,
  monsterHitStopMs, monsterRecoilPixels, type MonsterHit,
} from './battle-hit-feedback';

const HIT: MonsterHit = {
  type: 'damage', x: 100, y: 200, amount: 14, crit: false,
  skillId: 'atk_sword', isPlayerTarget: false,
};
const TARGET = { id: 1, x: 100, y: 200, maxHp: 100, hitFlashMs: 120, facingX: 1 };
const PLAYER = { x: 50, y: 200 };

describe('戰鬥打擊回饋的時間與觸發條件', () => {
  it('直接命中才觸發，頭目擊殺優先於爆擊與 15% 門檻', () => {
    expect(isDirectMonsterHit(HIT)).toBe(true);
    expect(isDirectMonsterHit({ ...HIT, amount: 0 })).toBe(false);
    expect(isDirectMonsterHit({ ...HIT, isPlayerTarget: true })).toBe(false);
    expect(isDirectMonsterHit({ ...HIT, status: 'burn' })).toBe(false);
    expect(isDirectMonsterHit({ ...HIT, skillId: 'status_bleed' })).toBe(false);
    expect(monsterHitStopMs(14.999, 100, false, false)).toBe(0);
    expect(monsterHitStopMs(15, 100, false, false)).toBe(50);
    expect(monsterHitStopMs(1, 100, true, false)).toBe(50);
    expect(monsterHitStopMs(1, 100, true, true)).toBe(80);
  });

  it('後退最高 6 px 並於 120 毫秒回位', () => {
    expect(monsterRecoilPixels(0)).toBe(0);
    expect(monsterRecoilPixels(24)).toBe(6);
    expect(monsterRecoilPixels(90)).toBeLessThan(6);
    expect(monsterRecoilPixels(120)).toBe(0);
  });

  it('爆擊凍結 50 毫秒，解凍後才後退，閃白在第 80 毫秒結束', () => {
    const feedback = new BattleHitFeedback();
    const state = { monsters: [TARGET], player: PLAYER };
    feedback.consume(state, [{ ...HIT, crit: true }], 100, false);
    expect(feedback.pose(1, 149.9, false)).toMatchObject({ stopped: true, flash: true, recoilPixels: 0 });
    expect(feedback.pose(1, 150, false)).toMatchObject({ stopped: false, flash: true, recoilPixels: 0 });
    expect(feedback.pose(1, 174, false)).toMatchObject({ flash: true, recoilPixels: 6, directionX: 1, directionY: 0 });
    expect(feedback.pose(1, 180, false)?.flash).toBe(false);
    feedback.consume(state, [], 270, false);
    expect(feedback.pose(1, 270, false)).toBeUndefined();
  });

  it('天賦打擊保留較深的畫面後仰，普通命中不覆蓋且不移動模擬目標', () => {
    const feedback = new BattleHitFeedback();
    const target = Object.freeze({ ...TARGET });
    const state = { monsters: [target], player: PLAYER };
    feedback.consume(state, [{ ...HIT, part: 'icePrison' }], 100, false);
    expect(feedback.pose(1, 111, false)).toMatchObject({ stopped: true, flash: true });
    feedback.consume(state, [HIT], 133, false);
    expect(feedback.pose(1, 152, false)?.recoilPixels).toBeCloseTo(11.1);
    expect(feedback.pose(1, 152, true)?.recoilPixels).toBe(0);
    expect(target).toEqual(TARGET);
  });

  it('冰霜覆色只保留在冰牢命中的目標，到期即移除', () => {
    const feedback = new BattleHitFeedback();
    const state = { monsters: [TARGET, { ...TARGET, id: 2, x: 160 }], player: PLAYER };
    feedback.consume(state, [
      { type: 'fx', fx: 'fx_trial_ice_prison_enemy', x: 100, y: 200, radius: 10, durationMs: 400 },
    ], 100, true);
    expect(feedback.hasIceFrost(1, 499)).toBe(true);
    expect(feedback.hasIceFrost(2, 499)).toBe(false);
    feedback.consume(state, [], 500, true);
    expect(feedback.hasIceFrost(1, 500)).toBe(false);
  });

  it('頭目擊殺保留原影格 80 毫秒，普通怪物的重擊擊殺保留 50 毫秒', () => {
    const feedback = new BattleHitFeedback();
    const state = { monsters: [TARGET, { ...TARGET, id: 2, x: 150 }], player: PLAYER };
    feedback.consume(state, [], 90, false);
    /** 建立同位置的擊殺事件，用於區分一般怪物與頭目的停幀。 */
    const killed = (monsterId: number, tier: 'mvp' | 'normal', x: number): BattleEvent =>
      ({ type: 'monster_die', monsterId, tier, defId: 'test', x, y: 200 });
    feedback.consume({ ...state, monsters: [] }, [
      killed(1, 'mvp', 100), { ...HIT, x: 150, amount: 15 }, killed(2, 'normal', 150),
    ], 100, false);
    expect(feedback.retainsDefeated(1, 179.999, false)).toBe(true);
    expect(feedback.retainsDefeated(1, 180, false)).toBe(false);
    expect(feedback.retainsDefeated(2, 149.999, false)).toBe(true);
    expect(feedback.retainsDefeated(2, 150, false)).toBe(false);
  });

  it('每幀最多 24 組屬性火花，減少動態效果時火花減半並保留閃白', () => {
    const feedback = new BattleHitFeedback();
    const hits = Array.from({ length: 40 }, () => ({ ...HIT, crit: true, element: 'fire' }));
    expect(hitSparkGroups(hits, false)).toHaveLength(24);
    expect(hitSparkGroups(hits, false)[0]).toMatchObject({ count: 10, color: 0xff462f, durationMs: 280 });
    expect(feedback.consume({ monsters: [TARGET], player: PLAYER }, hits, 100, true)[0]).toMatchObject({ count: 5 });
    expect(feedback.pose(1, 124, true)).toMatchObject({ stopped: false, flash: true, recoilPixels: 0 });
    expect(hitSparkGroups([{ ...HIT, element: 'water' }, { ...HIT, element: 'wind' },
      { ...HIT, element: 'earth' }, HIT], true).map(({ color, count }) => [color, count]))
      .toEqual([[0x65c8ff, 4], [0xffdc58, 4], [0xc88751, 4], [0xffffff, 4]]);
  });

  it('座標相同且無法分辨目標時仍顯示火花，不凍結任一怪物', () => {
    const feedback = new BattleHitFeedback();
    const sparks = feedback.consume({ monsters: [TARGET, { ...TARGET, id: 2 }], player: PLAYER },
      [{ ...HIT, crit: true }], 100, false);
    expect(sparks).toHaveLength(1);
    expect(feedback.pose(1, 100, false)).toBeUndefined();
    expect(feedback.pose(2, 100, false)).toBeUndefined();
  });
});
