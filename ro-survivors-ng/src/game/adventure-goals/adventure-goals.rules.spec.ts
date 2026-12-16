import { describe, expect, it } from 'vitest';
import { COSMETIC_KILL_GOAL } from '../cosmetics/cosmetics.constants';
import { listWorldEntries } from '../stages/world-map.catalog';
import { WorldEntryMode } from '../stages/world-map.constants';
import { goalProgress, goalRunChange, listEntryGoals } from './adventure-goals.rules';
import type { GoalAccount } from './adventure-goals.types';

const empty: GoalAccount = { cards: {}, socketedCards: [], ownedCosmetics: [], kills: {} };
const hunts = listWorldEntries(true).filter(entry => entry.mode === WorldEntryMode.Hunt);

describe('冒險目標', () => {
  it('狩獵入口至少有一個入口列得出目標，非狩獵入口沒有', () => {
    expect(hunts.some(entry => listEntryGoals(entry, true).length > 0)).toBe(true);
    const other = listWorldEntries(true).find(entry => entry.mode !== WorldEntryMode.Hunt);
    if (other) expect(listEntryGoals(other, true)).toEqual([]);
  });

  it('卡片目標：庫存或已嵌入裝備都算已取得', () => {
    const entry = hunts.find(row => listEntryGoals(row, true).some(c => c.goal.kind === 'card'))!;
    const candidate = listEntryGoals(entry, true).find(c => c.goal.kind === 'card')!;
    const id = candidate.goal.id;
    expect(goalProgress(candidate, empty)).toMatchObject({ current: 0, target: 1, done: false });
    expect(goalProgress(candidate, { ...empty, cards: { [id]: 1 } })?.done).toBe(true);
    expect(goalProgress(candidate, { ...empty, socketedCards: [id] })?.done).toBe(true);
  });

  it('討伐造型：累計討伐數封頂，已取得視為滿', () => {
    const entry = hunts.find(row => listEntryGoals(row, true).some(c => c.source === 'kills'))!;
    const candidate = listEntryGoals(entry, true).find(c => c.source === 'kills')!;
    const monster = candidate.monsters[0]!;
    const some = goalProgress(candidate, { ...empty, kills: { [monster]: 30 } });
    expect(some).toMatchObject({ current: 30, target: COSMETIC_KILL_GOAL, done: false });
    expect(goalProgress(candidate, { ...empty, kills: { [monster]: 9999 } })?.current).toBe(COSMETIC_KILL_GOAL);
    expect(goalProgress(candidate, { ...empty, ownedCosmetics: [candidate.goal.id] })?.done).toBe(true);
  });

  it('結算前後比較回報起點與目前進度；不屬於此入口的目標回傳 undefined', () => {
    const entry = hunts.find(row => listEntryGoals(row, true).some(c => c.source === 'kills'))!;
    const candidate = listEntryGoals(entry, true).find(c => c.source === 'kills')!;
    const monster = candidate.monsters[0]!;
    const change = goalRunChange(entry, candidate.goal, true,
      { ...empty, kills: { [monster]: 10 } }, { ...empty, kills: { [monster]: 55 } });
    expect(change?.before).toBe(10);
    expect(change?.progress.current).toBe(55);
    expect(goalRunChange(entry, { kind: 'card', id: 999999 }, true, empty, empty)).toBeUndefined();
  });
});
