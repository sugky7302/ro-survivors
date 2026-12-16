import { describe, expect, it } from 'vitest';
import { DEFAULT_CHARACTER_LOOK, createCharacter, initialStats, type Character } from '../characters';
import { BOARD_RUNES } from './rune-board.catalog';
import { RARE_RUNE_DROP_CHANCE } from './rune-board.constants';
import { createRuneBoard } from './rune-board.rules';
import { grantRareRune, rareRuneDrop } from './rune-board-drops';

/** 已建立符文盤的一轉劍士。 */
function hero(withBoard = true): Character {
  const base = createCharacter(
    { name: 'DropHero', job: 'swordsman', slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats() },
    { id: 'drop-hero', createdAt: 1, characters: [] },
  );
  return withBoard ? { ...base, runeBoard: createRuneBoard() } : base;
}

/** 找出會掉落的結算識別碼。 */
function droppingId(): string {
  for (let i = 0; i < 500; i += 1) if (rareRuneDrop(`run-${i}`, true)) return `run-${i}`;
  throw new Error('找不到會掉落的結算');
}

describe('稀有符文掉落', () => {
  it('只在擊敗最終首領時判定，結果固定可重現，且只掉稀有符文', () => {
    expect(rareRuneDrop('run-1', false)).toBeUndefined();
    expect(rareRuneDrop('', true)).toBeUndefined();
    const id = droppingId();
    expect(rareRuneDrop(id, true)).toBe(rareRuneDrop(id, true));
    expect(BOARD_RUNES[rareRuneDrop(id, true) as string].rare).toBe(true);
  });

  it('掉落率約為設定值', () => {
    const hits = Array.from({ length: 4000 }, (_, i) => rareRuneDrop(`s-${i}`, true)).filter(Boolean).length;
    expect(hits / 4000).toBeGreaterThan(RARE_RUNE_DROP_CHANCE - 0.05);
    expect(hits / 4000).toBeLessThan(RARE_RUNE_DROP_CHANCE + 0.05);
  });

  it('直接進符文盤庫存，同一結算重試不重複發放', () => {
    const id = droppingId();
    const rune = rareRuneDrop(id, true) as string;
    const once = grantRareRune(hero(), id, true);
    expect(once.runeBoard?.inventory[rune]).toBe(1);
    expect(once.runeBoard?.rewardedRuns).toEqual([id]);
    expect(grantRareRune(once, id, true)).toBe(once);
  });

  it('沒有符文盤或沒打贏首領時不發放，也不改動角色', () => {
    const id = droppingId();
    const legacy = hero(false);
    expect(grantRareRune(legacy, id, true)).toBe(legacy);
    const board = hero();
    expect(grantRareRune(board, id, false)).toBe(board);
  });
});
