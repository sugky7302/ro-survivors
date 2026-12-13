import { describe, expect, it } from 'vitest';
import { findClusterSpot } from './cluster-targeting';
import type { SkillTargetRef } from '../skills/skill-execution-host';

function enemy(id: number, x: number, y: number): SkillTargetRef {
  return { id, defId: `mob-${id}`, x, y, radius: 12, hp: 100, maxHp: 100, isBoss: false, isElite: false, dead: false };
}

describe('findClusterSpot', () => {
  it('選取敵數最多的群並回傳加權質心（原作 clusterSpot）', () => {
    const enemies = [
      enemy(1, 100, 0), enemy(2, 100, 20), enemy(3, 100, -20), // 三隻一群
      enemy(4, 300, 0), // 單隻一群
    ];
    const spot = findClusterSpot({ enemies, playerX: 0, playerY: 0, radius: 50 });
    expect(spot).not.toBeNull();
    expect(spot!.x).toBeCloseTo(100);
    expect(spot!.y).toBeCloseTo(0);
    expect(spot!.target.id).toBe(1);
  });

  it('bossFirst 時以首領/精英加權（wM=12、vM=4）', () => {
    const boss = { ...enemy(9, 0, 0), isBoss: true };
    const minion = enemy(10, 0, 30);
    const farMob = enemy(11, 200, 0);
    const spot = findClusterSpot({ enemies: [boss, minion, farMob], playerX: 0, playerY: 0, radius: 60, bossFirst: true });
    expect(spot).not.toBeNull();
    expect(spot!.target.id).toBe(9);
  });

  it('沒有敵人時回傳 null', () => {
    expect(findClusterSpot({ enemies: [], playerX: 0, playerY: 0, radius: 50 })).toBeNull();
  });
});
