import { describe, expect, it } from 'vitest';
import { DEFAULT_CHARACTER_LOOK, createCharacter, initialStats, type Character } from '../characters';
import { normalizeAccountStash } from '../inventory';
import { computeBattleStats } from '../characters/stats/compute-battle-stats';
import { addRune, placeRune, upgradeRune } from './rune-board.rules';
import { characterRuneBoard, migrateTalentsToBoard, runeBoardContext, withRuneBoardTalents } from './rune-board-character';
import type { RuneBoardState } from './rune-board.types';

const BASH = 't.swordsman.0.bash_dmg';

/** 一轉劍士，Job 20 級。 */
function swordsman(extra: Partial<Character> = {}): Character {
  const base = createCharacter(
    { name: 'RuneHero', job: 'swordsman', slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats() },
    { id: 'rune-hero', createdAt: 1, characters: [] },
  );
  return { ...base, jobLevel: 20, ...extra };
}

/** 擁有並放上重擊符文，升到指定等級。 */
function boardWithBash(character: Character, level: number): RuneBoardState {
  let state = addRune({ version: 1, inventory: {}, levels: {}, layouts: [[]], active: 0 }, BASH);
  const placed = placeRune(state, runeBoardContext(character), BASH);
  if (!placed.ok) throw new Error(placed.reason);
  state = placed.state;
  for (let current = 1; current < level; current += 1) {
    const up = upgradeRune(state, runeBoardContext(character), BASH);
    if (!up.ok) throw new Error(up.reason);
    state = up.state;
  }
  return state;
}

/** 重擊的傷害加成。 */
function bashDmg(character: Character): number {
  const input = { character, stash: normalizeAccountStash({}), runLevel: 1, passives: {}, runItems: {}, agiDexBuff: 0, easyMode: false, expandedContent: false };
  return computeBattleStats(input).stats.skillMods['bash']?.dmg ?? 0;
}

describe('符文盤接入戰鬥', () => {
  it('沒有符文盤時沿用舊天賦配點', () => {
    expect(bashDmg(swordsman({ talents: { 'swordsman.0.bash_dmg': 5 } }))).toBeCloseTo(0.3);
    expect(withRuneBoardTalents(swordsman())).toEqual(swordsman());
  });

  it('有符文盤時以符文等級還原的配點計算，舊配點不再生效', () => {
    const hero = swordsman({ talents: { 'swordsman.0.bash_dmg': 5 } });
    const withBoard = { ...hero, runeBoard: boardWithBash(hero, 3) };
    expect(bashDmg(withBoard)).toBeCloseTo(0.18);
    expect(bashDmg({ ...hero, runeBoard: { ...boardWithBash(hero, 1), layouts: [[]] } })).toBe(0);
  });

  it('點數不足時讀檔會降級，不會憑空多出效果', () => {
    const rich = swordsman({ jobLevel: 50 });
    const stored = { ...rich, jobLevel: 3, runeBoard: boardWithBash(rich, 5) };
    expect(characterRuneBoard(stored)?.levels[BASH]).toBe(3);
    expect(bashDmg(stored)).toBeCloseTo(0.18);
  });
});

describe('通用增幅符文', () => {
  /** 法師放上指定通用符文後的技能增傷。 */
  function mageMods(...ids: string[]): Readonly<Record<string, { readonly dmg?: number }>> {
    const base = createCharacter(
      { name: 'AmpMage', job: 'mage', slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats() },
      { id: 'amp-mage', createdAt: 1, characters: [] },
    );
    const hero: Character = { ...base, jobLevel: 10 };
    let board: RuneBoardState = { version: 1, inventory: {}, levels: {}, layouts: [[]], active: 0 };
    for (const id of ids) {
      const placed = placeRune(addRune(board, id), runeBoardContext(hero), id);
      if (!placed.ok) throw new Error(placed.reason);
      board = placed.state;
    }
    const input = { character: { ...hero, runeBoard: board }, stash: normalizeAccountStash({}), runLevel: 1, passives: {}, runItems: {}, agiDexBuff: 0, easyMode: false, expandedContent: false };
    return computeBattleStats(input).stats.skillMods;
  }

  it('火增幅只加到帶火標籤的技能，其他技能不變，同標籤相加進加算池', () => {
    const none = mageMods();
    const fire = mageMods('g.amp.fire');
    expect((fire['firebolt']?.dmg ?? 0) - (none['firebolt']?.dmg ?? 0)).toBeCloseTo(0.08);
    expect((fire['firebolt']?.dmg ?? 0)).toBeGreaterThan(0);
    const changed = Object.keys(fire).filter((id) => (fire[id]?.dmg ?? 0) !== (none[id]?.dmg ?? 0));
    expect(changed).toContain('firebolt');
    expect(changed.every((id) => id !== 'bash')).toBe(true);
    const both = mageMods('g.amp.fire', 'g.amp.projectile');
    expect((both['firebolt']?.dmg ?? 0) - (none['firebolt']?.dmg ?? 0)).toBeCloseTo(0.16);
  });
});

describe('指名技能權重', () => {
  it('放上指名技能的符文後，該招列入符文加權，拆下即消失', () => {
    const input = (character: Character) => ({
      character, stash: normalizeAccountStash({}), runLevel: 1, passives: {}, runItems: {},
      agiDexBuff: 0, easyMode: false, expandedContent: false,
    });
    const hero = swordsman();
    const withBoard = { ...hero, runeBoard: boardWithBash(hero, 1) };
    expect(computeBattleStats(input(withBoard)).loadout.runeSkillIds).toContain('bash');
    expect(computeBattleStats(input({ ...hero, runeBoard: { ...withBoard.runeBoard, layouts: [[]] } })).loadout.runeSkillIds ?? [])
      .not.toContain('bash');
  });
});

describe('舊天賦轉符文盤', () => {
  it('有符文的節點轉成符文並保留階數，純基本屬性節點被捨棄', () => {
    const hero = swordsman({ jobLevel: 40, talents: { 'swordsman.0.bash_dmg': 3, 'swordsman.0.sword_mastery': 5 } });
    const board = migrateTalentsToBoard(hero);
    expect(Object.keys(board.inventory)).toEqual([BASH]);
    expect(board.levels[BASH]).toBe(3);
    expect(board.layouts[0]).toEqual([BASH]);
  });

  it('Job 等級太低時依點數降級，且盤面不超過容量', () => {
    const hero = swordsman({ jobLevel: 2, talents: { 'swordsman.0.bash_dmg': 5 } });
    expect(migrateTalentsToBoard(hero).levels[BASH]).toBe(2);
  });
});
