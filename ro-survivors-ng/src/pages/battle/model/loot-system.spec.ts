import { describe, expect, it } from 'vitest';

import { DEFAULT_DIFFICULTY } from '@entities/difficulty';
import type { MonsterTier } from '@entities/monster';

import { CARD_DROP_RATE_BOSS, CARD_DROP_RATE_MOB } from './battle-constants';
import { MONSTER_CARD_DROPS } from './data/battle-tables.data';
import { rollMonsterDeathDrops } from './loot-system';
import type { RuntimeMonster } from './wave-spawner';

function monster(defId: string, tier: MonsterTier): RuntimeMonster {
  return {
    id: 1,
    defId,
    def: { id: defId, name: defId, level: 1, hp: 100, speed: 1, damage: 1, exp: 100, radius: 12, tier },
    tier,
    elite: false,
    isT3Unit: false,
    x: 100,
    y: 100,
    hp: 100,
    maxHp: 100,
    exp: 100,
    gemMult: 1,
    radius: 12,
  } as unknown as RuntimeMonster;
}

function rolls(overrides: Partial<Parameters<typeof rollMonsterDeathDrops>[0]> = {}) {
  return rollMonsterDeathDrops({
    monster: monster('poring', 'mvp'),
    difficulty: DEFAULT_DIFFICULTY,
    stageTier: 1,
    isStory: false,
    isSeason: false,
    elapsedSec: 0,
    lastMeatAtSec: 0,
    playerHp: 100,
    playerMaxHp: 100,
    discovery: 0,
    extraGemChance: 0,
    potionDropMult: 1,
    zenyMult: 1,
    rng: () => 0.5,
    nextPickupId: () => 1,
    ...overrides,
  });
}

const cardId = MONSTER_CARD_DROPS['poring']!;

describe('rollMonsterDeathDrops 卡片掉落（原作 Co.killEnemy）', () => {
  it('MVP 以 boss 機率掉落專屬卡片（固定 RNG 小於機率）', () => {
    const res = rolls({ rng: () => CARD_DROP_RATE_BOSS * 0.5 });
    expect(res.pickups.filter((p) => p.kind === 'card')).toHaveLength(1);
    expect(res.pickups.find((p) => p.kind === 'card')).toMatchObject({ itemId: cardId });
  });

  it('MVP 在 RNG 大於機率時不掉卡', () => {
    const res = rolls({ rng: () => 0.5 });
    expect(res.pickups.filter((p) => p.kind === 'card')).toHaveLength(0);
  });

  it('一般怪物（非 boss）不會以 boss 機率掉 MVP 專屬卡片', () => {
    const normal = rolls({
      monster: monster('poring', 'normal'),
      rng: () => CARD_DROP_RATE_BOSS * 0.5, // 0.005：小於 boss 率但大於 mob 率
    });
    expect(normal.pickups.filter((p) => p.kind === 'card')).toHaveLength(0);
  });

  it('一般怪物以 mob 機率掉自己的卡片', () => {
    const normal = rolls({
      monster: monster('poring', 'normal'),
      rng: () => CARD_DROP_RATE_MOB * 0.5,
    });
    expect(normal.pickups.filter((p) => p.kind === 'card')).toHaveLength(1);
    expect(normal.pickups.find((p) => p.kind === 'card')).toMatchObject({ itemId: cardId });
  });

  it('easy 難度 boss 不掉卡（原作 boss && easy → 0）', () => {
    const res = rolls({
      difficulty: { ...DEFAULT_DIFFICULTY, easy: 1 },
      rng: () => 0,
    });
    expect(res.pickups.filter((p) => p.kind === 'card')).toHaveLength(0);
  });
});
