import { describe, expect, it } from 'vitest';

import { normalizeAccountStash } from '../inventory/account-stash';
import { createCharacter, DEFAULT_CHARACTER_LOOK } from '../characters/character.rules';
import { initialStats } from '../characters/character-growth.rules';
import { DEFAULT_DIFFICULTY } from '../difficulty/difficulty.catalog';
import { decodeRunSnapshot, encodeRunSnapshot } from '../saves/run-session/snapshot-codec';

import { createBattleSimulator } from '../runtime/battle-simulator';
import type { BattleEvent } from '../events/battle-event';
import type { BattleInitConfig } from '../runtime/battle-init';
import type { BattleSimulator } from '../runtime/simulator';

const CENTER = 2560;
const IDLE = { moveX: 0, moveY: 0 };
const LADY = 'bacsojin';
const SNAKE = 'dark_snake_lord';
const OSIRIS = 'osiris';

function config(seed: number, stageId: BattleInitConfig['stageId']): BattleInitConfig {
  const character = createCharacter(
    { name: 'Boss test', job: 'swordsman', slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats() },
    { id: 'mvp-boss-test', createdAt: 1, characters: [] },
  );
  return {
    character: { ...character, stats: { ...character.stats, vit: 2_500 } },
    stash: normalizeAccountStash({}), stageId,
    difficulty: DEFAULT_DIFFICULTY, isStory: true,
    mapBounds: { width: 5120, height: 5120, spawnX: CENTER, spawnY: CENTER },
    seed, rng: () => 0.99,
  };
}

function advance(sim: BattleSimulator, ms: number): BattleEvent[] {
  const events: BattleEvent[] = [];
  for (let elapsed = 0; elapsed < ms; elapsed += 50) {
    sim.step(Math.min(50, ms - elapsed), IDLE);
    events.push(...sim.drainEvents());
  }
  return events;
}

function engage(seed: number, id: string, distance = 170, hp = 100_000) {
  const init = config(seed, id === OSIRIS ? 'pyramid' : 'louyang');
  const sim = createBattleSimulator();
  sim.init(init);
  sim.spawnTestMonster({ defId: id, x: CENTER + distance, y: CENTER, hp });
  sim.drainEvents();
  return { sim, init, boss: () => sim.getState().monsters.find((entry) => entry.defId === id)! };
}

function impacts(events: readonly BattleEvent[], style: string) {
  return events.filter((event) => event.type === 'boss_area_fx' && event.style === style);
}

function sounds(events: readonly BattleEvent[], sound: string) {
  return events.filter((event) => event.type === 'sfx' && event.sound === sound);
}

function shakes(events: readonly BattleEvent[]) {
  return events.filter((event) => event.type === 'shake');
}

function hits(events: readonly BattleEvent[], id: string) {
  return events.filter((event) => event.type === 'damage' && event.isPlayerTarget && event.skillId === 'mob_' + id);
}

function resume(sim: BattleSimulator, init: BattleInitConfig, hp?: number, phaseIndex?: number): BattleSimulator {
  const restored = createBattleSimulator();
  const snapshot = sim.toSnapshot(0);
  restored.fromSnapshot({
    ...snapshot,
    bosses: snapshot.bosses.map((boss) => ({
      ...boss, ...(hp === undefined ? {} : { hp }), ...(phaseIndex === undefined ? {} : { bossPhase: phaseIndex }),
    })),
  }, init);
  restored.drainEvents();
  return restored;
}

function cast(nameKey: string) {
  return expect.objectContaining({ type: 'boss_cast', nameKey });
}

describe('White Lady', () => {
  it('Abanico de jade 以三個扇形依序打向玩家兩側', () => {
    const { sim, boss } = engage(16, LADY);
    expect(advance(sim, 2500)).toContainEqual(cast('Abanico de jade'));
    advance(sim, 300);
    expect(boss().bossTelegraphs).toHaveLength(3);
    expect(boss().bossTelegraphs?.[0]).toMatchObject({ kind: 'cone', radius: 360, halfAngle: 0.45, totalMs: 800 });
    const events = advance(sim, 1300);
    expect(sounds(events, 'magnus')).toHaveLength(3);
  });
});

