import { describe, expect, it } from 'vitest';
import { FrameClock } from '@engine';
import type { BattleEvent } from './battle-event';
import { presentationEvents, takeBattleEvents } from './delivery';

describe('單局事件交付', () => {
  it('多個模擬步沿用連擊身分，同幀先交付戰鬥再交付過場，零步不重播', () => {
    const clock = new FrameClock({ fixedStepMs: 16 });
    const source: { events: BattleEvent[] } = { events: [] };
    const series = { endsAtMs: 100 };
    const steps: BattleEvent[][] = [
      [
        { type: 'damage', x: 1, y: 2, amount: 30, crit: false, skillId: 'bash',
          isPlayerTarget: false, numberSeries: series, numberTargetId: 7 },
        { type: 'combo_tier', tier: 1, count: 2 },
      ],
      [
        { type: 'damage_number_echo', series, targetId: 7 },
        { type: 'monster_die', monsterId: 7, defId: 'poring', tier: 'normal', x: 1, y: 2 },
      ],
    ];
    clock.advance(0);
    const count = clock.advance(36)!.fixedSteps;
    for (let i = 0; i < count; i++) source.events.push(...steps[i]);
    const battle = takeBattleEvents(source);
    const events = presentationEvents(battle, [{ type: 'speech', x: 1, y: 2, textKey: 'intro' }]);
    expect(events.map(event => event.type)).toEqual([
      'damage', 'combo_tier', 'damage_number_echo', 'monster_die', 'speech',
    ]);
    expect(events.find(event => event.type === 'damage')?.numberSeries).toBe(series);
    expect(events.find(event => event.type === 'damage_number_echo')?.series).toBe(series);
    expect(battle).toHaveLength(4);
    expect(clock.advance(40)?.fixedSteps).toBe(0);
    expect(takeBattleEvents(source)).toEqual([]);
    source.events.push({ type: 'chest_open' });
    expect(takeBattleEvents(source)).toEqual([{ type: 'chest_open' }]);
    expect(battle).toHaveLength(4);
  });

  it('沒有過場時直接交付原陣列，兩個單局各自消費事件', () => {
    const first = { events: [{ type: 'chest_open' } as const] };
    const second = { events: [{ type: 'level_up', level: 2 } as const] };
    const battle = takeBattleEvents(first);
    expect(presentationEvents(battle, [])).toBe(battle);
    expect(takeBattleEvents(first)).toEqual([]);
    expect(takeBattleEvents(second)).toEqual([{ type: 'level_up', level: 2 }]);
  });
});
