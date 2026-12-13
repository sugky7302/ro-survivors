import type { BattleEvent } from './battle-event';

/** 由單局消費端取走所有已完成步的事件。替換陣列以保留原順序及命中群組身分。 */
export function takeBattleEvents(source: { events: BattleEvent[] }): readonly BattleEvent[] {
  const events = source.events;
  source.events = [];
  return events;
}

/** 依原作順序將過場事件接在戰鬥事件後。沒有過場時沿用原陣列。 */
export function presentationEvents(
  battle: readonly BattleEvent[], cinematic?: readonly BattleEvent[],
): readonly BattleEvent[] {
  return cinematic?.length ? [...battle, ...cinematic] : battle;
}
