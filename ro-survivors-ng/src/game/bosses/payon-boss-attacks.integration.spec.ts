import { describe, expect, it } from 'vitest';
import { normalizeAccountStash } from '../inventory/account-stash';
import { createCharacter, DEFAULT_CHARACTER_LOOK } from '../characters/character.rules';
import { initialStats } from '../characters/character-growth.rules';
import { DEFAULT_DIFFICULTY } from '../difficulty/difficulty.catalog';

import { createBattleSimulator } from '../runtime/battle-simulator';
import type { BattleEvent } from '../events/battle-event';
import type { BattleInitConfig } from '../runtime/battle-init';
import type { BattleSimulator } from '../runtime/simulator';

const CENTER = 1500;
const IDLE = { moveX: 0, moveY: 0 };

function setup(seed: number, defId: string, distance = 180, hp = 100_000, map?: Partial<BattleInitConfig['mapBounds']>) {
  const character = createCharacter(
    { name: 'Boss test', job: 'swordsman', slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats() },
    { id: 'payon-boss-test', createdAt: 1, characters: [] },
  );
  const sim = createBattleSimulator();
  sim.init({
    character: { ...character, stats: { ...character.stats, vit: 150, str: 30 } },
    stash: normalizeAccountStash({}),
    stageId: 'prontera',
    difficulty: DEFAULT_DIFFICULTY,
    mapBounds: { width: 3600, height: 3600, spawnX: CENTER, spawnY: CENTER, ...map },
    seed,
    rng: () => 0.99,
    isStory: true,
  });
  const id = sim.spawnTestMonster({ defId, x: CENTER + distance, y: CENTER, hp });
  if (id === null) throw new Error(defId);
  sim.drainEvents();
  const boss = () => sim.getState().monsters.find((monster) => monster.id === id);
  return {
    sim, boss,
    warnings: () => boss()?.bossTelegraphs ?? [],
    fireZones: () => boss()?.bossZones?.filter((zone) => zone.style === 'fire') ?? [],
  };
}

function step(sim: BattleSimulator, ms: number): BattleEvent[] {
  const events: BattleEvent[] = [];
  for (let elapsed = 0; elapsed < ms; elapsed += 50) {
    sim.step(Math.min(50, ms - elapsed), IDLE);
    events.push(...sim.drainEvents());
  }
  return events;
}

function cast(nameKey: string) {
  return expect.objectContaining({ type: 'boss_cast', nameKey });
}

describe('共用位移碰撞', () => {
  it('已移植的 Eclipse 衝鋒不能在相鄰幀穿過牆壁', () => {
    const { sim, boss } = setup(0, 'eclipse', 430, 100_000, { isWalkable: (x) => x <= 1598 || x >= 1618 });
    expect(step(sim, 2500)).toContainEqual(cast('Embestida'));
    const before = boss()!.x;
    expect(before).toBeGreaterThan(1618);
    step(sim, 1400);
    expect(boss()!.x).toBeGreaterThanOrEqual(1618);
    expect(boss()!.x).toBeLessThan(before);
  });
});

function hits(events: readonly BattleEvent[], defId: string) {
  return events.filter((event) => event.type === 'damage' && event.isPlayerTarget && event.skillId === 'mob_' + defId);
}

function sounds(events: readonly BattleEvent[], sound: string) {
  return events.filter((event) => event.type === 'sfx' && event.sound === sound);
}

function shakes(events: readonly BattleEvent[]) {
  return events.filter((event) => event.type === 'shake');
}

