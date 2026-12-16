import { describe, expect, it } from 'vitest';
import { JobId } from '../jobs/job.constants';
import { TALENT_CATALOG } from '../talents/talents.catalog';
import { BOARD_RUNES, isBasicStatTalent, talentToRune } from './rune-board.catalog';
import { COST_RANGE, MODULE_COST } from './rune-board.constants';
import {
  activeRunes, addLayout, addRune, levelCost, maxRuneLevel, downgradeRune, runePointsFree, runePointsSpent, runePointsTotal, runeLevel, upgradeRune, ampByTag, boardCapacity, boardTalentAllocations, createRuneBoard, effectiveCost,
  isLayoutValid, namedSkillWeights, placeRune, removeRune, resonantSchools, sanitizeRuneBoard, switchLayout, usedCapacity,
} from './rune-board.rules';
import type { RuneBoardState } from './rune-board.types';

const mage = { job: JobId.Mage } as const;
const wizard = { job: JobId.Mage, promotion: JobId.Wizard } as const;
const rich = { job: JobId.Mage, jobLevel: 50 } as const;
const thief = { job: JobId.Thief } as const;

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

/** 法師火系三顆各 2 容量的符文。 */
const FLAME = ['t.mage.0.firebolt_dmg', 't.mage.0.firewall_dmg', 't.mage.0.firewall_cd'];

/** 火系三顆都升到最高級。 */
const MAXED = Object.fromEntries(FLAME.map((id) => [id, BOARD_RUNES[id].maxRank as number]));

describe('符文目錄', () => {
  it('費用落在各模組區間且職業符文都有流派與職業', () => {
    for (const rune of Object.values(BOARD_RUNES)) {
      const [min, max] = MODULE_COST[rune.module];
      expect(rune.cost, rune.id).toBeGreaterThanOrEqual(Math.max(min, COST_RANGE.min));
      expect(rune.cost, rune.id).toBeLessThanOrEqual(Math.min(max, COST_RANGE.max));
      if (rune.kind === 'class') expect(rune.school && rune.jobs?.length && rune.talentId, rune.id).toBeTruthy();
      else expect(rune.jobs, rune.id).toBeUndefined();
    }
  });

  it('每個非純基本屬性的天賦都有符文，純基本屬性天賦被剔除', () => {
    const nodes = Object.values(TALENT_CATALOG);
    const dropped = nodes.filter(isBasicStatTalent);
    expect(dropped.length).toBeGreaterThan(300);
    for (const node of nodes) {
      expect(Boolean(BOARD_RUNES[`t.${node.id}`]), node.id).toBe(!isBasicStatTalent(node));
    }
    expect(isBasicStatTalent(TALENT_CATALOG['swordsman.0.sword_mastery'])).toBe(true);
    expect(isBasicStatTalent(TALENT_CATALOG['swordsman.0.bash_dmg'])).toBe(false);
  });

  it('流派沿用原天賦分支，每個職業三個流派', () => {
    const schools = new Set(Object.values(BOARD_RUNES).filter((r) => r.jobs?.includes(JobId.Mage)).map((r) => r.school));
    expect([...schools].sort()).toEqual(['mage.0', 'mage.1', 'mage.2']);
    expect(talentToRune(TALENT_CATALOG['mage.0.firebolt_dmg'])).toMatchObject({
      id: 't.mage.0.firebolt_dmg', school: 'mage.0', skill: 'firebolt', maxRank: 5, cost: 2, module: 'amp',
    });
  });
});

