import { describe, expect, it } from 'vitest';
import { normalizeCharacter } from '../../characters/character.rules';
import { resolveRoomSkills, roomSkillPool } from './room-skills';

describe('遠征隊長的職業技能', () => {
  it('魔法師可指定冰箭術，角色經過存檔與讀檔仍保留順序', () => {
    const hero = normalizeCharacter({
      id: 'mage', name: 'Mage', slot: 0, job: 'mage', record: {},
      look: { gender: 'm', cloth: 0, hair: 1, hairColor: 0 },
      expedition: { core: 'coldbolt', designated: ['coldbolt', 'firebolt', 'lightning'], banished: ['soul_strike'] },
    });
    const pool = roomSkillPool(hero);
    expect(pool).not.toContain('bash');
    expect(roomSkillPool({ ...hero, job: 'taekwon' })).not.toContain('counter_kick');
    expect(roomSkillPool({ ...hero, job: 'swordsman' })).toContain('bash');
    expect(resolveRoomSkills(pool, hero.expedition)).toEqual({
      designated: ['coldbolt', 'firebolt', 'lightning'], banished: ['soul_strike'],
    });
  });

  it('保留舊核心，只從有效且不重複的 9 招中放逐 4 招', () => {
    const pool = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'a'];
    expect(resolveRoomSkills(pool, { core: 'b', banished: ['x', 'a', 'b', 'a', 'c', 'd', 'e'] }))
      .toEqual({ designated: ['b'], banished: ['a', 'c', 'd', 'e'] });
    expect(resolveRoomSkills(pool)).toEqual({ designated: [], banished: [] });
  });

  it.each([[4, 0], [5, 0], [6, 1], [9, 4], [10, 5], [12, 5]])(
    '有 %i 招時最多放逐 %i 招，指定技能不占放逐名額',
    (size, limit) => {
      const pool = Array.from({ length: size }, (_, i) => String(i));
      const saved = { core: '0', designated: ['0', '1'], banished: pool };
      expect(resolveRoomSkills(pool, saved)).toEqual({
        designated: ['0', '1'], banished: pool.slice(2, 2 + limit),
      });
    },
  );
});
