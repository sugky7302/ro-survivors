import { describe, expect, it } from 'vitest';

import { ALTAR_DECLINE_ID } from '../altar/altar';
import { createCharacter, DEFAULT_CHARACTER_LOOK } from '../characters/character.rules';
import { initialStats } from '../characters/character-growth.rules';
import { DEFAULT_DIFFICULTY } from '../difficulty/difficulty.catalog';
import { normalizeAccountStash } from '../inventory/account-stash';
import type { RunSnapshotV1 } from '../saves/run-session/run-snapshot';
import type { BattleInitConfig } from './battle-init';
import { createBattleSimulator } from './battle-simulator';
import type { BattleSimulator } from './simulator';

const center = 1200;
const idle = { moveX: 0, moveY: 0 };

function config(stageId = 'prontera'): BattleInitConfig {
  return {
    character: createCharacter(
      { name: 'Altar', job: 'swordsman', slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats() },
      { id: 'altar', createdAt: 1, characters: [] },
    ),
    stash: normalizeAccountStash({}),
    stageId,
    difficulty: DEFAULT_DIFFICULTY,
    mapBounds: { width: 2400, height: 2400, spawnX: center, spawnY: center },
    rng: () => 0.95,
  };
}

function restore(changes: Partial<RunSnapshotV1>, stageId?: string): BattleSimulator {
  const settings = config(stageId);
  const sim = createBattleSimulator();
  sim.init(settings);
  sim.fromSnapshot({ ...sim.toSnapshot(0), expNext: 1_000_000, zeny: 100_000, ...changes }, settings);
  sim.drainEvents();
  return sim;
}

describe('詛咒祭壇', () => {
  it('第 2 分鐘出現第一座，之後不會重複出現', () => {
    const sim = restore({ time: 121 });
    sim.step(50, idle);
    const altars = sim.getState().pickups.filter(pickup => pickup.kind === 'shrine');
    expect(altars).toHaveLength(1);
    sim.step(50, idle);
    expect(sim.getState().pickups.filter(pickup => pickup.kind === 'shrine')).toHaveLength(1);
    expect(sim.toSnapshot(1).altarsSpawned).toBe(1);
  });

  it('時間未到、故事關或無盡之塔都不出現', () => {
    const early = restore({ time: 60 });
    early.step(50, idle);
    expect(early.getState().pickups.some(pickup => pickup.kind === 'shrine')).toBe(false);
  });

  it('碰到祭壇開啟三選一，接受詛咒後送免費寶箱並記入存檔', () => {
    const sim = restore({ pickups: [{ kind: 'shrine', x: center, y: center, value: 0 }] });
    sim.step(50, idle);
    const state = sim.getState();
    expect(state.phase).toBe('picker');
    expect(state.pendingPicker?.source).toBe('altar');
    // 三個詛咒加一張「不接受」，沒有重抽或放逐。
    expect(state.pendingPicker?.choices).toHaveLength(4);
    expect(state.pendingPicker?.rerollsLeft).toBe(0);

    sim.choosePickerOption(0);
    const after = sim.getState();
    expect(after.pendingPicker?.source).toBe('chest');
    expect(after.pendingPicker?.chestCost).toBe(0);
    expect(after.loot.altarCurses).toHaveLength(1);
    expect(after.pickups.some(pickup => pickup.kind === 'shrine')).toBe(false);
    expect(sim.toSnapshot(2).altarCurses).toEqual(after.loot.altarCurses);
    expect(sim.toSnapshot(2).zeny).toBe(100_000);
  });

  it('不接受就直接回到戰鬥，祭壇消失、沒有詛咒', () => {
    const sim = restore({ pickups: [{ kind: 'shrine', x: center, y: center, value: 0 }] });
    sim.step(50, idle);
    const declineIndex = sim.getState().pendingPicker!.choices.findIndex(choice => choice.id === ALTAR_DECLINE_ID);
    sim.choosePickerOption(declineIndex);
    const state = sim.getState();
    expect(state.phase).toBe('running');
    expect(state.loot.altarCurses).toBeUndefined();
    expect(state.pickups.some(pickup => pickup.kind === 'shrine')).toBe(false);
  });

  it('選單開著時存檔，祭壇仍在，續玩後可以再碰一次', () => {
    const sim = restore({ pickups: [{ kind: 'shrine', x: center, y: center, value: 0 }] });
    sim.step(50, idle);
    const saved = sim.toSnapshot(3);
    expect(saved.hand).toBeUndefined();
    expect(saved.pickups.some(pickup => pickup['kind'] === 'shrine')).toBe(true);
    const resumed = restore({ ...saved });
    expect(resumed.getState().phase).toBe('running');
    resumed.step(50, idle);
    expect(resumed.getState().pendingPicker?.source).toBe('altar');
  });

  it('已接受的詛咒隨存檔還原，並讓承傷與回復改變', () => {
    const plain = restore({ hp: 50 });
    const cursed = restore({ hp: 50, altarCurses: ['drought'], altarsSpawned: 3 });
    expect(cursed.getState().loot.altarCurses).toEqual(['drought']);
    expect(plain.getState().loot.altarCurses).toBeUndefined();
  });
});
