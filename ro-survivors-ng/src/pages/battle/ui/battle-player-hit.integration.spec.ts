import { describe, expect, it, vi } from 'vitest';

import { normalizeAccountStash } from '@entities/account-stash';
import { createCharacter, DEFAULT_CHARACTER_LOOK, initialStats } from '@entities/character';
import { DEFAULT_DIFFICULTY } from '@entities/difficulty';

import { createBattleSimulator } from '../model/battle-simulator';
import type { TickState } from '@shared/lib/game-loop';
import { BattleInterpolation } from '../lib/battle-interpolation';
import { BattlePage } from './battle.page';

const frame: TickState = { alpha: 0.5, elapsedMs: 10, deltaMs: 10, renderDeltaMs: 10, fixedSteps: 0, running: true };

function setUp(expandedContent = false) {
  const simulator = createBattleSimulator();
  const base = createCharacter(
    { name: 'HitTester', job: 'swordsman', slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats() },
    { id: 'hit-test', createdAt: 1, characters: [] },
  );
  const initial = simulator.init({
    character: { ...base, stats: { ...base.stats, vit: 40 } },
    stash: normalizeAccountStash({}),
    stageId: 'prontera',
    difficulty: DEFAULT_DIFFICULTY,
    expandedContent,
    isStory: true,
    rng: () => 0.9,
  });
  const renderScene = vi.fn();
  const playSfx = vi.fn(async () => {});
  const page = Object.assign(Object.create(BattlePage.prototype) as {
    render(tick: TickState): void;
    state: ReturnType<typeof simulator.getState>;
  }, {
    state: initial,
    simulator,
    scene: { render: renderScene },
    battleSfx: { playSfx },
    throttleHud: vi.fn(),
    activeReplay: () => null,
    reward: () => null,
    hasActiveDropReveal: () => false,
    interpolation: new BattleInterpolation(),
  });
  return { simulator, page, renderScene, playSfx };
}

describe('玩家受傷回饋', () => {
  it.each([false, true])('擴充模式為 %s 時，怪物命中扣血後播放一次玩家受傷音效', (expandedContent) => {
    const { simulator, page, renderScene, playSfx } = setUp(expandedContent);
    const { x, y, hp } = page.state.player;
    simulator.spawnTestMonster({ defId: 'marine_sphere', x: x + 40, y, hp: 50_000, bornAtSec: -10 });
    page.state = simulator.step(100, { moveX: 0, moveY: 0 });
    expect(page.state.player.hp).toBeLessThan(hp);
    page.render(frame);
    expect(renderScene).toHaveBeenCalledWith(page.state, expect.arrayContaining([
      expect.objectContaining({ type: 'damage', isPlayerTarget: true }),
    ]), undefined, { deltaMs: frame.renderDeltaMs, speed: 1 });
    page.render(frame);
    expect(playSfx).toHaveBeenCalledExactlyOnceWith('battle/player-impact.wav', { volume: 0.45, limit: 1 });
  });

  it('無敵時沒有玩家受傷回饋', () => {
    const { simulator, page, renderScene, playSfx } = setUp();
    Object.assign(simulator, { invulnMs: 1000 });
    const { x, y, hp } = page.state.player;
    simulator.spawnTestMonster({ defId: 'marine_sphere', x: x + 40, y, hp: 50_000, bornAtSec: -10 });
    page.state = simulator.step(100, { moveX: 0, moveY: 0 });
    expect(page.state.player.hp).toBe(hp);
    page.render(frame);
    expect(renderScene.mock.calls[0]?.[1]).not.toContainEqual(expect.objectContaining({
      type: 'damage', isPlayerTarget: true,
    }));
    expect(playSfx).not.toHaveBeenCalled();
  });
});
