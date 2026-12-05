import { describe, expect, it } from 'vitest';
import {
  damageNumberColor,
  hitFlashColor,
  monsterScale,
  shakeOffset,
  telegraphOpacity,
} from './battle-scene';
import type { BattleMonsterState } from '../model/battle-state';

function monster(overrides: Partial<BattleMonsterState>): BattleMonsterState {
  return {
    id: 1,
    defId: 'poring',
    name: 'Poring',
    sprite: 'poring',
    tier: 'normal',
    elite: false,
    enraged: false,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    facingX: 1,
    radius: 14,
    scale: 1,
    hp: 10,
    maxHp: 10,
    speed: 1,
    damage: 1,
    exp: 1,
    hitFlashMs: 0,
    attackCooldownMs: 0,
    statuses: {
      poisonMs: 0, poisonStacks: 0, poisonDps: 0, burnMs: 0, burnDps: 0,
      bleedMs: 0, bleedDps: 0, slowMs: 0, slowFactor: 1, stunMs: 0,
      freezeMs: 0, petrifyMs: 0, vulnMs: 0, vulnMult: 1, markedMs: 0,
    },
    ...overrides,
  };
}

describe('battle-scene 純規則', () => {
  it('monsterScale：精英 1.25、Boss 1.5、普通 1', () => {
    expect(monsterScale(monster({}))).toBeCloseTo(1);
    expect(monsterScale(monster({ elite: true }))).toBeCloseTo(1.25);
    expect(monsterScale(monster({ tier: 'mvp' }))).toBeCloseTo(1.5);
    expect(monsterScale(monster({ tier: 'mini', elite: true }))).toBeCloseTo(1.875);
  });

  it('telegraphOpacity：越接近結束越濃', () => {
    expect(telegraphOpacity(1000, 1000)).toBeCloseTo(0.25);
    expect(telegraphOpacity(0, 1000)).toBeCloseTo(0.75);
    expect(telegraphOpacity(500, 0)).toBe(0);
  });

  it('shakeOffset：無震幅時為零', () => {
    expect(shakeOffset(0, 0)).toEqual({ x: 0, y: 0 });
  });

  it('shakeOffset：震幅夾在合理範圍', () => {
    const offset = shakeOffset(100, 24);
    expect(Math.abs(offset.x)).toBeLessThanOrEqual(24);
    expect(Math.abs(offset.y)).toBeLessThanOrEqual(24);
  });

  it('damageNumberColor：爆擊金、毒紫、玩家受擊紅、一般白', () => {
    expect(damageNumberColor({ type: 'heal', x: 0, y: 0, amount: 1 })).toBe('#7de36b');
    expect(
      damageNumberColor({ type: 'damage', x: 0, y: 0, amount: 1, crit: true, isPlayerTarget: false, skillId: 'a' }),
    ).toBe('#ffd24a');
    expect(
      damageNumberColor({ type: 'damage', x: 0, y: 0, amount: 1, crit: false, isPlayerTarget: true, skillId: 'a' }),
    ).toBe('#ff5a5a');
  });

  it('hitFlashColor：受擊時白光', () => {
    expect(hitFlashColor(50)).toBe(0xffffff);
    expect(hitFlashColor(0)).toBe(0xffffff);
  });
});