describe('Angeling', () => {
  it('Luz sagrada 分四次鎖定當下的玩家位置', () => {
    const { sim, warnings } = setup(2, 'angeling', 430);
    expect(step(sim, 2500)).toContainEqual(cast('Luz sagrada'));
    expect(warnings()).toContainEqual(expect.objectContaining({ kind: 'circle', x: CENTER, radius: 72, totalMs: 1000 }));

    sim.moveStoryPlayer(CENTER, CENTER + 120);
    step(sim, 600);
    expect(warnings()).toContainEqual(expect.objectContaining({ kind: 'circle', y: CENTER + 120, radius: 72 }));
    sim.moveStoryPlayer(CENTER, CENTER);
    const first = step(sim, 400);
    expect(hits(first, 'angeling')).toHaveLength(1);
    const impacts = [...first, ...step(sim, 1800)];
    expect(sounds(impacts, 'magnus')).toEqual(Array.from({ length: 4 }, () => (
      { type: 'sfx', sound: 'magnus', volume: 0.3, limit: 3 }
    )));
    expect(shakes(impacts)).toHaveLength(0);
  });

  it('Salto angelical 越過走路無法穿越的牆並落在鎖定點', () => {
    const { sim, boss, warnings } = setup(0, 'angeling', 430, 100_000, { isWalkable: (x) => x <= 1580 || x >= 1630 });
    expect(step(sim, 2500)).toContainEqual(cast('Salto angelical'));
    expect(warnings()[0]).toMatchObject({ kind: 'circle', x: CENTER, y: CENTER, radius: 95, totalMs: 1200 });
    expect(boss()!.x).toBeGreaterThanOrEqual(1630);

    sim.moveStoryPlayer(CENTER - 160, CENTER);
    expect(hits(step(sim, 1100), 'angeling')).toHaveLength(0);
    expect(boss()!.bossElevation).toBeGreaterThan(0);
    expect(boss()!.x).toBeLessThan(1580);
    const impact = step(sim, 100);
    expect(boss()!.x).toBeCloseTo(CENTER);
    expect(boss()!.y).toBeCloseTo(CENTER);
    expect(boss()!.bossElevation ?? 0).toBe(0);
    expect(hits(impact, 'angeling')).toHaveLength(0);
    expect(sounds(impact, 'magnus')).toHaveLength(1);
  });

  it('Juicio del cielo 以頭目為中心命中', () => {
    const { sim, boss, warnings } = setup(3, 'angeling', 430);
    expect(step(sim, 2500)).toContainEqual(cast('Juicio del cielo'));
    expect(warnings()[0]).toMatchObject({ kind: 'circle', x: boss()!.x, y: boss()!.y, radius: 170, totalMs: 1500 });
    expect(hits(step(sim, 1450), 'angeling')).toHaveLength(0);
    const impact = step(sim, 50);
    expect(hits(impact, 'angeling')).toHaveLength(1);
    expect(sounds(impact, 'magnus')).toHaveLength(1);
  });
});

