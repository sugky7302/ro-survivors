import { describe, expect, it } from 'vitest';
import { JobId } from '../jobs/job.constants';
import { BOARD_RUNES } from './rune-board.catalog';
import { COST_RANGE, MODULE_COST } from './rune-board.constants';
import {
  addLayout, addRune, ampByTag, boardCapacity, createRuneBoard, effectiveCost, isLayoutValid, namedSkillWeights,
  placeRune, removeRune, resonantSchools, sanitizeRuneBoard, switchLayout, usedCapacity, activeRunes,
} from './rune-board.rules';
import type { RuneBoardState } from './rune-board.types';

const mage = { job: JobId.Mage } as const;
const wizard = { job: JobId.Mage, promotion: JobId.Wizard } as const;

/** 以庫存放滿指定符文，失敗即丟錯。 */
function place(state: RuneBoardState, character: typeof mage | typeof wizard, ...ids: string[]): RuneBoardState {
  let next = state;
  for (const id of ids) {
    next = addRune(next, id);
    const result = placeRune(next, character, id);
    if (!result.ok) throw new Error(`${id}: ${result.reason}`);
    next = result.state;
  }
  return next;
}

describe('符文目錄', () => {
  it('費用落在各模組區間且職業符文都有流派', () => {
    for (const rune of Object.values(BOARD_RUNES)) {
      const [min, max] = MODULE_COST[rune.module];
      expect(rune.cost, rune.id).toBeGreaterThanOrEqual(Math.max(min, COST_RANGE.min));
      expect(rune.cost, rune.id).toBeLessThanOrEqual(Math.min(max, COST_RANGE.max));
      if (rune.kind === 'class') expect(rune.school && rune.jobs?.length, rune.id).toBeTruthy();
      else expect(rune.jobs, rune.id).toBeUndefined();
    }
  });
});

describe('容量與放置', () => {
  it('容量只看職階', () => {
    expect(boardCapacity(mage)).toBe(8);
    expect(boardCapacity(wizard)).toBe(12);
    expect(boardCapacity({ ...wizard, advancedJob: 'high_wizard' })).toBe(14);
  });

  it('沒有持有或職業不符的符文不能放', () => {
    const state = createRuneBoard();
    expect(placeRune(state, mage, 'g.amp.fire')).toEqual({ ok: false, reason: 'notOwned' });
    expect(placeRune(addRune(state, 'c.venom.edge'), mage, 'c.venom.edge')).toEqual({ ok: false, reason: 'jobMismatch' });
    expect(placeRune(state, mage, 'nope')).toEqual({ ok: false, reason: 'unknownRune' });
  });

  it('同名不疊加，超出容量被拒絕且原資料不變', () => {
    let state = place(createRuneBoard(), mage, 'g.thr.projectile5', 'g.thr.area5', 'g.amp.fire');
    expect(usedCapacity(state.layouts[0])).toBe(6);
    expect(placeRune(state, mage, 'g.amp.fire')).toEqual({ ok: false, reason: 'duplicate' });
    state = addRune(addRune(state, 'g.amp.poison'), 'c.flame.burn');
    const before = JSON.stringify(state);
    expect(placeRune(state, mage, 'g.amp.poison').ok).toBe(true);
    expect(placeRune(state, mage, 'c.flame.burn')).toEqual({ ok: false, reason: 'overCapacity' });
    expect(JSON.stringify(state)).toBe(before);
  });

  it('全盤最多一顆轉換符文', () => {
    const placed = place(createRuneBoard(), wizard, 'c.flame.shift');
    expect(BOARD_RUNES['c.flame.shift'].cost).toBe(5);
    expect(placed.layouts[0]).toEqual(['c.flame.shift']);
  });

  it('拆裝免費且完整退回', () => {
    const placed = place(createRuneBoard(), mage, 'g.amp.fire');
    const removed = removeRune(placed, mage, 'g.amp.fire');
    expect(removed).toEqual({ ok: true, state: expect.objectContaining({ layouts: [[]], inventory: { 'g.amp.fire': 1 } }) });
    expect(removeRune(placed, mage, 'g.amp.melee')).toEqual({ ok: false, reason: 'notPlaced' });
  });
});