describe('White Lady 的控制與階段', () => {
  it('Grullas de papel 以三個角度各放九道線，每波第一道有聲', () => {
    const { sim, boss } = engage(0, LADY);
    expect(advance(sim, 2500)).toContainEqual(cast('Grullas de papel'));
    expect(boss().bossTelegraphs?.[0]).toMatchObject({ kind: 'line', radius: 1800, width: 85, totalMs: 1000 });
    sim.moveStoryPlayer(CENTER + 1700, CENTER + 1000);
    const events = advance(sim, 4020);
    const lines = impacts(events, 'jade_line');
    expect(lines).toHaveLength(27);
    expect(lines[9]).toMatchObject({ area: { angle: Math.PI / 4 } });
    expect(lines[18]).toMatchObject({ area: { angle: Math.PI / 2 } });
    expect(sounds(events, 'magnus')).toHaveLength(3);
  });

  it('Reflejo del lago 先打正面半圓，再打反面半圓', () => {
    const { sim, boss } = engage(1, LADY);
    expect(advance(sim, 2500)).toContainEqual(cast('Reflejo del lago'));
    advance(sim, 300);
    const [front, back] = boss().bossTelegraphs ?? [];
    if (front?.kind !== 'cone' || back?.kind !== 'cone') throw new Error('缺少半圓預警');
    expect(front).toMatchObject({ radius: 430, halfAngle: Math.PI / 2, totalMs: 900 });
    expect(back.angle - front.angle).toBeCloseTo(Math.PI);
    expect(back.totalMs).toBe(1250);
    expect(shakes(advance(sim, 1250))).toEqual([
      { type: 'shake', durationMs: 200, magnitude: 4 }, { type: 'shake', durationMs: 200, magnitude: 4 },
    ]);
  });

  it('Flor de loto 在三圈交錯生成 4、9、13 個落點', () => {
    const { sim, boss } = engage(6, LADY);
    expect(advance(sim, 2500)).toContainEqual(cast('Flor de loto'));
    const first = boss().bossTelegraphs!;
    expect(first).toHaveLength(4);
    expect(first[0]).toMatchObject({ kind: 'circle', radius: 55, totalMs: 900 });
    advance(sim, 500);
    expect(boss().bossTelegraphs).toHaveLength(13);
    const events = advance(sim, 1400);
    expect(sounds(events, 'magnus')).toHaveLength(3);
    expect(sounds(events, 'water_spray')).toHaveLength(3);
    expect(impacts(events, 'rose')).toHaveLength(26);
  });

  it('¡Guardias! 沿用原有的四個 chung_e 召喚流程', () => {
    const { sim } = engage(2, LADY);
    const events = advance(sim, 2500);
    expect(events).toContainEqual(cast('¡Guardias!'));
    expect(events.filter((event) => event.type === 'monster_spawn' && event.defId === 'chung_e')).toHaveLength(4);
  });

  it('Remolino del lago 先拉動玩家，再結算中央衝擊', () => {
    const { sim, init } = engage(0, LADY, 470);
    const phase = resume(sim, init, 66_000);
    expect(advance(phase, 50)).toContainEqual(cast('battle.announcement.lakeWhirlpool'));
    const boss = phase.getState().monsters.find((monster) => monster.defId === LADY);
    expect(boss?.bossZones?.[0]).toMatchObject({ radius: 620, totalMs: 3200, style: 'rose_vortex' });
    expect(boss?.bossTelegraphs?.[0]).toMatchObject({ radius: 220, totalMs: 3200 });
    const early = advance(phase, 1000);
    expect(phase.getState().player.x).toBeGreaterThan(CENTER + 65);
    expect(shakes(early)).toHaveLength(0);
    expect(shakes(advance(phase, 2200))).toContainEqual({ type: 'shake', durationMs: 350, magnitude: 5 });
  });

  it('Crecida del lago 在第二階段依序收縮三道環形水位', () => {
    const { sim, init } = engage(1, LADY, 470);
    const phase = resume(sim, init, 33_000);
    expect(advance(phase, 50)).toContainEqual(cast('battle.announcement.lakeWhirlpool'));
    const start = advance(phase, 50);
    expect(start).toContainEqual(cast('battle.announcement.lakeFlood'));
    expect(sounds(start, 'waves')).toHaveLength(1);
    const events = advance(phase, 2400);
    const rings = impacts(events, 'rose').flatMap((event) => event.type === 'boss_area_fx' ? [event.area] : []);
    expect(rings.map((ring) => [ring.radius, ring.kind === 'ring' && ring.innerRadius])).toEqual([
      [760, 600], [600, 450], [450, 300],
    ]);
    expect(shakes(events)).toEqual(Array.from({ length: 3 }, () => ({ type: 'shake', durationMs: 250, magnitude: 4 })));
  });
});