describe('容量與放置', () => {
  it('容量只看職階', () => {
    expect(boardCapacity(mage)).toBe(8);
    expect(boardCapacity(wizard)).toBe(12);
    expect(boardCapacity({ ...wizard, advancedJob: 'high_wizard' })).toBe(14);
  });

  it('沒有持有或職業不符的符文不能放，轉職後可用原職業符文', () => {
    const state = createRuneBoard();
    expect(placeRune(state, mage, 'g.amp.fire')).toEqual({ ok: false, reason: 'notOwned' });
    expect(placeRune(addRune(state, FLAME[0]), thief, FLAME[0])).toEqual({ ok: false, reason: 'jobMismatch' });
    expect(placeRune(state, mage, 'nope')).toEqual({ ok: false, reason: 'unknownRune' });
    expect(placeRune(addRune(state, FLAME[0]), wizard, FLAME[0]).ok).toBe(true);
  });

  it('同名不疊加，超出容量被拒絕且原資料不變', () => {
    let state = place(createRuneBoard(), mage, 'g.thr.projectile5', 'g.thr.area5', 'g.amp.fire');
    expect(usedCapacity(state.layouts[0])).toBe(6);
    expect(placeRune(state, mage, 'g.amp.fire')).toEqual({ ok: false, reason: 'duplicate' });
    state = addRune(addRune(state, 'g.amp.poison'), FLAME[0]);
    const before = JSON.stringify(state);
    expect(placeRune(state, mage, 'g.amp.poison').ok).toBe(true);
    expect(placeRune(state, mage, FLAME[0]).ok).toBe(true);
    const full = place(state, mage, 'g.amp.poison');
    expect(placeRune(full, mage, FLAME[0])).toEqual({ ok: false, reason: 'overCapacity' });
    expect(JSON.stringify(state)).toBe(before);
  });

  it('拆裝免費且完整退回', () => {
    const placed = place(createRuneBoard(), mage, 'g.amp.fire');
    expect(removeRune(placed, mage, 'g.amp.fire')).toEqual({
      ok: true, state: expect.objectContaining({ layouts: [[]], inventory: { 'g.amp.fire': 1 } }),
    });
    expect(removeRune(placed, mage, 'g.amp.melee')).toEqual({ ok: false, reason: 'notPlaced' });
  });
});

