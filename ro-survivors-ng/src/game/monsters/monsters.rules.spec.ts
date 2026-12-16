import { describe, expect, it } from 'vitest';
import { eliteMonsterHp, getMonster, isBoss, isMini, isMvp, monstersByTier, scaledMonsterHp } from './monsters.rules';

describe('monster-rules', () => {
  it('依階級收錄原生、金字塔及蟻群魔物', () => {
    expect(monstersByTier('normal')).toHaveLength(127);
    expect(monstersByTier('mini')).toHaveLength(37);
    expect(monstersByTier('mvp')).toHaveLength(24);
  });

  it('getMonster 依 id 查詢', () => {
    expect(getMonster('poring')?.hp).toBe(30);
    expect(getMonster('dark_snake_lord')?.tier).toBe('mvp');
  });

  it('isBoss/isMini/isMvp 分級', () => {
    const drake = getMonster('drake');
    expect(drake && isBoss(drake)).toBe(true);
    expect(drake && isMvp(drake)).toBe(true);
    const eclipse = getMonster('eclipse');
    expect(eclipse && isMini(eclipse)).toBe(true);
    const poring = getMonster('poring');
    expect(poring && isBoss(poring)).toBe(false);
  });

  it('scaledMonsterHp 隨時間成長', () => {
    const poring = getMonster('poring');
    expect(poring && scaledMonsterHp(poring, 0)).toBe(30);
    expect(poring && scaledMonsterHp(poring, 240)).toBe(60);
  });

  it('eliteMonsterHp 為成長血量乘精英倍率', () => {
    const poring = getMonster('poring');
    expect(poring && eliteMonsterHp(poring, 0)).toBe(30 * 6);
  });
});