describe('流派共鳴', () => {
  it('同流派職業符文滿 3 顆時各減 1 容量，不影響通用符文', () => {
    const flame = ['c.flame.meteor', 'c.flame.burn', 'c.flame.rocket'];
    const layout = [...flame, 'g.amp.fire'];
    expect([...resonantSchools(layout)]).toEqual(['flame']);
    expect(usedCapacity(flame)).toBe(2 + 3 + 2 - 3);
    expect(usedCapacity(layout)).toBe(4 + 1);
    expect(effectiveCost(BOARD_RUNES['g.amp.fire'], resonantSchools(layout))).toBe(1);
    expect(usedCapacity(flame.slice(0, 2))).toBe(5);
  });

  it('共鳴讓原本放不下的盤面放得下，但拆掉後會超出時拒絕移除', () => {
    const state = place(createRuneBoard(), mage, 'c.flame.meteor', 'c.flame.burn', 'c.flame.rocket', 'g.thr.projectile5', 'g.amp.fire');
    expect(usedCapacity(state.layouts[0])).toBe(8);
    expect(isLayoutValid(state.layouts[0].filter((id) => id !== 'c.flame.rocket'), 8)).toBe(false);
    expect(removeRune(state, mage, 'c.flame.rocket')).toEqual({ ok: false, reason: 'resonanceBreak' });
    expect(removeRune(state, mage, 'g.thr.projectile5').ok).toBe(true);
  });

  it('費用不會低於 1', () => {
    expect(effectiveCost({ ...BOARD_RUNES['c.flame.meteor'], cost: 1 }, new Set(['flame']))).toBe(1);
  });
});

describe('盤面組與效果', () => {
  it('最多三組，可切換，各組獨立', () => {
    let state = place(createRuneBoard(), mage, 'g.amp.fire');
    for (let i = 0; i < 2; i += 1) {
      const added = addLayout(state);
      if (!added.ok) throw new Error(added.reason);
      state = added.state;
    }
    expect(addLayout(state)).toEqual({ ok: false, reason: 'layoutIndex' });
    expect(state.layouts).toEqual([['g.amp.fire'], [], []]);
    expect(switchLayout(state, 9)).toEqual({ ok: false, reason: 'layoutIndex' });
    const first = switchLayout(state, 0);
    expect(first.ok && activeRunes(first.state).map((rune) => rune.id)).toEqual(['g.amp.fire']);
  });

  it('增幅只進加算池，指名技能權重為 200', () => {
    const state = place(createRuneBoard(), wizard, 'g.amp.fire', 'c.flame.meteor');
    const runes = activeRunes(state);
    expect(ampByTag(runes)).toEqual({ fire: 8 });
    expect(namedSkillWeights(runes).get('meteor_storm')).toBe(200);
    expect(namedSkillWeights(runes).get('fire_bolt')).toBeUndefined();
  });
});

describe('讀檔清理', () => {
  it('丟棄未知、重複、無庫存、不可用與超容量的符文', () => {
    const raw = {
      version: 1, active: 5,
      inventory: { 'g.amp.fire': 1, 'c.venom.edge': 1, 'c.flame.burn': 1, ghost: 3, 'g.amp.melee': -1 },
      layouts: [['g.amp.fire', 'g.amp.fire', 'ghost', 'c.venom.edge', 'g.amp.melee', 'c.flame.burn']],
    };
    expect(sanitizeRuneBoard(raw, mage)).toEqual({
      version: 1, active: 0, inventory: { 'g.amp.fire': 1, 'c.venom.edge': 1, 'c.flame.burn': 1 },
      layouts: [['g.amp.fire', 'c.flame.burn']],
    });
    expect(sanitizeRuneBoard(undefined, mage)).toEqual(createRuneBoard());
  });
});
