import { withBossHp } from '../testing/snapshot-fixture';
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
import { resolveStageScript } from '../spawning/wave-spawner';

const CENTER = 2560;
const LEADER = 'goblin_leader';
const KING = 'goblin_king';
const THRONE = 'goblin_king_t';
const STEAM = 'goblin_steamrider';
const IDLE = { moveX: 0, moveY: 0 };

function config(seed: number, stageId: BattleInitConfig['stageId'] = 'goblin_camp', tier3 = false): BattleInitConfig {
  const character = createCharacter(
    { name: 'Boss test', job: 'swordsman', slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats() },
    { id: 'goblin-boss-test', createdAt: 1, characters: [] },
  );
  return {
    character: { ...character, stats: { ...character.stats, vit: 2500, str: 30 } },
    stash: normalizeAccountStash({}), stageId,
    difficulty: { ...DEFAULT_DIFFICULTY, bossUp: tier3 ? 1 : 0 },
    mapBounds: { width: 5120, height: 5120, spawnX: CENTER, spawnY: CENTER },
    seed, rng: () => 0.99, isStory: true,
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

/** 從指定頭目與時間還原快照。營地 MVP 已登場時保留倒數。 */
function restoreAt(init: BattleInitConfig, id: string, time: number, hp = 100_000) {
  const sim = createBattleSimulator();
  sim.init(init);
  sim.fromSnapshot({
    ...sim.toSnapshot(0), time, nextBoss: init.stageId === 'goblin_throne' ? 1 : 2, expNext: 1_000_000_000,
    ...(!init.isStory && id === KING && { mvpUntil: time + resolveStageScript(init.stageId).mvpTimeSec }),
    bosses: [{ id, x: CENTER + 470, y: CENTER, hp, maxHp: 100_000 }],
  }, init);
  sim.drainEvents();
  return sim;
}

function monster(sim: BattleSimulator, id: string) {
  return sim.getState().monsters.find((item) => item.defId === id);
}

function cast(nameKey: string) {
  return expect.objectContaining({ type: 'boss_cast', nameKey });
}

describe('哥布林王座階段', () => {
  it('正式波次在第 1 秒於高台生成王座之王，由最終輪啟動倒數', () => {
    const sim = createBattleSimulator();
    sim.init({ ...config(2, 'goblin_throne'), isStory: false });
    expect(advance(sim, 950).some((event) => event.type === 'boss_announce')).toBe(false);
    const spawn = advance(sim, 50);
    expect(spawn).toContainEqual(expect.objectContaining({ type: 'boss_announce', defId: THRONE, x: CENTER, y: 1728 }));
    expect(monster(sim, THRONE)).toMatchObject({ x: CENTER, y: 1728, goblinThrone: { mode: 'perch', skillSlots: 0 } });
    expect(sim.toSnapshot(0).mvpUntil).toBeUndefined();
  });

  it('正式存檔保留外圈箭雨、待投放波次與單機規則版本', () => {
    const init = {
      ...config(2, 'goblin_throne'), isStory: false, skillAtomsRules: false, standaloneBalanceRules: true,
    };
    const original = createBattleSimulator();
    original.init(init);
    // 讓局內升級選卡保持關閉，直到兩輪箭雨結算。
    original.fromSnapshot({ ...original.toSnapshot(0), expNext: 1_000_000_000 }, init);
    advance(original, 7450);
    const before = monster(original, THRONE)!;
    expect(before.bossTelegraphs?.length).toBeGreaterThan(0);
    const saved = decodeRunSnapshot(encodeRunSnapshot(original.toSnapshot(0)))!;
    expect(saved).toMatchObject({ bossTreeRules: 16, standaloneBalanceRules: 1 });
    expect(saved.bosses[0]?.['bossTree']).toMatchObject({
      queue: expect.arrayContaining([expect.objectContaining({ type: 'goblin', job: expect.objectContaining({ kind: 'volley' }) })]),
    });

    const continued = createBattleSimulator();
    continued.fromSnapshot(saved, { ...init, standaloneBalanceRules: false });
    expect(continued.toSnapshot(0)).toMatchObject({ bossTreeRules: 16, standaloneBalanceRules: 1 });
    expect(monster(continued, THRONE)?.goblinThrone).toEqual(before.goblinThrone);
    expect(monster(continued, THRONE)?.bossTelegraphs).toEqual(before.bossTelegraphs);
    const first = advance(original, 3700).filter((event) => event.type === 'boss_area_fx' && event.style === 'arrows');
    expect(first).toHaveLength(14);
    expect(advance(continued, 3700).filter((event) => event.type === 'boss_area_fx' && event.style === 'arrows')).toEqual(first);
  });

  it('頭目在 180 秒以前於王座上待命，時間到才躍下', () => {
    const sim = restoreAt(config(2, 'goblin_throne'), THRONE, 179.8);
    const waiting = advance(sim, 150);
    expect(waiting.some((event) => event.type === 'boss_cast')).toBe(false);
    expect(monster(sim, THRONE)).toMatchObject({ x: CENTER, y: 1728 });
    expect(advance(sim, 50)).toContainEqual(cast('battle.announcement.nowItSMyTurn'));
    expect(monster(sim, THRONE)?.bossTelegraphs).toContainEqual(expect.objectContaining({ kind: 'circle', radius: 140 }));
  });
});

function engage(seed: number, id: string, options: { hp?: number; distance?: number; tier3?: boolean } = {}) {
  const init = config(seed, 'goblin_camp', options.tier3);
  const sim = createBattleSimulator();
  sim.init(init);
  sim.spawnTestMonster({ defId: id, x: CENTER + (options.distance ?? 545), y: CENTER, hp: options.hp ?? 100_000 });
  sim.drainEvents();
  return { sim, init, boss: () => monster(sim, id)!, warnings: () => monster(sim, id)?.bossTelegraphs ?? [] };
}

/** 從目前版快照恢復王座。需要驗證血量門檻時可指定測試血量。 */
function resume(sim: BattleSimulator, init: BattleInitConfig, hp?: number) {
  const saved = sim.toSnapshot(0);
  const restored = createBattleSimulator();
  restored.fromSnapshot(hp === undefined ? saved : withBossHp(saved, hp), init);
  restored.drainEvents();
  return restored;
}

function hits(events: readonly BattleEvent[], id: string) {
  return events.filter((event) => event.type === 'damage' && event.isPlayerTarget && event.skillId === 'mob_' + id);
}

function sounds(events: readonly BattleEvent[], key: string) {
  return events.filter((event) => event.type === 'sfx' && event.sound === key);
}

function shakes(events: readonly BattleEvent[]) {
  return events.filter((event) => event.type === 'shake');
}

function spawnEvents(events: readonly BattleEvent[], id: string) {
  return events.filter((event) => event.type === 'monster_spawn' && event.defId === id);
}

function followLine(warning: { x: number; y: number; angle: number }, reach: number) {
  return { x: warning.x + Math.cos(warning.angle) * reach, y: warning.y + Math.sin(warning.angle) * reach };
}

describe('Goblin Leader', () => {
  it('Lanza giratoria 預警 800 ms，整圈最多命中一次', () => {
    const { sim, boss, warnings } = engage(16, LEADER);
    expect(advance(sim, 2500)).toContainEqual(cast('Lanza giratoria'));
    expect(warnings()[0]).toMatchObject({ kind: 'line', radius: 250, width: 40, totalMs: 800 });
    expect(hits(advance(sim, 750), LEADER)).toHaveLength(0);
    const attack = advance(sim, 1350);
    expect(hits(attack, LEADER)).toHaveLength(1);
    expect(shakes(attack)).toEqual([{ type: 'shake', durationMs: 200, magnitude: 4 }]);
    expect(boss().bossTraces ?? []).toHaveLength(0);
  });

  it('Garfio 命中後拉到距頭目 60，再預警 750 ms 結算', () => {
    const { sim, boss, warnings } = engage(0, LEADER);
    expect(advance(sim, 2500)).toContainEqual(cast('Garfio'));
    expect(warnings()[0]).toMatchObject({ kind: 'line', radius: 520, width: 46, totalMs: 750 });
    expect(hits(advance(sim, 750), LEADER)).toHaveLength(1);
    const pull = advance(sim, 450);
    expect(Math.hypot(boss().x - sim.getState().player.x, boss().y - sim.getState().player.y)).toBeCloseTo(60);
    expect(warnings()[0]).toMatchObject({ kind: 'circle', radius: 150, totalMs: 750 });
    expect(shakes(pull)).toEqual([{ type: 'shake', durationMs: 150, magnitude: 3 }]);
    const end = advance(sim, 750);
    expect(hits(end, LEADER)).toHaveLength(1);
    expect(shakes(end)).toEqual([{ type: 'shake', durationMs: 220, magnitude: 5 }]);
  });

  it('Garfio 未命中時不會拉人或排入收鉤傷害', () => {
    const { sim, warnings } = engage(0, LEADER);
    expect(advance(sim, 2500)).toContainEqual(cast('Garfio'));
    sim.moveStoryPlayer(CENTER, CENTER + 370);
    const attack = advance(sim, 1950);
    expect(hits(attack, LEADER)).toHaveLength(0);
    expect(shakes(attack)).toHaveLength(0);
    expect(warnings()).toHaveLength(0);
    expect(sim.getState().player.y).toBe(CENTER + 370);
  });

  it('Red de captura 命中後緩速 1300 ms，接著跳向捕網落點', () => {
    const { sim, boss, warnings } = engage(1, LEADER);
    expect(advance(sim, 2500)).toContainEqual(cast('Red de captura'));
    expect(warnings()[0]).toMatchObject({ kind: 'circle', radius: 95, totalMs: 950 });
    const landing = advance(sim, 950);
    expect(hits(landing, LEADER)).toHaveLength(1);
    expect(shakes(landing)).toEqual([{ type: 'shake', durationMs: 100, magnitude: 2 }]);
    expect(sim.getState().player.buffs).toContainEqual(expect.objectContaining({ id: 'slow', remainingMs: 1300 }));
    expect(warnings()[0]).toMatchObject({ kind: 'circle', radius: 115, totalMs: 1550 });
    const slam = advance(sim, 1550);
    expect(boss().x).toBeCloseTo(CENTER);
    expect(hits(slam, LEADER)).toHaveLength(1);
    expect(shakes(slam)).toEqual([{ type: 'shake', durationMs: 220, magnitude: 5 }]);
  });

  it('Lanzas arrojadizas 每 450 ms 重新鎖定落點，三支槍各震動一次', () => {
    const { sim, warnings } = engage(6, LEADER);
    expect(advance(sim, 2500)).toContainEqual(cast('Lanzas arrojadizas'));
    sim.moveStoryPlayer(CENTER, CENTER + 170);
    advance(sim, 450);
    expect(warnings()).toMatchObject([
      { kind: 'circle', x: CENTER, y: CENTER, radius: 75, totalMs: 750 },
      { kind: 'circle', x: CENTER, y: CENTER + 170, radius: 75, totalMs: 750 },
    ]);
    const impacts = advance(sim, 1200);
    expect(shakes(impacts)).toEqual(Array.from({ length: 3 }, () => (
      { type: 'shake', durationMs: 120, magnitude: 3 }
    )));
    expect(hits(impacts, LEADER)).toHaveLength(2);
  });

  it('¡A mí, goblins! 仍召喚四隻 Goblin', () => {
    const { sim } = engage(2, LEADER);
    const events = advance(sim, 2500);
    expect(events).toContainEqual(cast('¡A mí, goblins!'));
    expect(spawnEvents(events, 'goblin_1')).toHaveLength(4);
  });
});

describe('營地與王座共用的 Goblin King 招式', () => {
  it.each([{ id: KING, seed: 0 }, { id: THRONE, seed: 15 }])(
    '$id 的 Tridente relámpago 由直線接續三個追蹤落點', ({ id, seed }) => {
      const { sim, warnings } = engage(seed, id);
      expect(advance(sim, 2500)).toContainEqual(cast('Tridente relámpago'));
      const ray = warnings()[0];
      expect(ray).toMatchObject({ kind: 'line', radius: 500, width: 54, totalMs: 850 });
      const initial = advance(sim, 850);
      expect(hits(initial, id)).toHaveLength(1);
      const first = warnings()[0];
      expect(first).toMatchObject({ kind: 'circle', radius: 80, totalMs: 600 });
      sim.moveStoryPlayer(CENTER, CENTER + 360);
      advance(sim, 450);
      const next = warnings()[1];
      expect(Math.hypot(next.x - first.x, next.y - first.y)).toBeCloseTo(150);
      const rest = advance(sim, 1050);
      expect(sounds([...initial, ...rest], 'ef_thunderstorm')).toHaveLength(2);
    },
  );

  it.each([{ id: KING, seed: 5 }, { id: THRONE, seed: 7 }])(
    '$id 的 Tridente giratorio 在槍尖落地後以三個電臂判定傷害', ({ id, seed }) => {
      const { sim, boss } = engage(seed, id);
      expect(advance(sim, 2500)).toContainEqual(cast('Tridente giratorio'));
      const drop = advance(sim, 520);
      expect(shakes(drop)).toEqual([{ type: 'shake', durationMs: 200, magnitude: 5 }]);
      advance(sim, 950);
      const arm = boss().bossTraces?.[0].areas[0];
      if (arm?.kind !== 'line') throw new Error('缺少電臂');
      expect(arm).toMatchObject({ radius: 330, width: 48 });
      const aim = followLine(arm, 200);
      sim.moveStoryPlayer(aim.x, aim.y);
      expect(hits(advance(sim, 450), id)).toHaveLength(1);
    },
  );

  it.each([{ id: KING, seed: 7 }, { id: THRONE, seed: 0 }])(
    '$id 的 Tesoro del rey 由內往外開啟 16 個金幣落點', ({ id, seed }) => {
      const { sim, warnings } = engage(seed, id);
      expect(advance(sim, 2500)).toContainEqual(cast('Tesoro del rey'));
      expect(warnings()).toHaveLength(16);
      expect(warnings()[0]).toMatchObject({ radius: 62, totalMs: 1000 });
      expect(warnings()[15]).toMatchObject({ radius: 62, totalMs: 2950 });
      expect(Math.hypot(warnings()[15].x - CENTER, warnings()[15].y - CENTER)).toBeCloseTo(260);
      sim.moveStoryPlayer(400, 400);
      const impacts = advance(sim, 2950);
      expect(sounds(impacts, 'ef_coin')).toHaveLength(6);
      expect(shakes(impacts)).toHaveLength(6);
    },
  );

  it.each([{ id: KING, seed: 15 }, { id: THRONE, seed: 8 }])(
    '$id 的 Cerco real 保留缺口，隊列收縮時最多命中一次', ({ id, seed }) => {
      const { sim, boss } = engage(seed, id);
      expect(advance(sim, 2500)).toContainEqual(cast('Cerco real'));
      advance(sim, 400);
      const sides = boss().bossTraces?.[0].areas;
      expect(sides?.length).toBeGreaterThanOrEqual(4);
      const longSide = sides?.find((area) => area.kind === 'line' && area.radius === 520);
      if (longSide?.kind !== 'line') throw new Error('缺少包圍線');
      const edge = followLine(longSide, 260);
      sim.moveStoryPlayer(CENTER + (edge.x - CENTER) * 0.81, CENTER + (edge.y - CENTER) * 0.81);
      const events = advance(sim, 3000);
      expect(hits(events, id)).toHaveLength(1);
      expect(shakes(events)).toEqual([
        { type: 'shake', durationMs: 150, magnitude: 3 }, { type: 'shake', durationMs: 200, magnitude: 4 },
      ]);
    },
  );

  it.each([{ id: KING, seed: 1 }, { id: THRONE, seed: 10 }])(
    '$id 的 Barrido del tridente 結算扇形並播放電擊音效', ({ id, seed }) => {
      const { sim, warnings } = engage(seed, id);
      expect(advance(sim, 2500)).toContainEqual(cast('Barrido del tridente'));
      expect(warnings()[0]).toMatchObject({ kind: 'cone', radius: 250, halfAngle: 0.6, totalMs: 750 });
      const events = advance(sim, 750);
      expect(hits(events, id)).toHaveLength(1);
      expect(sounds(events, 'ef_thunderstorm')).toContainEqual({
        type: 'sfx', sound: 'ef_thunderstorm', volume: 0.2, limit: 3,
      });
    },
  );

  it('營地版仍能召喚四隻 Goblin Archer', () => {
    const { sim } = engage(4, KING);
    const events = advance(sim, 2500);
    expect(events).toContainEqual(cast('¡A mí, arqueros!'));
    expect(spawnEvents(events, 'goblin_archer')).toHaveLength(4);
  });
});

describe('Goblin Steamrider', () => {
  it('Embestida de vapor 兩次衝鋒都留下 3 秒火區', () => {
    const { sim, warnings, boss } = engage(2, STEAM);
    expect(advance(sim, 2500)).toContainEqual(cast('Embestida de vapor'));
    expect(warnings()[0]).toMatchObject({ kind: 'line', radius: 560, width: 100, totalMs: 900 });
    const first = advance(sim, 900);
    expect(hits(first, STEAM)).toHaveLength(1);
    advance(sim, 100);
    expect(warnings()[0]).toMatchObject({ kind: 'line', radius: 560, width: 100, totalMs: 900 });
    const next = advance(sim, 1180);
    expect(boss().bossZones?.filter((zone) => zone.style === 'fire')).toHaveLength(8);
    expect(boss().bossZones?.every((zone) => zone.totalMs === 3000)).toBe(true);
    expect(sounds(next, 'ef_firehit').length).toBeGreaterThanOrEqual(1);
  });

  it('Derrape 環繞玩家 14 段，轉角各留下 3.5 秒火區', () => {
    const { sim, warnings, boss } = engage(0, STEAM);
    expect(advance(sim, 2500)).toContainEqual(cast('Derrape'));
    expect(warnings()[0]).toMatchObject({ kind: 'line', width: 80, totalMs: 1210 });
    expect(warnings()[0].radius).toBeCloseTo(460 * Math.sin(Math.PI / 14));
    advance(sim, 1100);
    expect(warnings()).toHaveLength(14);
    expect(Math.hypot(boss().x - CENTER, boss().y - CENTER)).toBeCloseTo(230);
    const circuit = advance(sim, 1540);
    expect(boss().bossZones).toHaveLength(14);
    expect(boss().bossZones?.every((zone) => zone.style === 'fire' && zone.radius === 60 && zone.totalMs === 3500)).toBe(true);
    expect(sounds(circuit, 'ef_firehit')).toHaveLength(1);
  });

  it('Tablero de vapor 交錯顯示四輪棋盤，中央格在偶數輪命中', () => {
    const { sim, warnings } = engage(3, STEAM);
    expect(advance(sim, 2500)).toContainEqual(cast('Tablero de vapor'));
    expect(warnings()).toHaveLength(5);
    expect(warnings()[0]).toMatchObject({ kind: 'line', radius: 122, width: 122, totalMs: 1000 });
    advance(sim, 850);
    expect(warnings()).toHaveLength(9);
    const attack = advance(sim, 2700);
    expect(hits(attack, STEAM)).toHaveLength(2);
    expect(sounds(attack, 'water_spray')).toHaveLength(2);
  });
});

describe('王座專屬攻擊', () => {
  it('Estocadas del rey 各自預警後衝鋒，讀檔保留當前位置', () => {
    const { sim, init, warnings, boss } = engage(1, THRONE);
    expect(advance(sim, 2500)).toContainEqual(cast('Estocadas del rey'));
    const first = warnings()[0];
    expect(first).toMatchObject({ kind: 'line', radius: 340, width: 70, totalMs: 650 });
    expect(hits(advance(sim, 650), THRONE)).toHaveLength(1);
    const x = boss().x;
    advance(sim, 100);
    expect(boss().x).toBeLessThan(x - 120);
    const restored = resume(sim, init);
    expect(monster(restored, THRONE)!.x).toBeCloseTo(boss().x);
    expect(monster(restored, THRONE)!.bossTelegraphs ?? []).toHaveLength(0);
    advance(sim, 270);
    expect(warnings()[0]).toMatchObject({ kind: 'line', width: 70, totalMs: 650 });
  });

  it('Foso electrificado 落向中心後輪替四次對角電擊', () => {
    const { sim, warnings, boss } = engage(9, THRONE);
    // 小怪可能在最後一輪前提供升級經驗。自動選卡讓攻擊計時繼續。
    sim.setAutoSelectSkills(true);
    expect(advance(sim, 2500)).toContainEqual(cast('Foso electrificado'));
    expect(warnings()[0]).toMatchObject({ kind: 'circle', radius: 140, totalMs: 1000 });
    const jump = advance(sim, 1000);
    expect(boss()).toMatchObject({ x: CENTER, y: CENTER });
    expect(shakes(jump)).toEqual([{ type: 'shake', durationMs: 220, magnitude: 5 }]);
    sim.moveStoryPlayer(CENTER + 300, CENTER + 300);
    advance(sim, 250);
    expect(warnings().map((warning) => warning.y).sort((a, b) => a - b)).toEqual([2176, 2944]);
    const first = advance(sim, 1100);
    expect(hits(first, THRONE)).toHaveLength(1);
    expect(shakes(first)).toEqual([{ type: 'shake', durationMs: 150, magnitude: 3 }]);
    const later = advance(sim, 4200);
    expect(shakes(later)).toHaveLength(3);
    expect(hits(later, THRONE)).toHaveLength(1);
  });

  it('Tormenta real 每 550 ms 取玩家的新位置，共七道落雷', () => {
    const { sim, warnings } = engage(2, THRONE);
    const start = advance(sim, 2500);
    expect(start).toContainEqual(cast('Tormenta real'));
    expect(warnings()).toHaveLength(0);
    advance(sim, 300);
    const first = warnings()[0];
    expect(first).toMatchObject({ kind: 'circle', radius: 75, totalMs: 900 });
    sim.moveStoryPlayer(CENTER + 180, CENTER - 160);
    advance(sim, 550);
    const next = warnings()[1];
    expect(next.x).toBeGreaterThan(CENTER + 165);
    expect(next.y).toBeLessThan(CENTER - 145);
    const impacts = advance(sim, 3650);
    expect(impacts.filter((event) => event.type === 'boss_area_fx' && event.style === 'thunder')).toHaveLength(7);
    expect(sounds([...start, ...impacts], 'ef_thunderstorm')).toHaveLength(2);
  });

  it('Furia del rey 的電圈保留缺口，移到電圈另一側才命中', () => {
    const { sim, warnings, boss } = engage(3, THRONE);
    expect(advance(sim, 2500)).toContainEqual(cast('Furia del rey'));
    expect(warnings()[0]).toMatchObject({ kind: 'circle', radius: 140, totalMs: 1000 });
    sim.moveStoryPlayer(CENTER, CENTER + 1300);
    const start = advance(sim, 1740);
    expect(shakes(start)).toEqual([
      { type: 'shake', durationMs: 220, magnitude: 5 }, { type: 'shake', durationMs: 200, magnitude: 4 },
    ]);
    const ring = boss().bossTraces?.[0].areas[0];
    if (ring?.kind !== 'ring' || ring.gapAngle === undefined) throw new Error('缺少電圈');
    expect(ring.gapWidth).toBe(0.9);
    const radius = ring.radius - 28;
    const along = (angle: number) => [CENTER + Math.cos(angle) * radius, CENTER + Math.sin(angle) * radius] as const;
    sim.moveStoryPlayer(...along(ring.gapAngle));
    expect(hits(advance(sim, 40), THRONE)).toHaveLength(0);
    sim.moveStoryPlayer(...along(ring.gapAngle + Math.PI));
    const hit = advance(sim, 40);
    expect(hits(hit, THRONE)).toHaveLength(1);
    expect(shakes(hit)).toEqual([{ type: 'shake', durationMs: 150, magnitude: 3 }]);
  });

  it('頭目死亡會取消仍在進行的直線衝鋒及後續預警', () => {
    const { sim, boss } = engage(1, THRONE, { hp: 1 });
    expect(advance(sim, 2500)).toContainEqual(cast('Estocadas del rey'));
    advance(sim, 700);
    for (let elapsed = 0; monster(sim, THRONE) && elapsed < 170; elapsed += 10) {
      sim.moveStoryPlayer(boss().x, boss().y);
      advance(sim, 10);
    }
    expect(monster(sim, THRONE)).toBeUndefined();
    expect(hits(advance(sim, 2200), THRONE)).toHaveLength(0);
  });
});

describe('Tier 3 哥布林真傷', () => {
  it('Carga goblin 五列中留一列缺口，命中造成 30% 最大 HP 真傷', () => {
    const { sim, warnings } = engage(1, LEADER, { tier3: true });
    expect(advance(sim, 2500)).toContainEqual(cast('Carga goblin'));
    expect(warnings()).toHaveLength(4);
    const first = warnings()[0];
    if (first.kind !== 'line') throw new Error('缺少追擊路徑');
    expect(first).toMatchObject({ radius: 1500, width: 120, tint: 'tier3' });
    const aim = followLine(first, 750);
    sim.moveStoryPlayer(aim.x, aim.y);
    const events = advance(sim, first.totalMs);
    expect(hits(events, LEADER)).toContainEqual(expect.objectContaining({ amount: Math.round(sim.getState().player.stats.maxHp * 0.3) }));
  });

  it('Rayos en cadena 以首個圓形為起點，依序預警圓形與連線', () => {
    const { sim, warnings } = engage(5, KING, { tier3: true });
    expect(advance(sim, 2500)).toContainEqual(cast('Rayos en cadena'));
    expect(warnings()[0]).toMatchObject({ kind: 'circle', radius: 95, tint: 'tier3', totalMs: 1200 });
    advance(sim, 350);
    expect(warnings()).toContainEqual(expect.objectContaining({ kind: 'line', radius: expect.closeTo(260), width: 54, tint: 'tier3' }));
    const hit = advance(sim, 850);
    expect(hits(hit, KING)).toContainEqual(expect.objectContaining({ amount: Math.round(sim.getState().player.stats.maxHp * 0.3) }));
    expect(shakes(hit)).toEqual([{ type: 'shake', durationMs: 200, magnitude: 3.9 }]);
  });

  it('Guardia real 在 1500 ms 與 2200 ms 依序結算兩組橫跨王座的線', () => {
    const { sim, warnings } = engage(1, THRONE, { tier3: true });
    expect(advance(sim, 2500)).toContainEqual(cast('Guardia real'));
    expect(warnings().map((warning) => warning.totalMs)).toEqual([1500, 1500, 2200, 2200]);
    expect(warnings().every((warning) => warning.kind === 'line' && warning.width === 110 && warning.radius > 1900)).toBe(true);
    const events = advance(sim, 2200);
    expect(hits(events, THRONE)).toContainEqual(expect.objectContaining({ amount: Math.round(sim.getState().player.stats.maxHp * 0.3) }));
    expect(hits(events, THRONE)).toHaveLength(1);
    expect(sounds(events, 'ef_bash')).toHaveLength(2);
  });
});

describe('哥布林王座時鐘、快照及逃走結算', { timeout: 20_000 }, () => {
  it('前兩輪可依血量提前退場，第二輪開放七招，最終輪才啟動 MVP 時鐘', () => {
    const init = config(3, 'goblin_throne');
    const first = restoreAt(init, THRONE, 179.95);
    expect(advance(first, 50)).toContainEqual(cast('battle.announcement.nowItSMyTurn'));
    expect(monster(first, THRONE)?.goblinThrone).toMatchObject({ round: 1, mode: 'landing', skillSlots: 6 });
    expect(first.toSnapshot(0).mvpUntil).toBeUndefined();
    advance(first, 1100);
    const flying = resume(first, init);
    expect(monster(flying, THRONE)?.bossElevation).toBeGreaterThan(0);
    const landing = advance(flying, 500);
    expect(shakes(landing)).toContainEqual({ type: 'shake', durationMs: 220, magnitude: 5 });
    expect(monster(flying, THRONE)?.goblinThrone).toMatchObject({ round: 1, mode: 'fight', skillSlots: 6 });

    const wounded = resume(flying, init, 75_000);
    expect(advance(wounded, 50)).toContainEqual(cast('battle.announcement.archersFire'));
    expect(monster(wounded, THRONE)?.goblinThrone).toMatchObject({ mode: 'retreat', skillSlots: 0 });
    advance(wounded, 1600);
    expect(monster(wounded, THRONE)).toMatchObject({ x: CENTER, y: 1728, goblinThrone: { mode: 'perch', skillSlots: 0 } });

    const second = restoreAt(init, THRONE, 359.95);
    expect(advance(second, 50)).toContainEqual(cast('battle.announcement.nowItSMyTurn'));
    expect(monster(second, THRONE)?.goblinThrone?.skillSlots).toBe(7);
    advance(second, 1600);
    const secondWounded = resume(second, init, 50_000);
    expect(advance(secondWounded, 50)).toContainEqual(cast('battle.announcement.archersFire'));

    const final = restoreAt(init, THRONE, 539.7);
    expect(advance(final, 50)).toContainEqual(cast('battle.announcement.playtimeIsOver'));
    expect(monster(final, THRONE)?.goblinThrone?.skillSlots).toBe(9);
    expect(final.toSnapshot(0).mvpUntil).toBeCloseTo(659.75);
  });

  it('前兩輪的 60 秒時限可在滿血時啟動退場', () => {
    const init = config(2, 'goblin_throne');
    const sim = restoreAt(init, THRONE, 179.95);
    advance(sim, 1650);
    const saved = sim.toSnapshot(0);
    const resumed = createBattleSimulator();
    resumed.fromSnapshot({ ...saved, time: 241.55 }, init);
    resumed.drainEvents();
    expect(advance(resumed, 50)).toContainEqual(cast('battle.announcement.archersFire'));
    expect(monster(resumed, THRONE)?.goblinThrone?.mode).toBe('retreat');
  });

  it('最終輪擊殺會清除王座階段及後續攻擊', () => {
    const init = config(2, 'goblin_throne');
    const sim = restoreAt(init, THRONE, 539.7);
    advance(sim, 1650);
    expect(monster(sim, THRONE)?.goblinThrone?.mode).toBe('fight');
    const lethal = resume(sim, init, 1);
    for (let elapsed = 0; monster(lethal, THRONE) && elapsed < 200; elapsed += 10) {
      const boss = monster(lethal, THRONE)!;
      lethal.moveStoryPlayer(boss.x, boss.y);
      advance(lethal, 10);
    }
    expect(monster(lethal, THRONE)).toBeUndefined();
    expect(hits(advance(lethal, 10_000), THRONE)).toHaveLength(0);
    expect(lethal.toSnapshot(0).bosses).toHaveLength(0);
  });

  it('讀檔後保留下一輪外圈箭雨時刻，命中可結算傷害', () => {
    const init = config(2, 'goblin_throne');
    const first = restoreAt(init, THRONE, 1);
    advance(first, 3000);
    const restored = resume(first, init);
    advance(restored, 3000);
    expect(monster(restored, THRONE)?.bossTelegraphs ?? []).toHaveLength(0);
    advance(restored, 50);
    const rays = monster(restored, THRONE)?.bossTelegraphs ?? [];
    const ray = rays.find((warning) => warning.kind === 'line');
    if (ray?.kind !== 'line') throw new Error('缺少外圈箭雨預警線');
    expect(ray).toMatchObject({ width: 130, totalMs: 1700 });
    const aim = followLine(ray, ray.radius / 2);
    restored.moveStoryPlayer(aim.x, aim.y);
    const hit = advance(restored, 1700);
    expect(hits(hit, THRONE)).toHaveLength(1);
    expect(hit).toContainEqual(expect.objectContaining({ type: 'boss_area_fx', style: 'arrows' }));
  });

  it('直接擊殺帶有逃走台詞的營地之王也會公告一次', () => {
    const { sim } = engage(2, KING, { hp: 1, distance: 55 });
    const events = advance(sim, 200);
    expect(events.filter((event) => event.type === 'announce' && event.key === 'battle.ui.nameLine')).toHaveLength(1);
    expect(events).toContainEqual(expect.objectContaining({ type: 'monster_die', defId: KING, tier: 'mvp' }));
    expect(sounds(events, 'goblin_king_die')).toHaveLength(0);
  });

  it('營地之王在 10% HP 逃走，保留擊殺、掉落與勝利結算', () => {
    const init = { ...config(2), rng: () => 0, isStory: false };
    const above = restoreAt(init, KING, 390, 10_001);
    expect(advance(above, 50).some((event) => event.type === 'monster_die')).toBe(false);
    const sim = restoreAt(init, KING, 390, 10_000);
    const events = advance(sim, 50);
    expect(events).toContainEqual(expect.objectContaining({ type: 'announce', key: 'battle.ui.nameLine' }));
    expect(events).toContainEqual(expect.objectContaining({ type: 'monster_die', defId: KING, tier: 'mvp' }));
    expect(sounds(events, 'goblin_king_die')).toHaveLength(0);
    expect(monster(sim, KING)).toBeUndefined();
    expect(sim.getState().pickups.some((pickup) => pickup.kind === 'gear')).toBe(true);
    const { elapsedMs, lootUntilMs } = sim.getState().wave;
    expect(lootUntilMs).toBe(elapsedMs + 15_000);
    expect(advance(sim, 14_950)).not.toContainEqual({ type: 'battle_end', victory: true });
    expect(advance(sim, 50)).toContainEqual({ type: 'battle_end', victory: true });
    expect(sim.getState().summary).toMatchObject({ victory: true, bossKills: 1, mvpsDefeated: [KING] });
  });
});
