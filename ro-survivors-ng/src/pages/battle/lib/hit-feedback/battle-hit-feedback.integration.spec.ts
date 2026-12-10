import { describe, expect, it } from 'vitest';
import { Group } from 'three';

import { normalizeAccountStash } from '@entities/account-stash';
import { createCharacter, DEFAULT_CHARACTER_LOOK, initialStats } from '@entities/character';
import { DEFAULT_DIFFICULTY } from '@entities/difficulty';

import { createBattleSimulator } from '../../model/simulation/battle-simulator';
import { BattleHitFeedback, isDirectMonsterHit } from './battle-hit-feedback';
import { BattleHitSparks } from './battle-hit-sparks';

function runBattle(impactEnabled: boolean) {
  const simulator = createBattleSimulator();
  const character = createCharacter({
    name: 'ImpactTester', job: 'swordsman', slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats(),
  }, { id: 'impact-test', createdAt: 1, characters: [] });
  const initial = simulator.init({
    character,
    stash: normalizeAccountStash({}),
    stageId: 'prontera',
    difficulty: DEFAULT_DIFFICULTY,
    seed: 174,
    rng: () => 0.4,
    isStory: true,
  });
  const { x, y } = initial.player;
  for (let index = 0; index < 5; index++) {
    simulator.spawnTestMonster({ defId: 'poring', x: x + 30 + index * 15, y, hp: 45 });
  }
  const feedback = new BattleHitFeedback();
  const sparks = new BattleHitSparks(new Group());
  let sparkGroups = 0;
  const steps = [];
  for (let frame = 0; frame < 100; frame++) {
    const state = simulator.step(32, { moveX: frame < 10 ? 1 : 0, moveY: 0 });
    const events = simulator.drainEvents();
    if (impactEnabled) {
      const groups = feedback.consume(state, events, frame * 32, false);
      sparkGroups += groups.length;
      for (const group of groups) sparks.add(group, 0, frame * 32);
      sparks.update(frame * 32, 1);
    }
    steps.push({ state: simulator.getState(), events });
  }
  sparks.dispose();
  return { steps, sparkGroups };
}

describe('打擊回饋的模擬隔離', () => {
  it('啟用前後的生命值、位置、完整狀態與事件順序相同', () => {
    const baseline = runBattle(false);
    const enabled = runBattle(true);
    expect(baseline.steps.some(({ events }) => events.some(isDirectMonsterHit))).toBe(true);
    expect(enabled.sparkGroups).toBeGreaterThan(0);
    expect(enabled.steps).toEqual(baseline.steps);
  });
});
