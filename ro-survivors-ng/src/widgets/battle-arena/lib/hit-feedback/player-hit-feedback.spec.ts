import { describe, expect, it } from 'vitest';

import type { BattleEvent } from '../../model/battle-state';
import { hasPlayerImpact, playerImpactPose } from './player-hit-feedback';

const IMPACT: Extract<BattleEvent, { type: 'damage' }> = {
  type: 'damage',
  x: 0,
  y: 0,
  amount: 10,
  crit: false,
  isPlayerTarget: true,
  skillId: 'mob_test',
};

describe('玩家受擊動作', () => {
  it('直接扣血才觸發，持續傷害與怪物受傷不觸發', () => {
    expect(hasPlayerImpact([IMPACT])).toBe(true);
    expect(hasPlayerImpact([
      { ...IMPACT, isPlayerTarget: false },
      { ...IMPACT, amount: 0 },
      { ...IMPACT, skillId: 'status_bleed' },
      { ...IMPACT, status: 'poison' },
    ])).toBe(false);
  });

  it('受擊後固定著色 150 毫秒，縮身與傾斜在同一段時間回復', () => {
    const impact = playerImpactPose(0, false);
    const recovery = playerImpactPose(75, false);
    expect(impact.scaleY).toBeLessThan(recovery.scaleY);
    expect(Math.abs(impact.roll)).toBeGreaterThan(Math.abs(recovery.roll));
    expect(impact.tint).toBe(0xff8080);
    expect(recovery.tint).toBe(0xff8080);
    expect(playerImpactPose(149.999, false).tint).toBe(0xff8080);
    expect(playerImpactPose(150, false)).toEqual({
      scaleX: 1, scaleY: 1, roll: 0, tint: 0xffffff,
    });
  });

  it('減少動態效果時保留色調提示', () => {
    expect(playerImpactPose(0, true)).toEqual({
      scaleX: 1, scaleY: 1, roll: 0, tint: 0xff8080,
    });
  });
});
