import { describe, expect, it } from 'vitest';
import { createCharacter, DEFAULT_CHARACTER_LOOK } from '../../characters/character.rules';
import { initialStats } from '../../characters/character-growth.rules';
import { computeLoadoutStats } from '../../characters/stats/battle-stat-projection';
import { normalizeAccountStash } from '../../inventory/account-stash';
import { expeditionBanishLimit } from './expedition';
import { expeditionPool, resolveExpedition } from './expedition-pool';

describe('出征配置', () => {
  it.each([[5, 0], [6, 0], [7, 1], [10, 4], [12, 4]])('候選數 %i 可放逐 %i 招', (size, expected) => {
    expect(expeditionBanishLimit(size, true)).toBe(expected);
    expect(expeditionBanishLimit(size, false)).toBe(0);
  });

  it('權重重疊取最高值，未解鎖技能不因符文進池，換裝後重驗核心及額度', () => {
    const character = createCharacter(
      { name: 'Mage', job: 'mage', slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats() },
      { id: 'mage', createdAt: 1, characters: [] },
    );
    const { loadout } = computeLoadoutStats({ character, stash: normalizeAccountStash() });
    const pool = expeditionPool(character, { ...loadout, runeSkillIds: ['coldbolt', 'bash'] },
      { firebolt: 1, coldbolt: 1, lightning: 2 });
    expect(pool.map(skill => skill.id)).not.toContain('bash');
    expect(pool.slice(0, 4).map(skill => skill.weight)).toEqual([150, 200, 200, 100]);
    const saved = { core: 'firebolt', banished: ['coldbolt', 'lightning'] };
    expect(resolveExpedition(pool.slice(1, 8), true, saved)).toMatchObject({ core: null, banished: ['coldbolt'] });
    expect(resolveExpedition(pool, false, saved)).toMatchObject({ core: 'firebolt', banished: [] });
    expect(saved.banished).toHaveLength(2);
  });
});
