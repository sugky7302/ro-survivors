import { expect, it, vi } from 'vitest';
import { takeBattleEvents, type BattleEvent } from '@game';
import { SessionEvents } from './events';

it('多步先送戰鬥再送過場，無步影格不重播，重播不寫入戰鬥紀錄', () => {
  const events = new SessionEvents();
  const queue: { events: BattleEvent[] } = { events: [] };
  const story: { events: BattleEvent[] } = { events: [] };
  const order: string[] = [];
  const frame = {
    simulator: { drainEvents: vi.fn(() => takeBattleEvents(queue)) },
    story: { drainCinematicEvents: vi.fn(() => takeBattleEvents(story)) },
    replay: false,
    onBattle: vi.fn(() => order.push('battle')),
    onEffects: vi.fn((events: readonly BattleEvent[]) => order.push('audio')),
    onPresentation: vi.fn((events: readonly BattleEvent[]) => order.push('hud')),
  };
  const first = { type: 'level_up', level: 2 } as const;
  queue.events.push(first);
  queue.events.push({ type: 'level_up', level: 3 });
  story.events.push({ type: 'speech', textKey: 'intro', x: 3, y: 2 });
  const batch = events.deliver(frame);
  expect(order).toEqual(['battle', 'audio', 'hud']);
  expect(batch.map(event => event.type)).toEqual(['level_up', 'level_up', 'speech']);
  expect(batch[0]).toBe(first);
  expect(frame.onEffects.mock.calls[0][0]).toBe(batch);
  expect(frame.onPresentation.mock.calls[0][0]).toBe(batch);
  expect(events.deliver(frame)).toEqual([]);
  expect(frame.onEffects).toHaveBeenCalledOnce();
  expect(frame.onPresentation).toHaveBeenCalledOnce();
  queue.events.push(first);
  expect(events.deliver({ ...frame, replay: true })).toEqual([first]);
  expect(frame.onBattle).toHaveBeenCalledTimes(2);
  expect(frame.simulator.drainEvents).toHaveBeenCalledTimes(3);
  expect(frame.story.drainCinematicEvents).toHaveBeenCalledTimes(3);
});

it('繪製延後時按步穿插過場，保留同一次命中的物件身分，換局時捨棄未播事件', () => {
  const events = new SessionEvents();
  const first = { type: 'level_up', level: 2 } as const;
  const speech = { type: 'speech', textKey: 'intro', x: 3, y: 2 } as const;
  const hit = { type: 'damage', skillId: 'firebolt', x: 1, y: 1, amount: 4, crit: true, isPlayerTarget: false } as const;
  const simulator = { drainEvents: vi.fn().mockReturnValueOnce([first]).mockReturnValueOnce([hit]).mockReturnValue([]) };
  const story = { drainCinematicEvents: vi.fn().mockReturnValueOnce([speech]).mockReturnValue([]) };
  const frame = {
    simulator, story, replay: false, debug: vi.fn(), onBattle: vi.fn(), onEffects: vi.fn(), onPresentation: vi.fn(),
  };
  events.captureStoryStep(simulator, story);
  events.captureStoryStep(simulator, story);
  const batch = events.deliver(frame);
  expect(batch).toEqual([first, speech, hit]);
  expect(batch[2]).toBe(hit);
  expect(frame.debug).toHaveBeenCalledExactlyOnceWith([first, hit]);
  expect(frame.onBattle).toHaveBeenCalledExactlyOnceWith([first, hit]);
  expect(frame.onEffects.mock.calls[0]![0]).toBe(batch);
  expect(frame.onPresentation.mock.calls[0]![0]).toBe(batch);
  expect(events.deliver(frame)).toEqual([]);
  simulator.drainEvents.mockReturnValueOnce([hit]);
  story.drainCinematicEvents.mockReturnValueOnce([speech]);
  events.captureStoryStep(simulator, story);
  events.clear();
  expect(events.deliver(frame)).toEqual([]);
  expect(batch).toEqual([first, speech, hit]);
});
