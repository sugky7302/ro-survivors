import { describe, expect, it } from 'vitest';

import { normalizeAccountStash } from '@entities/account-stash';
import { createCharacter, DEFAULT_CHARACTER_LOOK, initialStats } from '@entities/character';
import { DEFAULT_DIFFICULTY } from '@entities/difficulty';
import { createBattleSimulator } from './battle-simulator';
import type { BattleEvent, BattleSimulator } from './battle-state';

const CENTER = 1200;
const IDLE = { moveX: 0, moveY: 0 };

function setup(seed: number, defId: string, distance = 180, hp = 100_000) {
  const sim = createBattleSimulator();
  sim.init({
    character: createCharacter(
      { name: 'Boss test', job: 'swordsman', slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats() },
      { id: 'boss-test', createdAt: 1, characters: [] },
    ),
    stash: normalizeAccountStash({}),
    stageId: 'prontera',
    difficulty: DEFAULT_DIFFICULTY,
    mapBounds: { width: 2400, height: 2400, spawnX: CENTER, spawnY: CENTER },
    seed,
    rng: () => 0.99,
    isStory: true,
  });
  const id = sim.spawnTestMonster({ defId, x: CENTER + distance, y: CENTER, hp });
  if (id === null) throw new Error(defId);
  sim.drainEvents();
  return { sim, boss: () => sim.getState().monsters.find((monster) => monster.id === id) };
}

function step(sim: BattleSimulator, ms: number): BattleEvent[] {
  const events: BattleEvent[] = [];
  for (let elapsed = 0; elapsed < ms; elapsed += 50) {
    sim.step(Math.min(50, ms - elapsed), IDLE);
    events.push(...sim.drainEvents());
  }
  return events;
}

function hits(events: readonly BattleEvent[], defId: string) {
  return events.filter((event) => event.type === 'damage'
    && event.isPlayerTarget && event.skillId === `mob_${defId}`);
}

function cast(nameKey: string) {
  return expect.objectContaining({ type: 'boss_cast', nameKey });
}