function snakeTraces(sim: BattleSimulator, style: string) {
  const boss = sim.getState().monsters.find((monster) => monster.defId === SNAKE);
  return boss?.bossTraces?.filter((trace) => trace.style === style) ?? [];
}

describe('Evil Snake Lord', () => {
  it('Trazos venenosos 每筆只命中一次，再以殘墨間隔結算', () => {
    const { sim } = engage(0, SNAKE, 500);
    expect(advance(sim, 2500)).toContainEqual(cast('Trazos venenosos'));
    const { x, y } = snakeTraces(sim, 'ink_sketch')[0]!.areas[0]!;
    sim.moveStoryPlayer(x, y);
    expect(hits(advance(sim, 880), SNAKE)).toHaveLength(0);
    expect(hits(advance(sim, 480), SNAKE)).toHaveLength(1);
    const residue = hits(advance(sim, 520), SNAKE);
    expect(residue).toHaveLength(2);
    expect(snakeTraces(sim, 'ink_stroke')[0]?.areas).toHaveLength(16);
  });

  it('Caligrafía de la serpiente 提前顯示九筆字形，首筆有聲', () => {
    const { sim } = engage(5, SNAKE);
    expect(advance(sim, 2500)).toContainEqual(cast('Caligrafía de la serpiente'));
    expect(snakeTraces(sim, 'ink_sketch')).toHaveLength(9);
    expect(snakeTraces(sim, 'ink_sketch')[0]!.areas[0]).toMatchObject({ kind: 'line', width: 70 });
    const events = advance(sim, 1620);
    expect(sounds(events, 'ef_poisonattack')).toHaveLength(1);
    expect(snakeTraces(sim, 'ink_stroke')).toHaveLength(2);
    expect(snakeTraces(sim, 'ink_sketch')).toHaveLength(7);
  });

  it('Pinceladas serpenteantes 的三至四筆各由十段波浪組成', () => {
    const { sim } = engage(7, SNAKE);
    expect(advance(sim, 2500)).toContainEqual(cast('Pinceladas serpenteantes'));
    const previews = snakeTraces(sim, 'ink_sketch');
    expect(previews.length).toBeGreaterThanOrEqual(3);
    expect(previews.length).toBeLessThanOrEqual(4);
    for (const preview of previews) {
      expect(preview.areas).toHaveLength(10);
      expect(preview.areas[0]).toMatchObject({ kind: 'line', width: 75 });
    }
    const events = advance(sim, 1600);
    expect(sounds(events, 'ef_poisonattack')).toHaveLength(1);
    expect(snakeTraces(sim, 'ink_stroke')).toHaveLength(previews.length);
  });

  it('Pintura viviente 畫完才在三筆末端召喚 ink_snake', () => {
    const { sim } = engage(15, SNAKE);
    expect(advance(sim, 2500)).toContainEqual(cast('Pintura viviente'));
    expect(snakeTraces(sim, 'ink_sketch')).toHaveLength(3);
    const spawned = (events: BattleEvent[]) => events.filter((event) => event.type === 'monster_spawn' && event.defId === 'ink_snake');
    expect(spawned(advance(sim, 940))).toHaveLength(0);
    expect(spawned(advance(sim, 10))).toHaveLength(3);
  });

  it('Sellos de tinta 可擦除，逾時的三道印記才爆炸並治療頭目', () => {
    const { sim, init } = engage(4, SNAKE, 410);
    const run = resume(sim, init, 80_000);
    expect(advance(run, 2500)).toContainEqual(cast('Sellos de tinta'));
    const seals = snakeTraces(run, 'ink_seal');
    expect(seals).toHaveLength(4);
    const first = seals[0]!.areas[0]!;
    run.moveStoryPlayer(first.x, first.y);
    advance(run, 1000);
    expect(snakeTraces(run, 'ink_seal')[0]!.areas[0]!.radius).toBeLessThan(50);
    expect(sounds(advance(run, 500), 'magnus')).toHaveLength(1);
    expect(snakeTraces(run, 'ink_seal')).toHaveLength(3);
    run.moveStoryPlayer(CENTER + 1200, CENTER + 1200);
    advance(run, 6450);
    const before = run.getState().monsters.find((monster) => monster.defId === SNAKE)!.hp;
    const end = advance(run, 50);
    expect(impacts(end, 'ink_burst').filter((event) => event.type === 'boss_area_fx' && event.area.radius === 126)).toHaveLength(3);
    expect(run.getState().monsters.find((monster) => monster.defId === SNAKE)?.hp).toBe(before + 7500);
  });

  it('正式存檔接回墨印已累積的擦除時間', () => {
    const { sim, init } = engage(4, SNAKE, 410);
    const original = resume(sim, init, 80_000);
    expect(advance(original, 2500)).toContainEqual(cast('Sellos de tinta'));
    const first = snakeTraces(original, 'ink_seal')[0]!.areas[0]!;
    original.moveStoryPlayer(first.x, first.y);
    advance(original, 1000);
    const recent = snakeTraces(original, 'ink_seal');
    expect(recent[0]!.areas[0]!.radius).toBeLessThan(50);
    const saved = decodeRunSnapshot(encodeRunSnapshot(original.toSnapshot(0)))!;
    expect(saved.bosses[0]?.['bossTree']).toBeDefined();

    const continued = createBattleSimulator();
    continued.fromSnapshot(saved, init);
    continued.drainEvents();
    expect(snakeTraces(continued, 'ink_seal')).toEqual(recent);
    expect(sounds(advance(continued, 500), 'magnus')).toEqual(sounds(advance(original, 500), 'magnus'));
    expect(snakeTraces(continued, 'ink_seal')).toEqual(snakeTraces(original, 'ink_seal'));
    expect(snakeTraces(continued, 'ink_seal')).toHaveLength(3);
  });

  it('Tinta en los ojos 命中才遮蔽畫面，踏入清水停止週期傷害', () => {
    const { sim, boss } = engage(1, SNAKE, 470);
    expect(advance(sim, 2500)).toContainEqual(cast('Tinta en los ojos'));
    expect(boss().bossTelegraphs?.[0]).toMatchObject({ kind: 'circle', radius: 150, totalMs: 900 });
    expect(hits(advance(sim, 900), SNAKE)).toHaveLength(1);
    expect(boss().bossInkVision).toBe(true);
    expect(hits(advance(sim, 500), SNAKE)).toHaveLength(1);
    const wash = snakeTraces(sim, 'ink_water')[0]!.areas[0]!;
    expect(wash).toMatchObject({ kind: 'circle', radius: 80 });
    sim.moveStoryPlayer(wash.x, wash.y);
    const washed = advance(sim, 50);
    expect(sounds(washed, 'water_spray')).toHaveLength(1);
    expect(boss().bossInkVision).toBe(false);
    expect(snakeTraces(sim, 'ink_water')).toHaveLength(0);
    expect(hits(advance(sim, 500), SNAKE)).toHaveLength(0);
  });
});

