import { describe, expect, it } from 'vitest';
import { JobId } from '../jobs/job.constants';
import { TALENT_CATALOG } from '../talents/talents.catalog';
import { BOARD_RUNES, isBasicStatTalent, talentToRune } from './rune-board.catalog';
import {
  addRune, createRuneBoard, downgradeRune, maxRuneLevel, namedSkillWeights, runeLevel, runePointsFree, runePointsInvested,
  runePointsSpent, runePointsTotal, sanitizeRuneBoard, upgradeCost, upgradeRune,
} from './rune-board.rules';
import type { RuneBoardState } from './rune-board.types';

const mage = { job: JobId.Mage } as const;
const rich = { job: JobId.Mage, jobLevel: 50 } as const;
const FIRE = 't.mage.0.firebolt_dmg';

/** 持有一顆符文的空存檔。 */
function owning(id: string): RuneBoardState {
  return addRune(createRuneBoard(), id);
}

describe('符文目錄', () => {
  it('每個非純基本屬性的天賦都有符文，純基本屬性天賦被剔除', () => {
    const nodes = Object.values(TALENT_CATALOG);
    expect(nodes.filter(isBasicStatTalent).length).toBeGreaterThan(300);
    for (const node of nodes) expect(Boolean(BOARD_RUNES[`t.${node.id}`]), node.id).toBe(!isBasicStatTalent(node));
    expect(isBasicStatTalent(TALENT_CATALOG['swordsman.0.sword_mastery'])).toBe(true);
    expect(isBasicStatTalent(TALENT_CATALOG['swordsman.0.bash_dmg'])).toBe(false);
  });

  it('職業符文都有流派與職業，通用符文沒有', () => {
    for (const rune of Object.values(BOARD_RUNES)) {
      if (rune.kind === 'class') expect(rune.school && rune.jobs?.length && rune.talentId, rune.id).toBeTruthy();
      else expect(rune.jobs, rune.id).toBeUndefined();
    }
  });

  it('流派沿用原天賦分支，每個職業三個流派', () => {
    const schools = new Set(Object.values(BOARD_RUNES).filter((r) => r.jobs?.includes(JobId.Mage)).map((r) => r.school));
    expect([...schools].sort()).toEqual(['mage.0', 'mage.1', 'mage.2']);
    expect(talentToRune(TALENT_CATALOG['mage.0.firebolt_dmg'])).toMatchObject({
      id: FIRE, school: 'mage.0', skill: 'firebolt', maxRank: 5, module: 'amp',
    });
  });
});

describe('符文點數與等級', () => {
  it('點數：Job 等級 1 級 1 點，轉職前等級與成就點數也計入', () => {
    expect(runePointsTotal({ job: JobId.Mage, jobLevel: 30 })).toBe(30);
    expect(runePointsTotal({ job: JobId.Mage, promotion: JobId.Wizard, jobLevel: 12, baseJobLevel: 30, bonusPoints: 5 })).toBe(47);
    expect(runePointsTotal(mage)).toBe(0);
  });

  it('升級耗點：1→2 花 1、2→3 花 2，累計投入正確', () => {
    expect([1, 2, 3, 4].map(upgradeCost)).toEqual([1, 2, 3, 4]);
    expect([1, 2, 3, 4, 5].map(runePointsInvested)).toEqual([0, 1, 3, 6, 10]);
  });

  it('新符文 1 級，等級上限等於原天賦階數，達上限後拒絕', () => {
    const rune = BOARD_RUNES[FIRE];
    expect(maxRuneLevel(rune)).toBe(5);
    expect(maxRuneLevel(BOARD_RUNES['g.amp.fire'])).toBe(1);
    let state = owning(FIRE);
    expect(runeLevel(rune, state.levels)).toBe(1);
    for (let i = 0; i < 4; i += 1) {
      const up = upgradeRune(state, rich, FIRE);
      if (!up.ok) throw new Error(up.reason);
      state = up.state;
    }
    expect(runeLevel(rune, state.levels)).toBe(5);
    expect(upgradeRune(state, rich, FIRE)).toEqual({ ok: false, reason: 'maxLevel' });
    expect(upgradeRune(createRuneBoard(), rich, FIRE)).toEqual({ ok: false, reason: 'notOwned' });
    expect(upgradeRune(state, rich, 'nope')).toEqual({ ok: false, reason: 'unknownRune' });
  });

  it('點數不足拒絕，降級全額退回', () => {
    const three = { job: JobId.Mage, jobLevel: 3 } as const;
    let state = owning(FIRE);
    for (const expected of [1, 3]) {
      const up = upgradeRune(state, three, FIRE);
      if (!up.ok) throw new Error(up.reason);
      state = up.state;
      expect(runePointsSpent(state)).toBe(expected);
    }
    expect(runePointsFree(state, three)).toBe(0);
    expect(upgradeRune(state, three, FIRE)).toEqual({ ok: false, reason: 'notEnoughPoints' });
    expect(upgradeRune(state, { ...three, bonusPoints: 3 }, FIRE).ok).toBe(true);
    const down = downgradeRune(state, FIRE);
    expect(down.ok && runePointsSpent(down.state)).toBe(1);
    expect(downgradeRune(createRuneBoard(), FIRE)).toEqual({ ok: false, reason: 'minLevel' });
  });

  it('指名技能的學習權重為 200', () => {
    const weights = namedSkillWeights([BOARD_RUNES[FIRE], BOARD_RUNES['g.amp.fire']]);
    expect(weights.get('firebolt')).toBe(200);
    expect(weights.get('meteor')).toBeUndefined();
  });
});

describe('讀檔清理', () => {
  it('丟棄未知、不可用的符文與非法等級，舊版盤面欄位被忽略', () => {
    const raw = {
      version: 1, layouts: [['g.amp.fire']], active: 2,
      inventory: { 'g.amp.fire': 1, 't.thief.0.toxicology': 1, [FIRE]: 1, ghost: 3, 'g.amp.melee': -1 },
      levels: { [FIRE]: 99, ghost: 4, 'g.amp.fire': 3 },
    };
    expect(sanitizeRuneBoard(raw, rich)).toEqual({
      version: 1, inventory: { 'g.amp.fire': 1, [FIRE]: 1 }, levels: { [FIRE]: 5 },
    });
    expect(sanitizeRuneBoard(undefined, mage)).toEqual(createRuneBoard());
  });

  it('點數被收回時從等級最高者開始降級，不會超支', () => {
    const state = sanitizeRuneBoard({ version: 1, inventory: { [FIRE]: 1 }, levels: { [FIRE]: 5 } }, { job: JobId.Mage, jobLevel: 6 });
    expect(state.levels[FIRE]).toBe(4);
    expect(runePointsFree(state, { job: JobId.Mage, jobLevel: 6 })).toBeGreaterThanOrEqual(0);
  });
});