describe('Deviling', () => {
  it('Bola oscura 每 250 ms 建立落點並觸發六次黑煙音效', () => {
    const { sim, warnings } = setup(2, 'deviling', 430);
    expect(step(sim, 2500)).toContainEqual(cast('Bola oscura'));
    expect(warnings()[0]).toMatchObject({ x: CENTER, y: CENTER, radius: 64, totalMs: 1050 });
    step(sim, 250);
    expect(warnings()).toHaveLength(2);
    expect(Math.hypot(warnings()[1].x - CENTER, warnings()[1].y - CENTER)).toBeLessThanOrEqual(160);
    const first = step(sim, 800);
    expect(hits(first, 'deviling')).toHaveLength(1);
    const impacts = [...first, ...step(sim, 1250)];
    expect(sounds(impacts, 'ef_soulstrike')).toEqual(Array.from({ length: 6 }, () => (
      { type: 'sfx', sound: 'ef_soulstrike', volume: 0.35, limit: 3 }
    )));
    expect(shakes(impacts)).toHaveLength(0);
  });

  it('Salto diabólico 落在可走的地點並使用黑煙音效', () => {
    const isWalkable = (x: number) => x <= 1480 || x >= 1520;
    const { sim, boss, warnings } = setup(0, 'deviling', 430, 100_000, { isWalkable });
    expect(step(sim, 2500)).toContainEqual(cast('Salto diabólico'));
    const landing = warnings()[0];
    expect(landing).toMatchObject({ kind: 'circle', radius: 95, totalMs: 1150 });
    expect(isWalkable(landing.x)).toBe(true);
    expect(Math.hypot(landing.x - CENTER, landing.y - CENTER)).toBeLessThan(95);
    const impact = step(sim, 1150);
    expect(boss()!.x).toBeCloseTo(landing.x);
    expect(boss()!.y).toBeCloseTo(landing.y);
    expect(hits(impact, 'deviling')).toHaveLength(1);
    expect(sounds(impact, 'ef_soulstrike')).toContainEqual({ type: 'sfx', sound: 'ef_soulstrike', volume: 0.35, limit: 3 });
    expect(shakes(impact)).toHaveLength(0);
  });

  it('Carga infernal 在直線預警結束時命中，位移期間只播放一次黑煙音效', () => {
    const { sim, boss, warnings } = setup(3, 'deviling', 430);
    expect(step(sim, 2500)).toContainEqual(cast('Carga infernal'));
    const warning = warnings()[0];
    expect(warning).toMatchObject({ kind: 'line', radius: 460, width: 90, totalMs: 1000 });
    expect(hits(step(sim, 950), 'deviling')).toHaveLength(0);
    expect(hits(step(sim, 50), 'deviling')).toHaveLength(1);
    const movement = step(sim, 280);
    expect(boss()!.x).toBeCloseTo(warning.x - 460);
    expect(boss()!.y).toBeCloseTo(warning.y);
    expect(sounds(movement, 'ef_soulstrike')).toEqual([{ type: 'sfx', sound: 'ef_soulstrike', volume: 0.35, limit: 3 }]);
    expect(shakes(movement)).toHaveLength(0);
  });
});

describe('Vagabond Wolf', () => {
  it('Dentelladas 每 500 ms 追加一個扇形預警，共命中三次', () => {
    const { sim, warnings } = setup(16, 'vagabond_wolf', 300);
    expect(step(sim, 2500)).toContainEqual(cast('Dentelladas'));
    expect(warnings()[0]).toMatchObject({ kind: 'cone', radius: 210, halfAngle: 0.5, totalMs: 650 });
    step(sim, 500);
    expect(warnings()).toHaveLength(2);
    const impacts = step(sim, 1150);
    expect(hits(impacts, 'vagabond_wolf')).toHaveLength(3);
    expect(sounds(impacts, 'hammerfall')).toHaveLength(0);
    expect(shakes(impacts)).toHaveLength(0);
  });

  it('Salto del lobo 重新瞄準第二次跳躍並在兩處落地', () => {
    const { sim, boss, warnings } = setup(40, 'vagabond_wolf', 330);
    expect(step(sim, 2500)).toContainEqual(cast('Salto del lobo'));
    expect(warnings()[0]).toMatchObject({ kind: 'circle', x: CENTER, radius: 90, totalMs: 1000 });
    const first = step(sim, 1000);
    expect(boss()!.x).toBeCloseTo(CENTER);

    sim.moveStoryPlayer(CENTER, CENTER + 200);
    step(sim, 100);
    expect(warnings()[0]).toMatchObject({ kind: 'circle', y: CENTER + 200 });
    const second = step(sim, 1000);
    expect(boss()!.y).toBeCloseTo(CENTER + 200);
    expect(hits([...first, ...second], 'vagabond_wolf')).toHaveLength(2);
    expect(shakes([...first, ...second])).toEqual([
      { type: 'shake', durationMs: 200, magnitude: 4.25 },
      { type: 'shake', durationMs: 200, magnitude: 4.25 },
    ]);
  });

  it('Carrera salvaje 只在第一段塵土播放音效與震動', () => {
    const { sim, warnings } = setup(1, 'vagabond_wolf', 300);
    expect(step(sim, 2500)).toContainEqual(cast('Carrera salvaje'));
    expect(warnings()[0]).toMatchObject({ kind: 'line', radius: 520, width: 90, totalMs: 900 });
    expect(hits(step(sim, 900), 'vagabond_wolf')).toHaveLength(1);
    const movement = step(sim, 280);
    expect(sounds(movement, 'hammerfall')).toHaveLength(1);
    expect(shakes(movement)).toEqual([{ type: 'shake', durationMs: 200, magnitude: 3.125 }]);
  });

  it('Golpe de tierra 命中圓形區域並觸發幅度 7 的震動', () => {
    const { sim, warnings } = setup(9, 'vagabond_wolf', 300);
    expect(step(sim, 2500)).toContainEqual(cast('Golpe de tierra'));
    expect(warnings()[0]).toMatchObject({ kind: 'circle', radius: 210, totalMs: 1400 });
    const impact = step(sim, 1400);
    expect(hits(impact, 'vagabond_wolf')).toHaveLength(1);
    expect(sounds(impact, 'hammerfall')).toHaveLength(1);
    expect(shakes(impact)).toEqual([{ type: 'shake', durationMs: 200, magnitude: 7 }]);
  });

  it('Aullido de la manada 仍召喚四隻 Wolf', () => {
    const { sim, warnings } = setup(2, 'vagabond_wolf', 300);
    const events = step(sim, 2500);
    expect(events).toContainEqual(cast('Aullido de la manada'));
    expect(events.filter((event) => event.type === 'monster_spawn' && event.defId === 'wolf')).toHaveLength(4);
  });
});