describe('Evil Snake Lord 的三個半血階段', () => {
  it('Marco de tinta 圈外第一跳延後一秒，安全圈繼續均速內縮', () => {
    const { sim, init } = engage(3, SNAKE, 470);
    const phase = resume(sim, init, 66_000);
    expect(advance(phase, 50)).toContainEqual(cast('battle.announcement.inkFrame'));
    const ring = () => snakeTraces(phase, 'ink_frame')[0]!.areas[0]!;
    const start = ring();
    expect(start).toMatchObject({ kind: 'ring', innerRadius: 760 });
    phase.moveStoryPlayer(start.x + 1000, start.y);
    expect(hits(advance(phase, 950), SNAKE)).toHaveLength(0);
    expect(hits(advance(phase, 50), SNAKE)).toHaveLength(1);
    expect(ring()).toMatchObject({ innerRadius: 760 - 380 / 15 });
    phase.moveStoryPlayer(start.x, start.y + 550);
    expect(hits(advance(phase, 500), SNAKE)).toHaveLength(0);
  });

  it('Obra maestra 兩筆畫完後才放出兩隻 ink_serpent', () => {
    const { sim, init } = engage(3, SNAKE, 520);
    const phase = resume(sim, init, 33_000);
    expect(advance(phase, 100)).toContainEqual(cast('battle.announcement.masterpiece'));
    expect(snakeTraces(phase, 'ink_sketch')).toHaveLength(2);
    const spawn = (events: BattleEvent[]) => events.filter((event) => event.type === 'monster_spawn' && event.defId === 'ink_serpent');
    expect(spawn(advance(phase, 1290))).toHaveLength(0);
    expect(spawn(advance(phase, 10))).toHaveLength(2);
  });

  it('Último trazo 預畫 1.3 秒，走廊前進後離開起點會受傷', () => {
    const { sim, init } = engage(1, SNAKE, 1050);
    const phase = resume(sim, init, 10_000, 2);
    expect(advance(phase, 50)).toContainEqual(cast('battle.announcement.finalStroke'));
    expect(snakeTraces(phase, 'ink_sketch').some((trace) => trace.areas.length > 20)).toBe(true);
    const start = advance(phase, 1300);
    expect(snakeTraces(phase, 'ink_clean')[0]?.areas[0]).toMatchObject({ kind: 'line', width: 150 });
    expect(hits(start, SNAKE)).toHaveLength(0);
    const moving = advance(phase, 4000);
    expect(hits(moving, SNAKE).length).toBeGreaterThan(0);
    expect(snakeTraces(phase, 'ink_clean')[0]!.areas[0]!.x).not.toBe(CENTER);
  });
});

