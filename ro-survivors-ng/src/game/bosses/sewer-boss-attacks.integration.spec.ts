import { describe, expect, it } from 'vitest';

import { normalizeAccountStash } from '../inventory/account-stash';
import { createCharacter, DEFAULT_CHARACTER_LOOK } from '../characters/character.rules';
import { initialStats } from '../characters/character-growth.rules';
import { DEFAULT_DIFFICULTY } from '../difficulty/difficulty.catalog';
import { createBattleSimulator } from '../runtime/battle-simulator';
import type { BattleEvent } from '../events/battle-event';
import type { BattleSimulator } from '../runtime/simulator';

const CENTER = 1200;
const IDLE = { moveX: 0, moveY: 0 };

function setup(seed: number, defId: string, distance = 180, hp = 100_000) {
  const sim = createBattleSimulator();
  const character = createCharacter(
    { name: 'Boss test', job: 'swordsman', slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats() },
    { id: 'sewer-boss-test', createdAt: 1, characters: [] },
  );
  sim.init({
    character: { ...character, stats: { ...character.stats, vit: 75, str: 50 } },
    stash: normalizeAccountStash({}),
    stageId: 'prontera',
    difficulty: DEFAULT_DIFFICULTY,
    mapBounds: { width: 3000, height: 3000, spawnX: CENTER, spawnY: CENTER },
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

function sounds(events: readonly BattleEvent[], sound: string) {
  return events.filter((event): event is Extract<BattleEvent, { type: 'sfx' }> =>
    event.type === 'sfx' && event.sound === sound);
}

function shakes(events: readonly BattleEvent[]) {
  return events.filter((event) => event.type === 'shake');
}

describe('頭目持續區域', () => {
  it('Plague Tarou Peste de cloaca 的毒霧每 500 ms 傷害仍在範圍內的玩家', () => {
    const { sim, boss } = setup(0, 'tarou_plague', 630);
    expect(step(sim, 2500)).toContainEqual(cast('Peste de cloaca'));
    expect(boss()?.bossTelegraphs).toMatchObject([{ kind: 'circle', radius: 75, totalMs: 1000 }]);
    const first = step(sim, 1000);
    expect(hits(first, 'tarou_plague')).toHaveLength(1);
    expect(boss()?.bossZones).toMatchObject([{ x: CENTER, y: CENTER, radius: 75, remainingMs: 6000 }]);
    const beforeTick = step(sim, 450);
    const firstTick = step(sim, 50);
    expect(hits(firstTick, 'tarou_plague')).toHaveLength(1);
    const remaining = step(sim, 1050);
    expect(sounds([...first, ...beforeTick, ...firstTick, ...remaining], 'water_spray')).toHaveLength(1);
    expect(boss()?.bossZones).toHaveLength(4);
  });

  it('玩家離開毒霧後不再受傷，每區在 6000 ms 後消失', () => {
    const { sim, boss } = setup(0, 'tarou_plague', 630);
    step(sim, 3500);
    const firstZone = boss()?.bossZones?.[0];
    expect(firstZone).toBeDefined();
    sim.moveStoryPlayer(CENTER - 600, CENTER + 300);
    expect(hits(step(sim, 5950), 'tarou_plague')).toHaveLength(0);
    expect(boss()?.bossZones?.find((zone) => zone.id === firstZone?.id)?.remainingMs).toBe(50);
    expect(hits(step(sim, 50), 'tarou_plague')).toHaveLength(0);
    expect(boss()?.bossZones?.some((zone) => zone.id === firstZone?.id)).toBe(false);
    expect(boss()?.bossZones).toHaveLength(3);
  });

  it('毒霧來源死亡會移除已生成的毒霧及未結算的落點', () => {
    const { sim, boss } = setup(0, 'tarou_plague', 630, 1);
    step(sim, 3500);
    expect(boss()?.bossZones).toHaveLength(1);
    expect(boss()?.bossTelegraphs).toHaveLength(2);
    sim.moveStoryPlayer(boss()!.x + 5, boss()!.y);
    const death = step(sim, 100);
    expect(death).toContainEqual(expect.objectContaining({ type: 'monster_die', defId: 'tarou_plague' }));
    expect(boss()).toBeUndefined();
    sim.moveStoryPlayer(CENTER, CENTER);
    expect(hits(step(sim, 1000), 'tarou_plague')).toHaveLength(0);
  });
});

describe('三種 Tarou 的招式', () => {
  it.each(['tarou_bite', 'tarou_plague', 'tarou_burrow'])('%s 用 Mordisco 命中前方扇形', (id) => {
    const { sim, boss } = setup(2, id);
    expect(step(sim, 2500)).toContainEqual(cast('Mordisco'));
    expect(boss()?.bossTelegraphs).toMatchObject([{ kind: 'cone', radius: 200, halfAngle: 0.5, totalMs: 700 }]);
    expect(hits(step(sim, 650), id)).toHaveLength(0);
    const impact = step(sim, 50);
    expect(hits(impact, id)).toHaveLength(1);
    expect(impact.some((event) => event.type === 'sfx' || event.type === 'shake')).toBe(false);
  });

  it('Carrera rabiosa 每 900 ms 重新瞄準，三次衝鋒各只播放一次音效', () => {
    const { sim, boss } = setup(0, 'tarou_bite', 450);
    expect(step(sim, 2500)).toContainEqual(cast('Carrera rabiosa'));
    expect(boss()?.bossTelegraphs).toMatchObject([{ kind: 'line', radius: 420, width: 80, totalMs: 800 }]);
    expect(hits(step(sim, 800), 'tarou_bite')).toHaveLength(1);
    const second = step(sim, 100);
    expect(boss()?.bossTelegraphs).toMatchObject([{ kind: 'line', remainingMs: 800 }]);
    const impacts = [...second, ...step(sim, 1800)];
    expect(sounds(impacts, 'hammerfall')).toHaveLength(3);
    expect(shakes(impacts)).toEqual(Array(3).fill({ type: 'shake', durationMs: 200, magnitude: 3 }));
  });

  it('Madriguera 鑽地後無法命中，並分別在兩個鎖定位置出土', () => {
    const { sim, boss } = setup(0, 'tarou_burrow', 400);
    const start = step(sim, 2500);
    expect(start).toContainEqual(cast('Madriguera'));
    expect(start).toContainEqual({ type: 'sfx', sound: 'hammerfall', volume: 0.35, limit: 2 });
    expect(boss()?.bossBurrowed).toBe(true);
    const x = boss()!.x + 5;
    const y = boss()!.y;
    const hp = boss()!.hp;
    sim.moveStoryPlayer(x, y);
    step(sim, 450);
    expect(boss()).toMatchObject({ hp, bossOpacity: 0 });
    expect(boss()?.bossTelegraphs).toMatchObject([{ kind: 'circle', x, y, radius: 85, totalMs: 950 }]);
    const first = step(sim, 950);
    expect(hits(first, 'tarou_burrow')).toHaveLength(1);
    expect(boss()).toMatchObject({ x, y, bossBurrowed: true });
    sim.moveStoryPlayer(x + 160, y);
    step(sim, 250);
    expect(boss()?.bossTelegraphs).toMatchObject([{ kind: 'circle', x: x + 160, y, radius: 85 }]);
    const second = step(sim, 950);
    expect(hits(second, 'tarou_burrow')).toHaveLength(1);
    expect(boss()).toMatchObject({ x: x + 160, y, bossBurrowed: false, bossOpacity: 1 });
    expect(shakes([...first, ...second])).toEqual(Array(2).fill({ type: 'shake', durationMs: 200, magnitude: 3.7 }));
  });

  it('¡Ratas! 召喚三隻 Tarou', () => {
    const { sim } = setup(3, 'tarou_burrow');
    const events = step(sim, 2500);
    expect(events).toContainEqual(cast('¡Ratas!'));
    expect(events.filter((event) => event.type === 'monster_spawn' && event.defId === 'tarou')).toHaveLength(3);
  });
});

describe('Golden Thief Bug 的招式', () => {
  const id = 'golden_thief_bug';

  it('Excavación dorada 鑽地下沉後三次出土，每次只有金幣落點震動', () => {
    const { sim, boss } = setup(19, id, 400);
    const start = step(sim, 2500);
    expect(start).toContainEqual(cast('Excavación dorada'));
    expect(start).toContainEqual({ type: 'sfx', sound: 'hammerfall', volume: 0.35, limit: 2 });
    step(sim, 450);
    expect(boss()?.bossTelegraphs).toMatchObject([{ kind: 'circle', radius: 95, totalMs: 1100 }]);
    const impacts = step(sim, 3800);
    expect(hits(impacts, id)).toHaveLength(3);
    expect(sim.toSnapshot().incomingDamage?.rows).toContainEqual({
      source: { kind: 'boss', monsterId: id, skillKey: 'Excavación dorada' },
      damage: hits(impacts, id).reduce((sum, hit) => sum + (hit.type === 'damage' ? hit.amount : 0), 0),
    });
    expect(sounds(impacts, 'ef_coin')).toHaveLength(3);
    expect(sounds(impacts, 'hammerfall')).toHaveLength(0);
    expect(shakes(impacts)).toEqual(Array(3).fill({ type: 'shake', durationMs: 200, magnitude: 3.9 }));
    expect(boss()?.bossBurrowed).toBe(false);
  });

  it('Caparazón de oro 蓄力減傷 75%，解除後回復正常並釋放雙震動', () => {
    const guarded = setup(54, id, 480);
    const unguarded = setup(7, id, 480);
    const start = step(guarded.sim, 2500);
    expect(start).toContainEqual(cast('Caparazón de oro'));
    expect(start).toContainEqual({ type: 'sfx', sound: 'ef_coin2', volume: 0.5, limit: 2 });
    expect(guarded.boss()).toMatchObject({
      bossGuardMs: 4500,
      bossTelegraphs: [{ kind: 'circle', radius: 230, totalMs: 4500 }],
    });
    step(unguarded.sim, 2500);
    for (const fight of [guarded, unguarded]) {
      fight.sim.moveStoryPlayer(fight.boss()!.x + 5, fight.boss()!.y);
    }
    const before = guarded.boss()!.hp;
    const normalBefore = unguarded.boss()!.hp;
    step(guarded.sim, 100);
    step(unguarded.sim, 100);
    const guardedDamage = before - guarded.boss()!.hp;
    const normalDamage = normalBefore - unguarded.boss()!.hp;
    expect(guardedDamage).toBeGreaterThan(0);
    expect(Math.abs(guardedDamage - normalDamage / 4)).toBeLessThanOrEqual(1);
    expect(guarded.boss()?.bossGuardHitMs).toBeGreaterThan(0);
    expect(shakes(step(guarded.sim, 4350))).toEqual([]);
    expect(guarded.boss()?.bossGuardMs).toBe(50);
    const impact = step(guarded.sim, 50);
    expect(hits(impact, id)).toHaveLength(1);
    expect(impact).toContainEqual({ type: 'sfx', sound: 'ef_coin', volume: 0.4, limit: 4 });
    expect(shakes(impact)).toEqual([
      { type: 'shake', durationMs: 200, magnitude: 6 },
      { type: 'shake', durationMs: 350, magnitude: 7 },
    ]);
    expect(guarded.boss()?.bossGuardMs).toBe(0);
  });

  it('Codicia 用 13、12、13 格交替預警，每波只有一次金幣音效與震動', () => {
    const { sim, boss } = setup(7, id, 400);
    expect(step(sim, 2500)).toContainEqual(cast('Codicia'));
    expect(boss()?.bossTelegraphs).toHaveLength(13);
    expect(boss()?.bossTelegraphs?.[0]).toMatchObject({ kind: 'line', radius: 95, width: 95, totalMs: 1000 });
    const first = step(sim, 1000);
    expect(hits(first, id)).toHaveLength(1);
    step(sim, 50);
    expect(boss()?.bossTelegraphs).toHaveLength(12);
    const second = step(sim, 1000);
    expect(hits(second, id)).toHaveLength(0);
    step(sim, 50);
    expect(boss()?.bossTelegraphs).toHaveLength(13);
    const third = step(sim, 1000);
    expect(hits(third, id)).not.toHaveLength(0);
    for (const wave of [first, second, third]) {
      expect(shakes(wave).filter((shake) => shake.durationMs === 150)).toEqual([{ type: 'shake', durationMs: 150, magnitude: 3 }]);
      expect(sounds(wave, 'ef_coin').filter((event) => event.volume === 0.5)).toHaveLength(1);
    }
  });

  it('Embestida dorada 連衝三次，各自以金幣觸發幅度 3 的震動', () => {
    const { sim, boss } = setup(39, id, 400);
    expect(step(sim, 2500)).toContainEqual(cast('Embestida dorada'));
    expect(boss()?.bossTelegraphs).toMatchObject([{ kind: 'line', radius: 480, width: 100, totalMs: 900 }]);
    const first = step(sim, 900);
    expect(hits(first, id)).toHaveLength(1);
    expect(first).toContainEqual(expect.objectContaining({ type: 'boss_area_fx', style: 'gold_dash' }));
    const trails = step(sim, 2550);
    expect(sounds(trails, 'ef_coin')).toHaveLength(3);
    expect(shakes(trails)).toEqual(Array(3).fill({ type: 'shake', durationMs: 200, magnitude: 3 }));
  });

  it('Mandíbulas de oro 在前方扇形命中，並依扇形大小計算震幅', () => {
    const { sim, boss } = setup(16, id);
    expect(step(sim, 2500)).toContainEqual(cast('Mandíbulas de oro'));
    expect(boss()?.bossTelegraphs).toMatchObject([{ kind: 'cone', radius: 235, halfAngle: 0.65, totalMs: 900 }]);
    const impact = step(sim, 900);
    expect(hits(impact, id)).toHaveLength(1);
    expect(impact).toContainEqual({ type: 'sfx', sound: 'ef_coin', volume: 0.4, limit: 4 });
    expect(shakes(impact)).toEqual([{ type: 'shake', durationMs: 200, magnitude: expect.closeTo(3.7066, 4) }]);
  });

  it('Enjambre 召喚四隻 Thief Bug', () => {
    const { sim } = setup(1, id);
    const events = step(sim, 2500);
    expect(events).toContainEqual(cast('Enjambre'));
    expect(events.filter((event) => event.type === 'monster_spawn' && event.defId === 'thief_bug')).toHaveLength(4);
  });
});
