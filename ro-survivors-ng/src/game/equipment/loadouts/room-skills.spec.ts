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

  it('保留舊核心，只從有效且不重複的 9 招中放逐 3 招', () => {
    const pool = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'a'];
    expect(resolveRoomSkills(pool, { core: 'b', banished: ['x', 'a', 'b', 'a', 'c', 'd', 'e'] }))
      .toEqual({ designated: ['b'], banished: ['a', 'c', 'd'] });
    expect(resolveRoomSkills(pool.slice(0, 6), { core: null, banished: ['a'] }).banished).toEqual([]);
    expect(resolveRoomSkills(pool)).toEqual({ designated: [], banished: [] });
  });
});
