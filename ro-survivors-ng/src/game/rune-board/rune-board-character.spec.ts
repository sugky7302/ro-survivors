import { describe, expect, it } from 'vitest';
import { DEFAULT_CHARACTER_LOOK, createCharacter, initialStats, type Character } from '../characters';
import { BOARD_RUNES } from './rune-board.catalog';
import { ampBonusBySkill, characterRuneBoard, migrateTalentsToBoard, runeBoardContext } from './rune-board-character';
import { createRuneBoard } from './rune-board.rules';

/** 建立指定職業與 Job 等級的角色。 */
function hero(job: 'swordsman' | 'mage', jobLevel: number, extra: Partial<Character> = {}): Character {
  const base = createCharacter(
    { name: 'RuneHero', job, slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats() },
    { id: `rune-${job}`, createdAt: 1, characters: [] },
  );
  return { ...base, jobLevel, ...extra };
}

describe('角色符文存檔', () => {
  it('沒有符文資料時回傳 undefined，有則清理後回傳', () => {
    expect(characterRuneBoard(hero('mage', 10))).toBeUndefined();
    expect(characterRuneBoard(hero('mage', 10, { runeBoard: createRuneBoard() }))).toEqual(createRuneBoard());
    expect(runeBoardContext(hero('mage', 10, { runeBonusPoints: 4 }))).toMatchObject({ job: 'mage', jobLevel: 10, bonusPoints: 4 });
  });
});

describe('舊天賦轉已解鎖的符文', () => {
  it('有符文的節點解鎖並保留階數，純基本屬性節點被捨棄', () => {
    const board = migrateTalentsToBoard(hero('swordsman', 40, { talents: { 'swordsman.0.bash_dmg': 3, 'swordsman.0.sword_mastery': 5 } }));
    expect(Object.keys(board.inventory)).toEqual(['t.swordsman.0.bash_dmg']);
    expect(board.levels['t.swordsman.0.bash_dmg']).toBe(3);
  });

  it('Job 等級太低時依點數降級', () => {
    expect(migrateTalentsToBoard(hero('swordsman', 2, { talents: { 'swordsman.0.bash_dmg': 5 } })).levels['t.swordsman.0.bash_dmg']).toBe(2);
  });
});

describe('通用增幅符文', () => {
  it('火增幅只加到帶火標籤的技能，同標籤相加，不同標籤各自計入', () => {
    const fire = [BOARD_RUNES['g.amp.fire']];
    const both = [BOARD_RUNES['g.amp.fire'], BOARD_RUNES['g.amp.projectile']];
    expect(ampBonusBySkill(fire, ['firebolt', 'meteor_storm', 'bash']).get('firebolt')).toBeCloseTo(0.08);
    expect(ampBonusBySkill(fire, ['bash']).has('bash')).toBe(false);
    expect(ampBonusBySkill(both, ['firebolt']).get('firebolt')).toBeCloseTo(0.16);
  });
});
