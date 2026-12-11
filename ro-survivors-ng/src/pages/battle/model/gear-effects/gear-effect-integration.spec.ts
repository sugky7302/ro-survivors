import { describe, expect, it } from 'vitest';

import { DEFAULT_CHARACTER_LOOK, createCharacter, initialStats } from '@entities/character';
import { DEFAULT_DIFFICULTY } from '@entities/difficulty';
import type { GearInstance } from '@entities/account-stash';
import { normalizeAccountStash } from '@entities/account-stash';
import type { BattleInitConfig, BattleState } from '../battle-state';
import { createBattleSimulator } from '../simulation/battle-simulator';

/** 建立帶指定裝備效果的最小戰鬥設定。 */
function config(effectIds: readonly string[], overrides: Partial<BattleInitConfig> = {}): BattleInitConfig {
  const sword: GearInstance = {
    uid: 'starter-sword', itemId: 1104, quality: 8, refine: 0, tier: 1, ilvl: 15,
    affixes: [{ stat: 'str', value: 12 }], cards: [null], gearEffects: effectIds,
  };
  const stash = normalizeAccountStash({ inventory: [sword] });
  const base = createCharacter(
    { name: 'Gear hero', job: 'swordsman', slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats() },
    { id: 'gear-hero', createdAt: 1, characters: [] },
  );
  return {
    character: { ...base, stats: { str: 30, agi: 20, vit: 20, int: 5, dex: 15, luk: 10 }, equipped: { weapon: 'starter-sword' } },
    stash,
    stageId: 'prontera',
    difficulty: DEFAULT_DIFFICULTY,
    activePerks: [],
    mapBounds: { width: 2400, height: 2400, spawnX: 1200, spawnY: 1200, isWalkable: () => true },
    gearEffectIds: effectIds,
    ...overrides,
  } as BattleInitConfig;
}

describe('裝備效果接到戰鬥事件', () => {
  it('已穿戴裝備的效果會出現在局內狀態', () => {
    const sim = createBattleSimulator();
    sim.init(config(['vigil', 'hoard']));
    expect(sim.getState().gearEffectIds).toEqual(['vigil', 'hoard']);
  });

  it('靜默守望：靜止 2 秒後獲得護盾並記在累計次數', () => {
    const sim = createBattleSimulator();
    sim.init(config(['silent_watch']));
    expect(sim.getState().player.shield).toBe(0);
    for (let i = 0; i < 60; i++) sim.step(50, { moveX: 0, moveY: 0 });
    const state = sim.getState();
    expect(state.player.shield).toBeGreaterThan(0);
    expect(state.gearEffectState?.totals['silent_watch']).toBe(1);
  });

  it('囤積：每 5 個結晶讓下一個價值 ×3', () => {
    type PickupHost = { collectPickup: (p: unknown) => void; getState: () => BattleState; init: (c: BattleInitConfig) => void };
    const sim = createBattleSimulator() as unknown as PickupHost;
    sim.init(config(['hoard']));
    const before = sim.getState().player.exp;
    const gem = (id: number) => ({
      id, kind: 'gem' as const, x: 1200, y: 1200, value: 10, magnetizing: false, vacuum: false, dead: false,
    });
    for (let i = 0; i < 4; i++) sim.collectPickup(gem(i));
    const afterFour = sim.getState().player.exp;
    sim['collectPickup'](gem(4));
    const afterFive = sim.getState().player.exp;
    expect(afterFive - afterFour).toBeGreaterThan(afterFour - before);
    expect(sim.getState().gearEffectState?.totals['hoard']).toBe(1);
  });

  it('裝備效果的冷卻與累計會寫進快照並還原', () => {
    const sim = createBattleSimulator();
    sim.init(config(['silent_watch']));
    for (let i = 0; i < 60; i++) sim.step(50, { moveX: 0, moveY: 0 });
    const snapshot = sim.toSnapshot(0);
    expect(snapshot.gearEffectIds).toEqual(['silent_watch']);
    expect(snapshot.gearEffectState).toBeTruthy();
    const resumed = createBattleSimulator();
    resumed.fromSnapshot(snapshot, config(['silent_watch']));
    expect(resumed.getState().gearEffectState?.totals['silent_watch']).toBe(1);
  });
});
