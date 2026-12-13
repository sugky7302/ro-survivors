import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_DIFFICULTY } from '../difficulty/difficulty.catalog';
import { createWaveSpawnerState, resolveStageScript, tickWaveSpawner, type RuntimeMonster } from './wave-spawner';

function prepareHorde(
  stage: string,
  { walkable = true, acceptMonster = true, holdThroneSpawns = false } = {},
) {
  const script = resolveStageScript(stage);
  const state = createWaveSpawnerState(script, DEFAULT_DIFFICULTY);
  state.nextBossIndex = script.bosses.length;
  const monsters: RuntimeMonster[] = [];
  let id = 0;
  const onHordeAnnounce = vi.fn();
  const emitSfx = vi.fn();
  const addMonster = vi.fn((monster: RuntimeMonster) => {
    if (acceptMonster) monsters.push(monster);
  });
  const tick = (elapsedSec: number) => tickWaveSpawner(state, {
    elapsedSec, dtSec: 1 / 60, difficulty: DEFAULT_DIFFICULTY, isStory: false,
    holdThroneSpawns, playerX: 2560, playerY: 2560,
    bounds: { width: 5120, height: 5120, spawnX: 2560, spawnY: 2560, isWalkable: () => walkable },
    monsters, rng: () => 0.5, nextMonsterId: () => ++id, addMonster,
    onBossAnnounce: () => {}, onBossEnrage: () => {}, onHordeAnnounce, onMeteorHurtPlayer: () => {},
    emitFx: () => {}, emitSfx,
  });
  return { tick, monsters, onHordeAnnounce, emitSfx, addMonster, state };
}

describe('怪物群提示', () => {
  it.each(['prontera', 'goblin_throne'])('%s 成功生成時只公告並播放一次', (stage) => {
    const { tick, monsters, onHordeAnnounce, emitSfx, state } = prepareHorde(stage);
    tick(120);
    expect(monsters).toHaveLength(51);
    expect(onHordeAnnounce.mock.calls).toEqual([[2800]]);
    expect(emitSfx.mock.calls).toEqual([['mc_loud', 0.5]]);
    expect(state.hordeRemainingMs).toBe(2800);
    for (const { x, y } of monsters) {
      const dx = Math.abs(x - 2560);
      const dy = Math.abs(y - 2560);
      if (stage === 'goblin_throne') expect(Math.max(dx, dy)).toBe(728);
      else expect(Math.hypot(dx, dy)).toBeCloseTo(590);
    }
    tick(120 + 1 / 60);
    expect(onHordeAnnounce).toHaveBeenCalledTimes(1);
    expect(emitSfx).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['prontera', { walkable: false }],
    ['prontera', { acceptMonster: false }],
    ['goblin_throne', { walkable: false }],
    ['goblin_throne', { holdThroneSpawns: true }],
  ] as const)('%s 沒有成功生成時保持安靜（%j）', (stage, options) => {
    const { tick, monsters, onHordeAnnounce, emitSfx, addMonster, state } = prepareHorde(stage, options);
    tick(120);
    if ('acceptMonster' in options) expect(addMonster).toHaveBeenCalled();
    expect(monsters).toHaveLength(0);
    expect(state.hordeRemainingMs).toBe(0);
    expect(onHordeAnnounce).not.toHaveBeenCalled();
    expect(emitSfx).not.toHaveBeenCalled();
  });
});