describe('流派共鳴', () => {
  it('同流派職業符文滿 3 顆時各減 1 容量，不影響通用符文', () => {
    const layout = [...FLAME, 'g.amp.fire'];
    expect([...resonantSchools(layout)]).toEqual(['mage.0']);
    expect(usedCapacity(FLAME, MAXED)).toBe(6 - 3);
    expect(usedCapacity(layout, MAXED)).toBe(3 + 1);
    expect(effectiveCost(BOARD_RUNES['g.amp.fire'], resonantSchools(layout))).toBe(1);
    expect(usedCapacity(FLAME.slice(0, 2), MAXED)).toBe(4);
  });

  it('拆掉共鳴成員會超出容量時拒絕移除', () => {
    const state = place({ ...createRuneBoard(), levels: MAXED }, mage, ...FLAME, 'g.thr.projectile5', 'g.thr.area5');
    expect(usedCapacity(state.layouts[0], MAXED)).toBe(8);
    expect(isLayoutValid(state.layouts[0].filter((id) => id !== FLAME[2]), 8, MAXED)).toBe(false);
    expect(removeRune(state, mage, FLAME[2])).toEqual({ ok: false, reason: 'resonanceBreak' });
    expect(removeRune(state, mage, 'g.thr.area5').ok).toBe(true);
  });

  it('費用不會低於 1', () => {
    expect(effectiveCost({ ...BOARD_RUNES[FLAME[0]], cost: 1 }, new Set(['mage.0']))).toBe(1);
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

  it('增幅只進加算池，指名技能權重為 200，天賦符文還原為對應等級的配點', () => {
    const state = place({ ...createRuneBoard(), levels: { [FLAME[0]]: 5 } }, wizard, 'g.amp.fire', FLAME[0]);
    const runes = activeRunes(state);
    expect(ampByTag(runes)).toEqual({ fire: 8 });
    expect(namedSkillWeights(runes).get('firebolt')).toBe(200);
    expect(namedSkillWeights(runes).get('meteor')).toBeUndefined();
    expect(boardTalentAllocations(state)).toEqual({ 'mage.0.firebolt_dmg': 5 });
  });
});

describe('符文等級', () => {
  const rune = BOARD_RUNES[FLAME[0]];

  it('費用與等級成正比，滿級為目錄費用，等級越高費用越高', () => {
    expect([1, 2, 3, 4, 5].map((level) => levelCost(rune, level))).toEqual([1, 1, 2, 2, 2]);
    const three = BOARD_RUNES['t.mage.0.firewall_cd'];
    expect(maxRuneLevel(three)).toBe(3);
    expect([1, 2, 3].map((level) => levelCost(three, level))).toEqual([1, 2, 2]);
    expect(maxRuneLevel(BOARD_RUNES['g.amp.fire'])).toBe(1);
  });

  it('新符文 1 級，升級對應天賦階數，達上限後拒絕', () => {
    let state = addRune(createRuneBoard(), FLAME[0]);
    expect(boardTalentAllocations(place(state, mage, FLAME[0]))).toEqual({ 'mage.0.firebolt_dmg': 1 });
    for (let i = 0; i < 4; i += 1) {
      const up = upgradeRune(state, rich, FLAME[0]);
      if (!up.ok) throw new Error(up.reason);
      state = up.state;
    }
    expect(runeLevel(rune, state.levels)).toBe(5);
    expect(upgradeRune(state, rich, FLAME[0])).toEqual({ ok: false, reason: 'maxLevel' });
    expect(upgradeRune(createRuneBoard(), rich, FLAME[0])).toEqual({ ok: false, reason: 'notOwned' });
  });

  it('已放上盤面的符文升級後超出容量時拒絕，未放上則允許', () => {
    const full = place(createRuneBoard(), mage, 'g.thr.projectile5', 'g.thr.area5', FLAME[0], FLAME[1], 'g.amp.fire');
    expect(usedCapacity(full.layouts[0], full.levels)).toBe(8);
    const second = upgradeRune(full, rich, FLAME[0]);
    if (!second.ok) throw new Error(second.reason);
    const toThree = upgradeRune(second.state, rich, FLAME[0]);
    expect(toThree).toEqual({ ok: false, reason: 'overCapacity' });
    const spare = addRune(full, FLAME[2]);
    expect(upgradeRune(spare, rich, FLAME[2]).ok).toBe(true);
  });

  it('讀檔清理等級：丟棄無庫存與非法等級，並限制上限', () => {
    const clean = sanitizeRuneBoard({
      version: 1, inventory: { [FLAME[0]]: 1, [FLAME[1]]: 1 }, levels: { [FLAME[0]]: 99, [FLAME[1]]: -2, ghost: 3, 'g.amp.fire': 4 },
      layouts: [[]], active: 0,
    }, rich);
    expect(clean.levels).toEqual({ [FLAME[0]]: 5 });
    const poor = sanitizeRuneBoard(clean, { job: JobId.Mage, jobLevel: 6 });
    expect(runePointsFree(poor, { job: JobId.Mage, jobLevel: 6 })).toBeGreaterThanOrEqual(0);
    expect(poor.levels[FLAME[0]]).toBe(4);
  });

  it('符文點數：Job 等級 1 級 1 點，轉職前等級與成就點數也計入', () => {
    expect(runePointsTotal({ job: JobId.Mage, jobLevel: 30 })).toBe(30);
    expect(runePointsTotal({ ...wizard, jobLevel: 12, baseJobLevel: 30, bonusPoints: 5 })).toBe(47);
    expect(runePointsTotal(mage)).toBe(0);
  });

  it('升級耗點：1→2 花 1、2→3 花 2，點數不足拒絕，降級全額退回', () => {
    const one = { job: JobId.Mage, jobLevel: 3 } as const;
    let state = addRune(createRuneBoard(), FLAME[0]);
    const first = upgradeRune(state, one, FLAME[0]);
    if (!first.ok) throw new Error(first.reason);
    state = first.state;
    expect(runePointsSpent(state)).toBe(1);
    const second = upgradeRune(state, one, FLAME[0]);
    if (!second.ok) throw new Error(second.reason);
    state = second.state;
    expect(runePointsSpent(state)).toBe(3);
    expect(runePointsFree(state, one)).toBe(0);
    expect(upgradeRune(state, one, FLAME[0])).toEqual({ ok: false, reason: 'notEnoughPoints' });
    expect(upgradeRune(state, { ...one, bonusPoints: 3 }, FLAME[0]).ok).toBe(true);
    const down = downgradeRune(state, FLAME[0]);
    expect(down.ok && runePointsSpent(down.state)).toBe(1);
    expect(downgradeRune(createRuneBoard(), FLAME[0])).toEqual({ ok: false, reason: 'minLevel' });
  });
});

describe('讀檔清理', () => {
  it('丟棄未知、重複、無庫存、不可用與超容量的符文', () => {
    const raw = {
      version: 1, active: 5,
      inventory: { 'g.amp.fire': 1, 't.thief.0.toxicology': 1, [FLAME[0]]: 1, ghost: 3, 'g.amp.melee': -1 },
      layouts: [['g.amp.fire', 'g.amp.fire', 'ghost', 't.thief.0.toxicology', 'g.amp.melee', FLAME[0]]],
    };
    expect(sanitizeRuneBoard(raw, mage)).toEqual({
      version: 1, active: 0, levels: {}, inventory: { 'g.amp.fire': 1, 't.thief.0.toxicology': 1, [FLAME[0]]: 1 },
      layouts: [['g.amp.fire', FLAME[0]]],
    });
    expect(sanitizeRuneBoard(undefined, mage)).toEqual(createRuneBoard());
  });
});
