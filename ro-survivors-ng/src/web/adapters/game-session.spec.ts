import { expect, expectTypeOf, it } from 'vitest';
import type { ArenaUpdate, BattleEvent, BattleInput, RunSnapshotV1 } from '@game';

it('Web 將普通輸入交給單局，依畫面型別讀取 HUD 和同一步的事件', () => {
  const input: BattleInput = { moveX: 1, moveY: 0, waypointDistance: 6 };
  const state = {
    phase: 'running' as const, difficulty: { id: 'normal' },
    player: { hp: 17 }, wave: { elapsedMs: 16 }, combo: { count: 2 },
    loot: { zeny: 50 }, damageLog: [], pendingPicker: null, summary: null,
  };
  const update: ArenaUpdate<typeof state, BattleEvent> = {
    frame: state,
    events: [{ type: 'combo_tier', count: 2, tier: 1 }, { type: 'level_up', level: 3 }],
  };
  const resume: Pick<RunSnapshotV1, 'v' | 'stage' | 'time' | 'player'> = {
    v: 1, stage: 'prontera', time: 0, player: { x: 16, y: 16 },
  };
  expectTypeOf(update.frame.player).toEqualTypeOf<{ readonly hp: number }>();
  expect(input.waypointDistance).toBe(6);
  expect(update.frame.combo.count).toBe(2);
  expect(update.events.find(event => event.type === 'level_up')?.level).toBe(3);
  expect(resume.player.x).toBe(16);
});