describe('Eddga', () => {
  it.each([
    { seed: 19, name: 'Zarpazo ígneo', kind: 'cone', radius: 240, ms: 900, style: 'blaze_cone', shakeMs: 200, magnitude: 3 },
    { seed: 7, name: 'Salto del tigre', kind: 'circle', radius: 115, ms: 1200, style: 'blaze', shakeMs: 250, magnitude: 4.3 },
    { seed: 39, name: 'Rugido infernal', kind: 'circle', radius: 245, ms: 1600, style: 'blaze', shakeMs: 250, magnitude: 6 },
  ])('$name 命中後播放火焰音效與震動', ({ seed, name, kind, radius, ms, style, shakeMs, magnitude }) => {
    const { sim, warnings } = setup(seed, 'eddga', 440);
    expect(step(sim, 2500)).toContainEqual(cast(name));
    expect(warnings()[0]).toMatchObject({ kind, radius, totalMs: ms });
    expect(hits(step(sim, ms - 50), 'eddga')).toHaveLength(0);
    const impact = step(sim, 50);
    expect(hits(impact, 'eddga')).toHaveLength(1);
    expect(impact).toContainEqual(expect.objectContaining({ type: 'boss_area_fx', style }));
    expect(sounds(impact, 'ef_firehit')).toEqual([{ type: 'sfx', sound: 'ef_firehit', volume: 0.45, limit: 4 }]);
    expect(shakes(impact)).toEqual([{ type: 'shake', durationMs: shakeMs, magnitude }]);
  });

  it('Embestida ardiente 留下四塊火區，第一跳經過 650 ms 才造成傷害', () => {
    const { sim, warnings, fireZones } = setup(54, 'eddga', 440);
    expect(step(sim, 2500)).toContainEqual(cast('Embestida ardiente'));
    expect(warnings()[0]).toMatchObject({ kind: 'line', radius: 560, width: 100, totalMs: 1000 });
    expect(hits(step(sim, 1000), 'eddga')).toHaveLength(1);

    const movement = step(sim, 280);
    expect(fireZones()).toHaveLength(4);
    for (const zone of fireZones()) expect(zone.radius).toBeCloseTo(55);
    expect(fireZones().map((zone) => zone.totalMs)).toEqual([3500, 3500, 3500, 3500]);
    expect(fireZones()[0].x - fireZones()[3].x).toBeGreaterThan(300);
    expect(sounds(movement, 'ef_firehit')).toEqual([{ type: 'sfx', sound: 'ef_firehit', volume: 0.35, limit: 4 }]);
    expect(shakes(movement)).toHaveLength(0);
    const { x, y } = fireZones()[0];
    sim.moveStoryPlayer(x, y);
    expect(hits(step(sim, 400), 'eddga')).toHaveLength(0);
    expect(hits(step(sim, 5), 'eddga')).toHaveLength(1);
  });

  it('Lluvia de brasas 用八個圓形預警與飛行火球留下火區', () => {
    const { sim, warnings, fireZones } = setup(16, 'eddga', 440);
    expect(step(sim, 2500)).toContainEqual(cast('Lluvia de brasas'));
    expect(warnings()[0]).toMatchObject({ kind: 'circle', x: CENTER, y: CENTER, radius: 72, totalMs: 1300 });
    expect(step(sim, 770).filter((event) => event.type === 'boss_ember')).toHaveLength(0);
    const firstEmber = step(sim, 10);
    expect(firstEmber).toContainEqual(expect.objectContaining({
      type: 'boss_ember', targetX: CENTER, targetY: CENTER, durationMs: 520,
    }));
    expect(fireZones()).toHaveLength(0);
    const firstImpact = step(sim, 520);
    expect(hits(firstImpact, 'eddga')).toHaveLength(1);
    expect(fireZones()[0]).toMatchObject({ radius: 57.6, totalMs: 3000 });

    sim.moveStoryPlayer(CENTER, CENTER + 450);
    const remaining = step(sim, 1540);
    const impacts = [...firstEmber, ...firstImpact, ...remaining];
    expect(impacts.filter((event) => event.type === 'boss_ember')).toHaveLength(8);
    expect(fireZones()).toHaveLength(8);
    expect(sounds(impacts, 'ef_firehit')).toEqual([{ type: 'sfx', sound: 'ef_firehit', volume: 0.45, limit: 4 }]);
    expect(shakes(impacts)).toEqual([{ type: 'shake', durationMs: 250, magnitude: 3.44 }]);
  });

  it('¡A mí, Bigfoot! 仍召喚三隻 Bigfoot', () => {
    const { sim } = setup(1, 'eddga', 440);
    const events = step(sim, 2500);
    expect(events).toContainEqual(cast('¡A mí, Bigfoot!'));
    expect(events.filter((event) => event.type === 'monster_spawn' && event.defId === 'bigfoot')).toHaveLength(3);
  });
});