describe('Osiris', () => {
  it('Maldición de la momia 八次逐段追蹤，保留報招音效', () => {
    const { sim, boss } = engage(2, OSIRIS);
    const first = advance(sim, 2500);
    expect(first).toContainEqual(cast('Maldición de la momia'));
    expect(sounds(first, 'osiris_attack1')).toHaveLength(1);
    expect(boss().bossTelegraphs?.[0]).toMatchObject({ kind: 'circle', x: CENTER, y: CENTER, radius: 66, totalMs: 1100 });
    expect(sounds(advance(sim, 2640), 'ef_soulstrike')).toHaveLength(8);
  });

  it('Arenas del desierto 於頭目原地結算半徑 225 的砂浪', () => {
    const { sim, boss } = engage(0, OSIRIS);
    expect(advance(sim, 2500)).toContainEqual(cast('Arenas del desierto'));
    expect(boss().bossTelegraphs?.[0]).toMatchObject({ kind: 'circle', radius: 225, totalMs: 1600, x: boss().x, y: boss().y });
    expect(shakes(advance(sim, 1600))).toContainEqual({ type: 'shake', durationMs: 200, magnitude: 7 });
  });

  it('Teletransporte 的落點在施放時鎖定，位移後才結算傷害', () => {
    const { sim, boss } = engage(3, OSIRIS, 470);
    expect(advance(sim, 2500)).toContainEqual(cast('Teletransporte'));
    expect(boss().bossTelegraphs?.[0]).toMatchObject({ kind: 'circle', x: CENTER, y: CENTER, radius: 100, totalMs: 1100 });
    sim.moveStoryPlayer(CENTER, CENTER + 300);
    advance(sim, 850);
    expect(boss().bossElevation).toBeGreaterThan(0);
    expect(sounds(advance(sim, 250), 'ef_soulstrike')).toHaveLength(1);
    expect(boss().x).toBeCloseTo(CENTER);
    expect(boss().y).toBeCloseTo(CENTER);
  });
});