describe('頭目招式模擬', () => {
  it('停用 Eclipse 的接觸攻擊，保留普通怪物的接觸攻擊', () => {
    const eclipse = setup(1, 'eclipse', 1);
    const poring = setup(1, 'poring', 1);

    step(eclipse.sim, 650);
    step(poring.sim, 650);
    expect(eclipse.boss()?.attackCooldownMs).toBe(0);
    expect(poring.boss()?.attackCooldownMs).toBeGreaterThan(0);
  });

  it('Eclipse Salto lunar 鎖定落點，騰空後結算傷害、音效與震動', () => {
    const { sim, boss } = setup(2, 'eclipse');
    expect(step(sim, 2500)).toContainEqual(cast('Salto lunar'));
    expect(boss()?.bossTelegraphs).toMatchObject([{
      kind: 'circle', x: CENTER, y: CENTER, radius: 95, totalMs: 1300,
    }]);
    expect(hits(step(sim, 1100), 'eclipse')).toHaveLength(0);
    expect(boss()?.bossElevation).toBeGreaterThan(90);
    const impact = step(sim, 200);
    expect(boss()).toMatchObject({ x: CENTER, y: CENTER, bossElevation: 0, bossTelegraphs: [] });
    expect(hits(impact, 'eclipse')).toHaveLength(1);
    expect(impact).toContainEqual({ type: 'shake', durationMs: 200, magnitude: 4.375 });
    expect(impact).toContainEqual({ type: 'sfx', sound: 'hammerfall', volume: 0.4, limit: 3 });
  });

  it('Eclipse Embestida 保留直線瞄準，命中後沿直線移動並只震動一次', () => {
    const { sim, boss } = setup(0, 'eclipse', 400);
    sim.moveStoryPlayer(CENTER, CENTER + 15);
    expect(step(sim, 2500)).toContainEqual(cast('Embestida'));
    const [warning] = boss()?.bossTelegraphs ?? [];
    expect(warning).toMatchObject({ kind: 'line', width: 80, radius: 420, totalMs: 1100 });
    if (!warning || warning.kind !== 'line') throw new Error('缺少直線預警');
    const impact = step(sim, 1100);
    expect(hits(impact, 'eclipse')).toHaveLength(1);
    expect(impact.filter((event) => event.type === 'shake')).toHaveLength(0);
    const travel = step(sim, 300);
    expect(boss()?.x).toBeCloseTo(warning.x + Math.cos(warning.angle) * 420);
    expect(boss()?.y).toBeCloseTo(warning.y + Math.sin(warning.angle) * 420);
    expect(travel.filter((event) => event.type === 'shake')).toEqual([{ type: 'shake', durationMs: 200, magnitude: 3 }]);
    expect(travel.filter((event) => event.type === 'sfx')).toEqual([{ type: 'sfx', sound: 'hammerfall', volume: 0.4, limit: 3 }]);
  });

  it('Eclipse Luna llena 分五次取目前玩家位置，允許多個圓形預警並存', () => {
    const { sim, boss } = setup(3, 'eclipse');
    expect(step(sim, 2500)).toContainEqual(cast('Luna llena'));
    expect(boss()?.bossTelegraphs).toMatchObject([{ kind: 'circle', x: CENTER, radius: 62, totalMs: 1050 }]);
    sim.moveStoryPlayer(CENTER + 330, CENTER);
    step(sim, 700);
    const warnings = boss()?.bossTelegraphs ?? [];
    expect(warnings).toHaveLength(3);
    expect(warnings.slice(1).every(({ x, y }) => Math.hypot(x - CENTER - 330, y - CENTER) <= 140)).toBe(true);
    const impacts = step(sim, 1750);
    expect(impacts.filter((event) => event.type === 'sfx' && event.sound === 'magnus')).toHaveLength(5);
    expect(impacts.filter((event) => event.type === 'shake')).toHaveLength(0);
    expect(boss()?.bossTelegraphs).toEqual([]);
  });

  it('Toad Chorro de burbujas 重複兩次扇形，玩家能離開第一輪並被第二輪擊中', () => {
    const { sim, boss } = setup(9, 'toad', 400);
    expect(step(sim, 2500)).toContainEqual(cast('Chorro de burbujas'));
    expect(boss()?.bossTelegraphs).toMatchObject([{ kind: 'cone', halfAngle: 0.32, radius: 420, totalMs: 900 }]);
    sim.moveStoryPlayer(CENTER, CENTER + 280);
    const first = step(sim, 900);
    expect(hits(first, 'toad')).toHaveLength(0);
    expect(first).toContainEqual({ type: 'sfx', sound: 'water_spray', volume: 0.4, limit: 3 });
    step(sim, 450);
    expect(boss()?.bossTelegraphs).toMatchObject([{ kind: 'cone', halfAngle: 0.32, radius: 420, totalMs: 900 }]);
    const second = step(sim, 900);
    expect(hits(second, 'toad')).toHaveLength(1);
    expect(second).toContainEqual({ type: 'sfx', sound: 'water_spray', volume: 0.4, limit: 3 });
    expect(second.filter((event) => event.type === 'shake')).toHaveLength(0);
  });

  it('Toad Salto del sapo 間隔 1150 ms 重新鎖定落點，兩次都使用水聲', () => {
    const { sim, boss } = setup(8, 'toad', 250);
    expect(step(sim, 2500)).toContainEqual(cast('Salto del sapo'));
    expect(boss()?.bossTelegraphs).toMatchObject([{ kind: 'circle', x: CENTER, radius: 90, totalMs: 950 }]);
    const first = step(sim, 950);
    expect(hits(first, 'toad')).toHaveLength(1);
    sim.moveStoryPlayer(CENTER + 180, CENTER);
    step(sim, 200);
    expect(boss()?.bossTelegraphs).toMatchObject([{ kind: 'circle', x: CENTER + 180, radius: 90, totalMs: 950 }]);
    const second = step(sim, 950);
    expect(hits(second, 'toad')).toHaveLength(1);
    expect([...first, ...second].filter((event) => event.type === 'sfx' && event.sound === 'water_spray')).toHaveLength(2);
    expect([...first, ...second].filter((event) => event.type === 'shake')).toHaveLength(0);
  });

  it('Toad Croar 在原地預警，命中後播放音效且無震動', () => {
    const { sim, boss } = setup(7, 'toad');
    expect(step(sim, 2500)).toContainEqual(cast('Croar'));
    expect(boss()?.bossTelegraphs).toMatchObject([{ kind: 'circle', x: boss()?.x, y: boss()?.y, radius: 185, totalMs: 1400 }]);
    expect(hits(step(sim, 1350), 'toad')).toHaveLength(0);
    const impact = step(sim, 50);
    expect(hits(impact, 'toad')).toHaveLength(1);
    expect(impact).toContainEqual({ type: 'sfx', sound: 'mc_loud', volume: 0.4, limit: 2 });
    expect(impact.filter((event) => event.type === 'shake')).toHaveLength(0);
  });

  it('Toad ¡Ranas! 經排程召喚四隻 Roda Frog 並鎖定自身 800 ms', () => {
    const { sim, boss } = setup(0, 'toad', 600);
    expect(step(sim, 2450)).not.toContainEqual(cast('¡Ranas!'));
    const events = step(sim, 50);
    expect(events).toContainEqual(cast('¡Ranas!'));
    expect(events.filter((event) => event.type === 'monster_spawn' && event.defId === 'roda_frog')).toHaveLength(4);
    expect(boss()?.bossTelegraphs).toEqual([]);
    const x = boss()?.x;
    step(sim, 750);
    expect(boss()?.x).toBe(x);
    step(sim, 50);
    expect(boss()?.x).toBeLessThan(x!);
  });

  it('頭目死亡會取消尚未落地的整批月亮', () => {
    const { sim, boss } = setup(3, 'eclipse', 440, 1);
    expect(step(sim, 2500)).toContainEqual(cast('Luna llena'));
    expect(boss()?.bossTelegraphs).toHaveLength(1);
    sim.moveStoryPlayer(boss()!.x + 1, boss()!.y);
    const events = step(sim, 2500);
    expect(boss()).toBeUndefined();
    expect(events).toContainEqual(expect.objectContaining({ type: 'monster_die', defId: 'eclipse' }));
    expect(events).not.toContainEqual(expect.objectContaining({ type: 'sfx', sound: 'magnus' }));
    expect(hits(events, 'eclipse')).toHaveLength(0);
  });
});
