import { describe, expect, it } from 'vitest';

import { normalizeAccountStash } from '@entities/account-stash';
import { createCharacter, DEFAULT_CHARACTER_LOOK, initialStats } from '@entities/character';
import { DEFAULT_DIFFICULTY } from '@entities/difficulty';
import { decodeRunSnapshot, encodeRunSnapshot } from '@entities/run-session';

import { createBattleSimulator } from './simulation/battle-simulator';
import type { BattleEvent, BattleInitConfig, BattleSimulator } from './battle-state';

const CENTER = 2560;
const IDLE = { moveX: 0, moveY: 0 };
const DRAGON = 'dancing_dragon';
const PEACH = 'live_peach_tree';
const WANDERER = 'wanderer';
const GOLEM = 'wooden_golem';
const RICE = 'rice_cake_boy';
const RABBIT = 'spring_rabbit';

function config(seed: number): BattleInitConfig {
  const character = createCharacter(
    { name: 'Boss test', job: 'swordsman', slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats() },
    { id: 'louyang-boss-test', createdAt: 1, characters: [] },
  );
  return {
    character: { ...character, stats: { ...character.stats, vit: 2_500 } },
    stash: normalizeAccountStash({}), stageId: 'louyang',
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

/** 建立指定首領的戰鬥。版本缺省時走目前新局的規則。 */
function engage(seed: number, id: string, distance = 170, hp = 100_000, bossTreeRules?: boolean) {
  const init = { ...config(seed), bossTreeRules };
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

function resume(sim: BattleSimulator, init: BattleInitConfig, hp?: number): BattleSimulator {
  const restored = createBattleSimulator();
  const snapshot = sim.toSnapshot(0);
  restored.fromSnapshot({
    ...snapshot,
    bosses: hp === undefined ? snapshot.bosses : snapshot.bosses.map((boss) => ({ ...boss, hp })),
  }, init);
  restored.drainEvents();
  return restored;
}

function cast(nameKey: string) {
  return expect.objectContaining({ type: 'boss_cast', nameKey });
}

describe('Dancing Dragon', () => {
  it('Danza del dragón 預告八段交錯衝刺，首段有音效', () => {
    const { sim, boss } = engage(16, DRAGON);
    expect(advance(sim, 2500)).toContainEqual(cast('Danza del dragón'));
    const start = boss().x;
    advance(sim, 1250);
    const lines = boss().bossTelegraphs ?? [];
    expect(lines).toHaveLength(8);
    expect(lines[0]).toMatchObject({ kind: 'line', radius: 230, width: 80, totalMs: 1620 });
    advance(sim, 250);
    expect(Math.abs(boss().x - start)).toBeGreaterThan(40);
    const events = advance(sim, 1725);
    expect(impacts(events, 'blaze_line')).toHaveLength(8);
    expect(sounds(events, 'ef_firehit')).toHaveLength(1);
  });

  it('Petardos 每隔 180 ms 投下一輪，共八輪，各輪有火焰音效', () => {
    const { sim, boss } = engage(0, DRAGON);
    expect(advance(sim, 2500)).toContainEqual(cast('Petardos'));
    expect(boss().bossTelegraphs?.[0]).toMatchObject({
      kind: 'circle', radius: 60, totalMs: 1000, x: CENTER, y: CENTER,
    });
    expect(sounds(advance(sim, 2300), 'ef_firehit')).toHaveLength(8);
  });

  it('Aliento de fuego 的扇形火焰在 900 ms 後結算音效與震動', () => {
    const { sim, boss } = engage(1, DRAGON, 170);
    expect(advance(sim, 2500)).toContainEqual(cast('Aliento de fuego'));
    expect(boss().bossTelegraphs).toContainEqual(expect.objectContaining({
      kind: 'cone', radius: 260, halfAngle: 0.5, totalMs: 900,
    }));
    const events = advance(sim, 900);
    expect(events).toContainEqual({ type: 'shake', durationMs: 200, magnitude: 3 });
    expect(events).toContainEqual(expect.objectContaining({ type: 'sfx', sound: 'ef_firehit' }));
  });
});

describe('Dancing Dragon 火浪與火線網', () => {
  it('Coletazo 以頭目為中心，結算半徑 240 的圓形火浪', () => {
    const { sim, boss } = engage(6, DRAGON);
    expect(advance(sim, 2500)).toContainEqual(cast('Coletazo'));
    expect(boss().bossTelegraphs?.[0]).toMatchObject({ kind: 'circle', radius: 240, totalMs: 1200, x: boss().x, y: boss().y });
    const events = advance(sim, 1200);
    expect(impacts(events, 'blaze')).toHaveLength(1);
    expect(shakes(events)).toEqual([{ type: 'shake', durationMs: 250, magnitude: 6 }]);
  });

  it('Red de petardos 依直列、橫列、偏移半格的直列結算', () => {
    const { sim, boss } = engage(2, DRAGON);
    expect(advance(sim, 2500)).toContainEqual(cast('Red de petardos'));
    expect(boss().bossTelegraphs).toHaveLength(11);
    expect(boss().bossTelegraphs?.[0]).toMatchObject({ kind: 'line', angle: Math.PI / 2, radius: 2000, width: 90 });
    const events = advance(sim, 3300);
    const fieryLines = impacts(events, 'blaze_line').flatMap((event) => event.type === 'boss_area_fx' ? [event.area] : []);
    expect(fieryLines).toHaveLength(33);
    expect(fieryLines[11]).toMatchObject({ angle: 0 });
    expect(fieryLines[22]!.x - fieryLines[0]!.x).toBeCloseTo(120);
    expect(shakes(events)).toHaveLength(3);
  });
});

describe('Live Peach Tree', () => {
  it('Raíces en estrella 的第二波旋轉 30 度，兩波各六線', () => {
    const { sim, boss } = engage(16, PEACH);
    expect(advance(sim, 2500)).toContainEqual(cast('Raíces en estrella'));
    expect(boss().bossTelegraphs?.[0]).toMatchObject({ kind: 'line', radius: 560, width: 70, totalMs: 900 });
    const events = advance(sim, 2700);
    const lines = impacts(events, 'peach_line').flatMap((event) => event.type === 'boss_area_fx' && event.area.kind === 'line' ? [event.area] : []);
    expect(lines).toHaveLength(12);
    expect(lines[6]!.angle - lines[0]!.angle).toBeCloseTo(Math.PI / 6);
    expect(sounds(events, 'ef_poisonattack')).toHaveLength(0);
  });

  it('Espiral de melocotones 由兩個對向落點開始，外擴為十二組', () => {
    const { sim, boss } = engage(0, PEACH);
    expect(advance(sim, 2500)).toContainEqual(cast('Espiral de melocotones'));
    const [first, second] = boss().bossTelegraphs!;
    expect(first).toMatchObject({ kind: 'circle', radius: 58, totalMs: 900 });
    expect(Math.hypot(second!.x - first!.x, second!.y - first!.y)).toBeCloseTo(180);
    const events = advance(sim, 2700);
    expect(impacts(events, 'peach')).toHaveLength(24);
    expect(sounds(events, 'water_spray')).toHaveLength(1);
  });

  it('Sombra del melocotonero 的四個安全區能避開大圓衝擊', () => {
    const safeRun = engage(1, PEACH);
    const hitRun = engage(1, PEACH);
    for (const run of [safeRun, hitRun]) expect(advance(run.sim, 2500)).toContainEqual(cast('Sombra del melocotonero'));
    const warnings = safeRun.boss().bossTelegraphs!;
    expect(warnings[0]).toMatchObject({ kind: 'circle', radius: 560, totalMs: 2600 });
    expect(warnings.slice(1)).toHaveLength(4);
    expect(warnings.slice(1).every((warning) => warning.radius === 85 && warning.tint === 'safe')).toBe(true);
    safeRun.sim.moveStoryPlayer(warnings[1]!.x, warnings[1]!.y);
    const center = warnings[0]!;
    hitRun.sim.moveStoryPlayer(center.x + 550, center.y);
    advance(safeRun.sim, 2550);
    advance(hitRun.sim, 2550);
    expect(hits(advance(safeRun.sim, 50), PEACH)).toHaveLength(0);
    const strike = advance(hitRun.sim, 50);
    expect(hits(strike, PEACH)).toHaveLength(1);
    expect(shakes(strike)).toEqual([{ type: 'shake', durationMs: 300, magnitude: 5 }]);
  });

  it('Bombardeo de melocotones 先鎖定玩家，再以 5 至 7 個落點包圍', () => {
    const { sim, boss } = engage(6, PEACH);
    const castEvents = advance(sim, 2500);
    expect(castEvents).toContainEqual(cast('Bombardeo de melocotones'));
    const warnings = boss().bossTelegraphs!;
    expect(warnings.length).toBeGreaterThanOrEqual(6);
    expect(warnings.length).toBeLessThanOrEqual(8);
    expect(warnings[0]).toMatchObject({ kind: 'circle', x: CENTER, y: CENTER, radius: 100, totalMs: 2000 });
    expect(castEvents.filter((event) => event.type === 'boss_festival_projectile')).toHaveLength(warnings.length);
    expect(sounds(advance(sim, 2000), 'water_spray')).toHaveLength(1);
  });
});

describe('Wanderer', () => {
  it('Mil cortes 以玩家位置為中心旋轉五次，五次皆震動', () => {
    const { sim, boss } = engage(3, WANDERER);
    expect(advance(sim, 2500)).toContainEqual(cast('Mil cortes'));
    expect(boss().bossTelegraphs?.[0]).toMatchObject({ kind: 'line', radius: 760, width: 60, totalMs: 900 });
    const events = advance(sim, 2050);
    expect(impacts(events, 'slash')).toHaveLength(5);
    expect(shakes(events)).toHaveLength(5);
  });

  it('Sombras errantes 淡出後從三個方向揮斬，再恢復可見', () => {
    const { sim, boss } = engage(4, WANDERER);
    expect(advance(sim, 2500)).toContainEqual(cast('Sombras errantes'));
    advance(sim, 700);
    expect(boss().bossOpacity).toBe(0);
    expect(boss().bossTelegraphs).toHaveLength(3);
    expect(boss().bossTelegraphs?.[0]).toMatchObject({ kind: 'cone', radius: 260, halfAngle: 0.45, totalMs: 900 });
    expect(sounds(advance(sim, 1500), 'ef_bash')).toHaveLength(3);
    expect(boss().bossOpacity).toBe(1);
  });

  it('Desenvaine 的內圈是安全區，外圈才結算傷害', () => {
    const { sim, boss } = engage(5, WANDERER);
    expect(advance(sim, 2500)).toContainEqual(cast('Desenvaine'));
    expect(boss().bossTelegraphs).toEqual([
      expect.objectContaining({ kind: 'ring', radius: 430, innerRadius: 110, totalMs: 1500 }),
      expect.objectContaining({ kind: 'circle', radius: 110, tint: 'safe' }),
    ]);
    sim.moveStoryPlayer(boss().x + 250, boss().y);
    const strike = advance(sim, 1500);
    expect(hits(strike, WANDERER)).toHaveLength(1);
    expect(shakes(strike)).toEqual([{ type: 'shake', durationMs: 250, magnitude: 5 }]);
  });

  it('Cruz giratoria 先出十字，再旋轉 45 度出第二組', () => {
    const { sim, boss } = engage(0, WANDERER);
    expect(advance(sim, 2500)).toContainEqual(cast('Cruz giratoria'));
    expect(boss().bossTelegraphs).toHaveLength(2);
    advance(sim, 750);
    const [first, second, third] = boss().bossTelegraphs!;
    expect(first).toMatchObject({ kind: 'line', radius: 900, width: 70 });
    if (first?.kind !== 'line' || second?.kind !== 'line' || third?.kind !== 'line') throw new Error('缺少斬線');
    expect(second.angle - first.angle).toBeCloseTo(Math.PI / 2);
    expect(third.angle - first.angle).toBeCloseTo(Math.PI / 4);
    expect(shakes(advance(sim, 900))).toHaveLength(2);
  });
});

describe('Wooden Golem', () => {
  it('Salto del tronco 預告落點，再跳向原來的玩家位置', () => {
    const { sim, boss } = engage(16, GOLEM, 470);
    expect(advance(sim, 2500)).toContainEqual(cast('Salto del tronco'));
    expect(boss().bossTelegraphs?.[0]).toMatchObject({ kind: 'circle', x: CENTER, y: CENTER, radius: 130, totalMs: 1100 });
    sim.moveStoryPlayer(CENTER, CENTER + 300);
    advance(sim, 900);
    expect(boss().bossElevation).toBeGreaterThan(0);
    expect(shakes(advance(sim, 200))).toEqual([{ type: 'shake', durationMs: 200, magnitude: 2 + 130 / 45 }]);
    expect(boss().x).toBeCloseTo(CENTER);
    expect(boss().y).toBeCloseTo(CENTER);
  });

  it('Raíces que te siguen 每次重取玩家位置，只有首段觸發木屑震動', () => {
    const { sim, boss } = engage(0, GOLEM);
    expect(advance(sim, 2500)).toContainEqual(cast('Raíces que te siguen'));
    sim.moveStoryPlayer(CENTER, CENTER + 300);
    const early = advance(sim, 350);
    expect(boss().bossTelegraphs?.[0]).toMatchObject({ kind: 'circle', x: CENTER, y: CENTER, radius: 70, totalMs: 800 });
    expect(boss().bossTelegraphs?.[1]).toMatchObject({ x: CENTER, y: CENTER + 300 });
    const events = [...early, ...advance(sim, 3010)];
    expect(impacts(events, 'wood')).toHaveLength(9);
    expect(shakes(events)).toEqual([{ type: 'shake', durationMs: 200, magnitude: 2 + 70 / 45 }]);
  });

  it('Terremoto por cuadrantes 兩波各留一區安全，六區都有震動', () => {
    const { sim, boss } = engage(1, GOLEM);
    expect(advance(sim, 2500)).toContainEqual(cast('Terremoto por cuadrantes'));
    advance(sim, 300);
    expect(boss().bossTelegraphs).toHaveLength(3);
    expect(boss().bossTelegraphs?.every((warning) => warning.kind === 'cone' && warning.halfAngle === Math.PI / 4)).toBe(true);
    const events = advance(sim, 3900);
    expect(impacts(events, 'wood')).toHaveLength(6);
    expect(shakes(events).filter((event) => event.type === 'shake' && event.magnitude === 4)).toHaveLength(6);
    expect(sounds(events, 'hammerfall')).toHaveLength(2);
  });

  it('Tronco rodante 的第二條路徑從第一條終點折返', () => {
    const { sim, boss } = engage(6, GOLEM);
    expect(advance(sim, 2500)).toContainEqual(cast('Tronco rodante'));
    advance(sim, 250);
    const [first, second] = boss().bossTelegraphs!;
    if (first?.kind !== 'line' || second?.kind !== 'line') throw new Error('缺少滾木路徑');
    expect(first).toMatchObject({ radius: 820, width: 120, totalMs: 1000 });
    expect(second.x).toBeCloseTo(first.x + Math.cos(first.angle) * 820);
    expect(second.y).toBeCloseTo(first.y + Math.sin(first.angle) * 820);
    expect(second.totalMs).toBe(1170);
    expect(sounds(advance(sim, 1650), 'hammerfall')).toHaveLength(3);
  });

  it('Corteza espinosa 防禦五秒，首個環形反擊延後 300 ms', () => {
    const { sim, boss } = engage(2, GOLEM);
    expect(advance(sim, 2500)).toContainEqual(cast('Corteza espinosa'));
    expect(boss().bossGuardMs).toBe(5000);
    advance(sim, 300);
    expect(boss().bossTelegraphs?.[0]).toMatchObject({ kind: 'ring', radius: 230, innerRadius: 40, totalMs: 700 });
    expect(boss().bossGuardMs).toBe(4700);
  });
});

describe('Rice Cake Boy', () => {
  it('Mochitsuki 交替四次內圓與外環，四次各有震動', () => {
    const { sim, boss } = engage(3, RICE);
    expect(advance(sim, 2500)).toContainEqual(cast('Mochitsuki'));
    expect(boss().bossTelegraphs?.[0]).toMatchObject({ kind: 'circle', radius: 170, totalMs: 750 });
    const first = advance(sim, 800);
    expect(boss().bossTelegraphs?.[0]).toMatchObject({ kind: 'ring', radius: 390, innerRadius: 170, totalMs: 750 });
    expect(shakes([...first, ...advance(sim, 2350)])).toHaveLength(4);
  });

  it('Mochi pegajoso 留下五秒地面區域，減速在踏離後解除', () => {
    const { sim, boss } = engage(4, RICE, 480);
    expect(advance(sim, 2500)).toContainEqual(cast('Mochi pegajoso'));
    expect(boss().bossTelegraphs?.[0]).toMatchObject({ kind: 'circle', radius: 85, totalMs: 1100 });
    const strike = advance(sim, 1100);
    expect(hits(strike, RICE)).toHaveLength(1);
    expect(boss().bossZones?.[0]).toMatchObject({ style: 'mochi', radius: 85, totalMs: 5000 });
    expect(sim.getState().player.buffs).toContainEqual(expect.objectContaining({ id: 'slow', remainingMs: 400 }));
    sim.moveStoryPlayer(CENTER + 650, CENTER + 500);
    advance(sim, 450);
    expect(sim.getState().player.buffs.some((buff) => buff.id === 'slow')).toBe(false);
  });

  it('Lluvia de pasteles 落下七次，每次使用麵粉特效與落地音效', () => {
    const { sim, boss } = engage(5, RICE);
    expect(advance(sim, 2500)).toContainEqual(cast('Lluvia de pasteles'));
    expect(boss().bossTelegraphs?.[0]).toMatchObject({ kind: 'circle', radius: 62, totalMs: 1000 });
    const events = advance(sim, 2250);
    expect(impacts(events, 'flour')).toHaveLength(7);
    expect(sounds(events, 'hammerfall')).toHaveLength(7);
  });

  it('正式存檔以實體 ID 將傳球接回原來的搭檔', () => {
    const { sim, init, boss } = engage(7, RICE);
    const peerId = sim.spawnTestMonster({ defId: RABBIT, x: CENTER, y: CENTER + 995 });
    expect(advance(sim, 2500)).toContainEqual(cast('Pase de mochi'));

    const saved = decodeRunSnapshot(encodeRunSnapshot(sim.toSnapshot(0)))!;
    const continued = createBattleSimulator();
    continued.fromSnapshot(saved, init);
    const monsters = continued.getState().monsters;
    const continuedBoss = monsters.find(({ id }) => id === boss().id);
    expect(monsters.find(({ id }) => id === peerId)?.defId).toBe(RABBIT);
    expect(continuedBoss?.bossTelegraphs).toEqual(boss().bossTelegraphs);
    continued.drainEvents();

    const original = advance(sim, 1850).filter((event) => event.type === 'boss_festival_projectile' && event.monsterId === boss().id);
    expect(original).toHaveLength(2);
    expect(advance(continued, 1850).filter((event) => event.type === 'boss_festival_projectile' && event.monsterId === boss().id))
      .toEqual(original);
  });

  it('Pase de mochi 在兩個同組頭目之間來回，獨自施放則沿玩家方向延伸', () => {
    const pair = engage(7, RICE);
    pair.sim.spawnTestMonster({ defId: RABBIT, x: CENTER, y: CENTER + 995 });
    expect(advance(pair.sim, 2500)).toContainEqual(cast('Pase de mochi'));
    const first = pair.boss().bossTelegraphs?.[0];
    expect(first).toMatchObject({ kind: 'line', x: pair.boss().x, y: pair.boss().y, width: 110, totalMs: 1000 });
    advance(pair.sim, 900);
    const second = pair.boss().bossTelegraphs?.[1];
    expect(second?.y).toBeGreaterThan(CENTER + 100);
    const solo = engage(0, RICE);
    const events = advance(solo.sim, 2500);
    expect(events).toContainEqual(cast('Pase de mochi'));
    expect(events).toContainEqual(expect.objectContaining({ type: 'boss_festival_projectile', style: 'mochi', targetY: CENTER }));
  });
});

describe('Spring Rabbit', () => {
  it('Saltos de primavera 跳向五個預定落點，首跳震動', () => {
    const { sim, boss } = engage(2, RABBIT, 245);
    expect(advance(sim, 2500)).toContainEqual(cast('Saltos de primavera'));
    advance(sim, 480);
    const warnings = boss().bossTelegraphs!;
    expect(warnings).toHaveLength(5);
    expect(warnings[0]).toMatchObject({ kind: 'circle', radius: 95, totalMs: 900 });
    advance(sim, 250);
    expect(boss().bossElevation).toBeGreaterThan(0);
    const strike = advance(sim, 1450);
    expect(shakes(strike)).toEqual([{ type: 'shake', durationMs: 200, magnitude: 2 + 95 / 40 }]);
    expect(boss().x).toBeCloseTo(warnings[4]!.x);
    expect(boss().y).toBeCloseTo(warnings[4]!.y);
  });

  it('Madriguera 先下潛，再逐次以當下位置鎖定玩家', () => {
    const { sim, boss } = engage(0, RABBIT, 300);
    expect(advance(sim, 2500)).toContainEqual(cast('Madriguera'));
    advance(sim, 450);
    expect(boss().bossOpacity).toBe(0);
    expect(boss().bossTelegraphs?.[0]).toMatchObject({ kind: 'circle', radius: 90, totalMs: 900, x: CENTER });
    sim.moveStoryPlayer(CENTER + 160, CENTER);
    const emerge = advance(sim, 900);
    expect(shakes(emerge)).toEqual([{ type: 'shake', durationMs: 200, magnitude: 2 + 72 / 40 }]);
    expect(boss().x).toBe(CENTER);
    advance(sim, 250);
    expect(boss().bossTelegraphs?.[0]).toMatchObject({ kind: 'circle', x: CENTER + 160 });
  });

  it('Patada giratoria 原地結算半徑 220 的塵土攻擊', () => {
    const { sim, boss } = engage(3, RABBIT);
    expect(advance(sim, 2500)).toContainEqual(cast('Patada giratoria'));
    expect(boss().bossTelegraphs?.[0]).toMatchObject({ kind: 'circle', radius: 220, totalMs: 900 });
    expect(shakes(advance(sim, 900))).toEqual([{ type: 'shake', durationMs: 200, magnitude: 7 }]);
  });
});

describe('血量階段', () => {
  it.each([
    [PEACH, 'battle.announcement.fullBloom', 600, 80, 800, 32, 'peach_line', 4000],
    [WANDERER, 'battle.announcement.wanderingSpirit', 1900, 70, 1100, 22, 'slash', 2400],
    [GOLEM, 'battle.announcement.fallingForest', 820, 110, 1200, 5, 'wood_line', 3000],
  ] as const)('%s 半血觸發 %s，一次完成原作線段數', (id, name, radius, width, totalMs, count, style, finishMs) => {
    const { sim, init } = engage(0, id, 470);
    const above = resume(sim, init, 50_001);
    expect(advance(above, 50)).not.toContainEqual(cast(name));
    const phase = resume(sim, init, 50_000);
    expect(advance(phase, 50)).toContainEqual(cast(name));
    const boss = phase.getState().monsters.find((entry) => entry.defId === id);
    expect(boss?.bossTelegraphs?.[0]).toMatchObject({ kind: 'line', radius, width, totalMs });
    const events = advance(phase, finishMs);
    expect(impacts(events, style).filter((event) => event.type === 'boss_area_fx' && event.area.radius === radius))
      .toHaveLength(count);
    expect(events).not.toContainEqual(cast(name));
    expect(phase.toSnapshot(0).bosses.find((entry) => entry['id'] === id)?.['bossPhase']).toBe(1);
  });
});


describe('位移與階段的取消及恢復', () => {
  it.each([
    [DRAGON, 16, 545, 1550, 'Danza del dragón', 'blaze_line'],
    [GOLEM, 16, 470, 800, 'Salto del tronco', 'wood'],
    [RABBIT, 2, 620, 680, 'Saltos de primavera', undefined],
  ] as const)('%s 在位移中死亡後取消後續警示，恢復活著的快照時保留座標',
    (id, seed, distance, travelMs, name, style) => {
      const { sim, init, boss } = engage(seed, id, distance, 1);
      // 從遠處開招，避免普攻先於位移殺死頭目。
      expect(advance(sim, 2500)).toContainEqual(cast(name));
      sim.moveStoryPlayer(CENTER, CENTER + 1000);
      advance(sim, travelMs);
      const before = boss();
      const restored = resume(sim, init);
      const after = restored.getState().monsters.find((entry) => entry.defId === id);
      expect(after).toMatchObject({ x: before.x, y: before.y, hp: 1 });
      expect(after?.bossTelegraphs).toEqual(before.bossTelegraphs);
      expect(after?.bossElevation).toBe(before.bossElevation);
      for (let elapsed = 0; boss() && elapsed < 750; elapsed += 20) {
        sim.moveStoryPlayer(boss().x, boss().y);
        advance(sim, 20);
      }
      expect(boss()).toBeUndefined();
      const afterDeath = advance(sim, 3000);
      expect(hits(afterDeath, id)).toHaveLength(0);
      if (style) expect(impacts(afterDeath, style)).toHaveLength(0);
    });

  it.each([
    [WANDERER, 4, 170, 'Sombras errantes', 700, false],
    [RABBIT, 0, 300, 'Madriguera', 600, false],
    [RABBIT, 0, 300, 'Madriguera', 600, true],
    [WANDERER, 4, 170, 'Sombras errantes', 700, true],
  ] as const)('%s 的隱身與未結算預警依場次版本恢復', (id, seed, distance, name, duration, tree) => {
    const { sim, init, boss } = engage(seed, id, distance, 100_000, tree);
    expect(advance(sim, 2500)).toContainEqual(cast(name));
    advance(sim, duration);
    const before = boss();
    expect(before.bossOpacity).toBe(0);
    expect(before.bossTelegraphs?.length).toBeGreaterThan(0);
    const restored = resume(sim, init);
    const after = restored.getState().monsters.find((entry) => entry.defId === id);
    expect(after).toMatchObject({ x: before.x, y: before.y, hp: before.hp });
    expect(after?.bossTelegraphs ?? []).toEqual(tree ? before.bossTelegraphs : []);
    expect(after?.bossOpacity ?? 1).toBe(tree ? 0 : 1);
  });

  it.each([
    [PEACH, 'battle.announcement.fullBloom', 'peach_line', 600],
    [WANDERER, 'battle.announcement.wanderingSpirit', 'slash', 1900],
    [GOLEM, 'battle.announcement.fallingForest', 'wood_line', 820],
  ] as const)('%s 的 %s 在恢復後不重播，頭目死亡時不再結算', (id, name, style, reach) => {
    const { sim, init } = engage(1, id, 470);
    const phase = resume(sim, init, 1);
    expect(advance(phase, 50)).toContainEqual(cast(name));

    const restored = resume(phase, init);
    expect(restored.toSnapshot(0).bosses[0]?.['bossPhase']).toBe(1);
    expect(advance(restored, 4200)).not.toContainEqual(cast(name));

    const boss = () => phase.getState().monsters.find((entry) => entry.defId === id);
    phase.moveStoryPlayer(boss()!.x, boss()!.y);
    advance(phase, 100);
    expect(boss()).toBeUndefined();
    const events = advance(phase, 4200);
    expect(hits(events, id)).toHaveLength(0);
    expect(impacts(events, style).filter((event) => event.type === 'boss_area_fx' && event.area.radius === reach)).toHaveLength(0);
  });
});