describe('頭目死亡取消位移', () => {
  it('跳躍途中死亡會清除預警且不觸發落地攻擊', () => {
    const { sim, boss, warnings } = setup(0, 'angeling', 450, 1);
    expect(step(sim, 2500)).toContainEqual(cast('Salto angelical'));
    step(sim, 910);
    expect(boss()!.bossElevation).toBeGreaterThan(0);
    sim.moveStoryPlayer(boss()!.x, boss()!.y);
    const death = step(sim, 50);
    expect(boss()).toBeUndefined();
    expect(warnings()).toHaveLength(0);
    const after = [...death, ...step(sim, 300)];
    expect(hits(after, 'angeling')).toHaveLength(0);
    expect(sounds(after, 'magnus')).toHaveLength(0);
  });

  it('衝鋒途中死亡會清除已留下的火區與後續火區', () => {
    const { sim, boss, warnings, fireZones } = setup(54, 'eddga', 480, 1);
    expect(step(sim, 2500)).toContainEqual(cast('Embestida ardiente'));
    const warning = warnings()[0];
    sim.moveStoryPlayer(CENTER, CENTER + 140);
    step(sim, 1040);
    expect(boss()!.x).toBeLessThan(warning.x);
    expect(fireZones()).toHaveLength(1);

    // 普攻找不到目標時每 150 ms 重試。保持在攻擊範圍內，直到下一次普攻。
    for (let elapsed = 0; boss() && elapsed < 180; elapsed += 10) {
      sim.moveStoryPlayer(boss()!.x, boss()!.y);
      step(sim, 10);
    }
    expect(boss()).toBeUndefined();
    expect(fireZones()).toHaveLength(0);
    const after = step(sim, 1000);
    expect(fireZones()).toHaveLength(0);
    expect(hits(after, 'eddga')).toHaveLength(0);
  });
});