describe('頭目位移與階段的死亡取消與快照恢復', () => {
  it('Osiris 起跳後可保存當前位置，死亡會取消尚未結算的跳擊', () => {
    const { sim, init, boss } = engage(3, OSIRIS, 600, 1);
    expect(advance(sim, 2500)).toContainEqual(cast('Teletransporte'));
    sim.moveStoryPlayer(CENTER, CENTER + 500);
    advance(sim, 800);
    const inAir = boss();
    expect(inAir.bossElevation).toBeGreaterThan(0);
    const restored = createBattleSimulator();
    const saved = decodeRunSnapshot(encodeRunSnapshot(sim.toSnapshot(0)))!;
    restored.fromSnapshot(saved, init);
    restored.drainEvents();
    const restoredBoss = restored.getState().monsters.find((monster) => monster.defId === OSIRIS);
    expect(restoredBoss).toMatchObject({ x: inAir.x, y: inAir.y });
    expect(restoredBoss?.bossTelegraphs).toEqual(inAir.bossTelegraphs);
    expect(restoredBoss?.bossElevation).toBe(inAir.bossElevation);
    const originalEvents = sounds(advance(restored, 300), 'ef_soulstrike');
    expect(originalEvents).toHaveLength(1);
    for (let elapsed = 0; boss() && elapsed < 250; elapsed += 20) {
      sim.moveStoryPlayer(boss().x, boss().y);
      advance(sim, 20);
    }
    expect(boss()).toBeUndefined();
    expect(sounds(advance(sim, 1000), 'ef_soulstrike')).toHaveLength(0);
  });

  it.each([
    [LADY, 0, 'battle.announcement.lakeWhirlpool'],
    [LADY, 1, 'battle.announcement.lakeFlood'],
    [SNAKE, 0, 'battle.announcement.inkFrame'],
    [SNAKE, 1, 'battle.announcement.masterpiece'],
    [SNAKE, 2, 'battle.announcement.finalStroke'],
  ] as const)('%s 的第 %i 階段能保存進度，死亡時取消延遲招式', (id, phaseIndex, name) => {
    const { sim, init } = engage(5, id, 750);
    const phase = resume(sim, init, 1, phaseIndex);
    expect(advance(phase, 50)).toContainEqual(cast(name));

    const boss = phase.getState().monsters.find((monster) => monster.defId === id)!;
    const restored = resume(phase, init, 100_000);
    expect(restored.toSnapshot(0).bosses[0]?.['bossPhase']).toBe(phaseIndex + 1);
    const restoredBoss = restored.getState().monsters.find((monster) => monster.defId === id);
    expect(restoredBoss?.bossTelegraphs).toEqual(boss.bossTelegraphs);
    expect(restoredBoss?.bossTraces).toEqual(boss.bossTraces);
    expect(restoredBoss?.bossZones).toEqual(boss.bossZones);
    expect(advance(restored, 50)).not.toContainEqual(cast(name));

    phase.moveStoryPlayer(boss.x, boss.y);
    advance(phase, 120);
    expect(phase.getState().monsters.find((monster) => monster.defId === id)).toBeUndefined();
    const after = advance(phase, 3500);
    expect(hits(after, id)).toHaveLength(0);
    expect(shakes(after)).toHaveLength(0);
    expect(after.some((event) => event.type === 'monster_spawn' && event.defId === 'ink_serpent')).toBe(false);
    expect(snakeTraces(phase, 'ink_frame')).toHaveLength(0);
  });
});
