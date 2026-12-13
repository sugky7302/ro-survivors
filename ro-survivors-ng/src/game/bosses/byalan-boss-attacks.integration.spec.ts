import { describe, expect, it } from 'vitest';
import { normalizeAccountStash } from '../inventory/account-stash';
import { createCharacter, DEFAULT_CHARACTER_LOOK } from '../characters/character.rules';
import { initialStats } from '../characters/character-growth.rules';
import { DEFAULT_DIFFICULTY } from '../difficulty/difficulty.catalog';

import { bossTreeSnapshotSchema } from './boss-tree-snapshot';
import { createBattleSimulator } from '../runtime/battle-simulator';
import type { BattleEvent } from '../events/battle-event';
import type { BattleInitConfig } from '../runtime/battle-init';
import type { BattleSimulator } from '../runtime/simulator';

const CENTER = 1500;
const IDLE = { moveX: 0, moveY: 0 };

function config(seed: number, overrides: Partial<BattleInitConfig> = {}): BattleInitConfig {
  const character = createCharacter(
    { name: 'Boss test', job: 'swordsman', slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats() },
    { id: 'byalan-boss-test', createdAt: 1, characters: [] },
  );
  return {
    character: { ...character, stats: { ...character.stats, vit: 140, str: 30 } },
    stash: normalizeAccountStash({}),
    stageId: 'prontera',
    difficulty: DEFAULT_DIFFICULTY,
    mapBounds: { width: 3600, height: 3600, spawnX: CENTER, spawnY: CENTER },
    seed,
    rng: () => 0.99,
    isStory: true,
    ...overrides,
  };
}

function setup(seed: number, defId: string, distance = 180, hp = 100_000, overrides?: Partial<BattleInitConfig>) {
  const sim = createBattleSimulator();
  sim.init(config(seed, overrides));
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

function cast(nameKey: string) {
  return expect.objectContaining({ type: 'boss_cast', nameKey });
}

function hits(events: readonly BattleEvent[], defId: string) {
  return events.filter((event) => event.type === 'damage' && event.isPlayerTarget && event.skillId === `mob_${defId}`);
}

function soundCount(events: readonly BattleEvent[], sound: string): number {
  return events.filter((event) => event.type === 'sfx' && event.sound === sound).length;
}

function shakes(events: readonly BattleEvent[]) {
  return events.filter((event) => event.type === 'shake');
}

function phaseFight(hp: number) {
  const sim = createBattleSimulator();
  const init = config(1);
  sim.init(init);
  sim.fromSnapshot({
    ...sim.toSnapshot(0),
    bosses: [{ id: 'kraken', x: CENTER + 950, y: CENTER, hp, maxHp: 10_000 }],
  }, init);
  sim.drainEvents();
  return { sim, init };
}

describe('Kraken 的血量階段', () => {
  it('血量仍高於 50% 時不進入階段', () => {
    expect(step(phaseFight(5001).sim, 50)).not.toContainEqual(cast('battle.announcement.furyOfTheDeep'));
  });

  it('血量剛好 50% 時立即召喚五隻，持續低於閘門也只施放一次', () => {
    const { sim } = phaseFight(5000);
    const first = step(sim, 50);
    expect(first).toContainEqual(cast('battle.announcement.furyOfTheDeep'));
    expect(first.filter((event) => event.type === 'monster_spawn' && event.defId === 'kraken_leg')).toHaveLength(5);
    expect(step(sim, 3200)).not.toContainEqual(cast('battle.announcement.furyOfTheDeep'));
  });

  it('從快照恢復低血量的 Kraken 時，不會再次召喚同一批五隻觸手', () => {
    const { sim, init } = phaseFight(5000);
    expect(step(sim, 50)).toContainEqual(cast('battle.announcement.furyOfTheDeep'));
    const saved = sim.toSnapshot(0);
    expect(saved.bosses).toMatchObject([{ id: 'kraken', bossPhase: 1 }]);
    const restored = createBattleSimulator();
    restored.fromSnapshot(saved, init);
    const before = sim.getState().monsters;
    const after = restored.getState().monsters;
    expect(after.find(({ defId }) => defId === 'kraken')).toMatchObject({ hp: 5000, maxHp: 10000 });
    const tentacles = after.filter(({ defId }) => defId === 'kraken_leg');
    expect(tentacles).toHaveLength(5);
    expect(tentacles.map(({ id }) => id)).toEqual(before.filter(({ defId }) => defId === 'kraken_leg').map(({ id }) => id));
    restored.drainEvents();
    const events = step(restored, 3200);
    expect(events).not.toContainEqual(cast('battle.announcement.furyOfTheDeep'));
    expect(events.some((event) => event.type === 'monster_spawn' && event.defId === 'kraken_leg')).toBe(false);
  });

  it('柏伊亞嵐島 720 秒時按排程生成 MVP Kraken', () => {
    const sim = createBattleSimulator();
    const init = config(1, { stageId: 'byalan', isStory: false });
    sim.init(init);
    sim.fromSnapshot({ ...sim.toSnapshot(0), time: 720, nextBoss: 3 }, init);
    const events = step(sim, 50);
    expect(events).toContainEqual(expect.objectContaining({ type: 'boss_announce', tier: 'mvp', defId: 'kraken' }));
    expect(sim.getState().monsters).toContainEqual(expect.objectContaining({
      defId: 'kraken', name: 'monster.kraken.name', tier: 'mvp', damage: 62, radius: 41,
    }));
  });
});

describe('Deviace 的招式', () => {
  it('Mordisco voraz 命中扇形區域，播放水聲且不震動', () => {
    const { sim, boss } = setup(2, 'deviace');
    expect(step(sim, 2500)).toContainEqual(cast('Mordisco voraz'));
    expect(boss()?.bossTelegraphs).toMatchObject([{ kind: 'cone', radius: 210, halfAngle: 0.5, totalMs: 750 }]);
    const impact = step(sim, 750);
    expect(hits(impact, 'deviace')).toHaveLength(1);
    expect(impact).toContainEqual({ type: 'sfx', sound: 'water_spray', volume: 0.4, limit: 3 });
    expect(shakes(impact)).toEqual([]);
  });

  it('Embestida abisal 每 900 ms 重新蓄力，三次衝鋒各播放一次水聲', () => {
    const { sim, boss } = setup(0, 'deviace', 440);
    expect(step(sim, 2500)).toContainEqual(cast('Embestida abisal'));
    expect(boss()?.bossTelegraphs).toMatchObject([{ kind: 'line', radius: 420, width: 80, totalMs: 800 }]);
    const first = step(sim, 800);
    expect(hits(first, 'deviace')).toHaveLength(1);
    const secondWindup = step(sim, 100);
    expect(boss()?.bossTelegraphs).toMatchObject([{ remainingMs: 800 }]);
    const wakes = [...secondWindup, ...step(sim, 1800)];
    expect(soundCount(wakes, 'water_spray')).toBe(3);
    expect(shakes(wakes)).toEqual([]);
  });

  it('Remolino 在 Deviace 原地預警 1400 ms，再命中圓內玩家', () => {
    const { sim, boss } = setup(3, 'deviace');
    expect(step(sim, 2500)).toContainEqual(cast('Remolino'));
    expect(boss()?.bossTelegraphs).toMatchObject([{ kind: 'circle', x: boss()?.x, y: boss()?.y, radius: 190, totalMs: 1400 }]);
    const impact = step(sim, 1400);
    expect(hits(impact, 'deviace')).toHaveLength(1);
    expect(soundCount(impact, 'water_spray')).toBe(1);
  });
});

describe('Strouf 的招式', () => {
  it('Coletazo 命中半徑 240 的扇形，播放水聲', () => {
    const { sim, boss } = setup(9, 'strouf');
    expect(step(sim, 2500)).toContainEqual(cast('Coletazo'));
    expect(boss()?.bossTelegraphs).toMatchObject([{ kind: 'cone', radius: 240, halfAngle: 0.65, totalMs: 900 }]);
    const impact = step(sim, 900);
    expect(hits(impact, 'strouf')).toHaveLength(1);
    expect(soundCount(impact, 'water_spray')).toBe(1);
  });

  it('Thunderstorm 分三次落雷，各有雷聲且不震動', () => {
    const { sim, boss } = setup(8, 'strouf');
    expect(step(sim, 2500)).toContainEqual(cast('Thunderstorm'));
    expect(boss()?.bossTelegraphs).toMatchObject([{ kind: 'circle', x: CENTER, y: CENTER, radius: 105, totalMs: 1100 }]);
    const first = step(sim, 1100);
    expect(hits(first, 'strouf')).toHaveLength(1);
    expect(first).toContainEqual({ type: 'sfx', sound: 'ef_thunderstorm', volume: 0.3, limit: 4 });
    const impacts = [...first, ...step(sim, 700)];
    expect(soundCount(impacts, 'ef_thunderstorm')).toBe(3);
    expect(shakes(impacts)).toEqual([]);
  });

  it('Thunderstorm 首段後擊殺 Strouf 會取消後續落雷，擊殺只結算一次', () => {
    const { sim, boss } = setup(8, 'strouf');
    expect(step(sim, 2500)).toContainEqual(cast('Thunderstorm'));
    expect(hits(step(sim, 1100), 'strouf')).toHaveLength(1);
    const id = boss()?.id;
    expect(id).toBeDefined();
    expect(sim.applyCheat({ kind: 'kill' })).toBeNull();
    const later = step(sim, 700);
    expect(hits(later, 'strouf')).toHaveLength(0);
    expect(soundCount(later, 'ef_thunderstorm')).toBe(0);
    expect(later.filter((event) => event.type === 'monster_die' && event.monsterId === id)).toHaveLength(1);
  });

  it('Marejada 每波三道扇形，三波各自震動一次', () => {
    const { sim, boss } = setup(7, 'strouf');
    expect(step(sim, 2500)).toContainEqual(cast('Marejada'));
    const warning = boss()?.bossTelegraphs?.[0];
    if (warning?.kind !== 'cone') throw new Error('缺少扇形預警');
    expect(warning).toMatchObject({ radius: 620, halfAngle: Math.PI / 6, totalMs: 1500 });
    expect(boss()?.bossTelegraphs).toHaveLength(3);
    sim.moveStoryPlayer(warning.x + Math.cos(warning.angle) * 220, warning.y + Math.sin(warning.angle) * 220);
    for (const count of [1, 0, 1]) {
      const wave = step(sim, 1500);
      expect(hits(wave, 'strouf')).toHaveLength(count);
      expect(soundCount(wave, 'waves')).toBe(1);
      expect(shakes(wave)).toEqual([{ type: 'shake', durationMs: 200, magnitude: 3 }]);
    }
  });

  it('¡Banco de peces! 召喚四隻 Phen', () => {
    const events = step(setup(0, 'strouf').sim, 2500);
    expect(events).toContainEqual(cast('¡Banco de peces!'));
    expect(events.filter((event) => event.type === 'monster_spawn' && event.defId === 'phen')).toHaveLength(4);
  });
});

describe('King Dramoh 的招式', () => {
  it('Pinzazo 以半徑 250 的扇形命中，播放水聲', () => {
    const { sim, boss } = setup(16, 'king_dramoh');
    expect(step(sim, 2500)).toContainEqual(cast('Pinzazo'));
    expect(boss()?.bossTelegraphs).toMatchObject([{ kind: 'cone', radius: 250, halfAngle: 0.6, totalMs: 950 }]);
    const impact = step(sim, 950);
    expect(hits(impact, 'king_dramoh')).toHaveLength(1);
    expect(soundCount(impact, 'water_spray')).toBe(1);
  });

  it('Carga del rey 蓄力後沿寬 100 的直線攻擊，再播放水聲', () => {
    const { sim, boss } = setup(40, 'king_dramoh', 420);
    expect(step(sim, 2500)).toContainEqual(cast('Carga del rey'));
    expect(boss()?.bossTelegraphs).toMatchObject([{ kind: 'line', radius: 500, width: 100, totalMs: 1000 }]);
    expect(hits(step(sim, 1000), 'king_dramoh')).toHaveLength(1);
    const wake = step(sim, 300);
    expect(soundCount(wake, 'water_spray')).toBe(1);
    expect(shakes(wake)).toEqual([]);
  });

  it('Burbujas 分六次依玩家位置生成圓形落點', () => {
    const { sim, boss } = setup(1, 'king_dramoh');
    expect(step(sim, 2500)).toContainEqual(cast('Burbujas'));
    expect(boss()?.bossTelegraphs).toMatchObject([{ kind: 'circle', x: CENTER, radius: 64, totalMs: 1050 }]);
    sim.moveStoryPlayer(CENTER + 320, CENTER);
    step(sim, 300);
    const second = boss()?.bossTelegraphs?.[1];
    expect(second).toBeDefined();
    expect(Math.hypot(second!.x - CENTER - 320, second!.y - CENTER)).toBeLessThanOrEqual(160);
    sim.moveStoryPlayer(CENTER, CENTER);
    const first = step(sim, 750);
    expect(hits(first, 'king_dramoh')).toHaveLength(1);
    expect(soundCount([...first, ...step(sim, 1500)], 'water_spray')).toBe(6);
  });

  it('Pinzas de hierro 在頭目中心預警，1500 ms 後命中', () => {
    const { sim, boss } = setup(9, 'king_dramoh');
    expect(step(sim, 2500)).toContainEqual(cast('Pinzas de hierro'));
    expect(boss()?.bossTelegraphs).toMatchObject([{ kind: 'circle', x: boss()?.x, y: boss()?.y, radius: 215, totalMs: 1500 }]);
    expect(hits(step(sim, 1450), 'king_dramoh')).toHaveLength(0);
    const impact = step(sim, 50);
    expect(hits(impact, 'king_dramoh')).toHaveLength(1);
    expect(soundCount(impact, 'water_spray')).toBe(1);
  });

  it('¡Mis súbditos! 召喚四隻 Vadon', () => {
    const events = step(setup(2, 'king_dramoh').sim, 2500);
    expect(events).toContainEqual(cast('¡Mis súbditos!'));
    expect(events.filter((event) => event.type === 'monster_spawn' && event.defId === 'vadon')).toHaveLength(4);
  });
});

describe('Kraken 的常規招式', () => {
  it('Hileras de tentáculos 依序落下六排，每次施放只造成一次傷害', () => {
    const { sim, boss } = setup(19, 'kraken', 430);
    expect(step(sim, 2500)).toContainEqual(cast('Hileras de tentáculos'));
    expect(boss()?.bossTelegraphs).toHaveLength(3);
    const firstWarning = boss()?.bossTelegraphs?.[1];
    expect(firstWarning).toMatchObject({ kind: 'circle', radius: 52, totalMs: 900 });
    sim.moveStoryPlayer(firstWarning!.x, firstWarning!.y);
    const first = step(sim, 900);
    expect(hits(first, 'kraken')).toHaveLength(1);
    const next = boss()?.bossTelegraphs?.find((warning) => warning.remainingMs === 180);
    expect(next).toBeDefined();
    sim.moveStoryPlayer(next!.x, next!.y);
    const remaining = step(sim, 900);
    expect(hits(remaining, 'kraken')).toHaveLength(0);
    expect(soundCount([...first, ...remaining], 'water_spray')).toBe(6);
    expect([...first, ...remaining].filter(event => event.type === 'fx' && event.groundSprite)).toHaveLength(18);
  });

  it('Latigazo cruzado 以固定中心依序預警兩條相差 90 度的水浪', () => {
    const { sim, boss } = setup(54, 'kraken');
    expect(step(sim, 2500)).toContainEqual(cast('Latigazo cruzado'));
    const first = boss()?.bossTelegraphs?.[0];
    if (first?.kind !== 'line') throw new Error('缺少直線預警');
    expect(first).toMatchObject({ radius: 760, width: 90, totalMs: 1100 });
    step(sim, 700);
    const second = boss()?.bossTelegraphs?.[1];
    if (second?.kind !== 'line') throw new Error('缺少第二條直線預警');
    expect(second.angle - first.angle).toBeCloseTo(Math.PI / 2);
    expect(second.x + Math.cos(second.angle) * 380).toBeCloseTo(CENTER);
    expect(second.y + Math.sin(second.angle) * 380).toBeCloseTo(CENTER);
    for (const ms of [400, 700]) {
      const impact = step(sim, ms);
      expect(hits(impact, 'kraken')).toHaveLength(1);
      expect(impact).toContainEqual({ type: 'sfx', sound: 'waves', volume: 0.4, limit: 2 });
      expect(shakes(impact)).toEqual([{ type: 'shake', durationMs: 250, magnitude: 4 }]);
      expect(impact.filter(event => event.type === 'fx' && event.groundSprite)).toHaveLength(5);
    }
  });

  it('Nube de tinta 落地後產生墨霧，每 500 ms 傷害區內玩家', () => {
    const { sim, boss } = setup(7, 'kraken');
    expect(step(sim, 2500)).toContainEqual(cast('Nube de tinta'));
    expect(boss()?.bossTelegraphs).toMatchObject([{ kind: 'circle', radius: 80, totalMs: 1000 }]);
    const first = step(sim, 1000);
    expect(hits(first, 'kraken')).toHaveLength(1);
    expect(boss()?.bossZones).toMatchObject([{ style: 'ink', radius: 80, totalMs: 6000 }]);
    const beforeTick = step(sim, 450);
    const tick = step(sim, 50);
    expect(hits(tick, 'kraken')).toHaveLength(1);
    const rest = step(sim, 550);
    expect(boss()?.bossZones).toHaveLength(4);
    expect(soundCount([...first, ...beforeTick, ...tick, ...rest], 'water_spray')).toBe(1);
  });

  it('Abrazo del Kraken 外環先保留安全區，再以內圈水浪命中中心並震動', () => {
    const { sim, boss } = setup(39, 'kraken');
    expect(step(sim, 2500)).toContainEqual(cast('Abrazo del Kraken'));
    expect(boss()?.bossTelegraphs).toMatchObject([{
      kind: 'ring', x: CENTER, y: CENTER, innerRadius: 95, radius: 230, totalMs: 1300,
    }]);
    const outer = step(sim, 1300);
    expect(hits(outer, 'kraken')).toHaveLength(0);
    expect(outer).toContainEqual({ type: 'sfx', sound: 'water_spray', volume: 0.45, limit: 3 });
    expect(shakes(outer)).toEqual([]);
    expect(outer.filter(event => event.type === 'fx' && event.groundSprite)).toHaveLength(10);
    expect(boss()?.bossTelegraphs).toMatchObject([{ kind: 'circle', x: CENTER, y: CENTER, radius: 95, totalMs: 900 }]);
    const inner = step(sim, 900);
    expect(hits(inner, 'kraken')).toHaveLength(1);
    expect(shakes(inner)).toEqual([{ type: 'shake', durationMs: 300, magnitude: 5 }]);
    expect(inner).toContainEqual(expect.objectContaining({ type: 'fx', x: CENTER, y: CENTER,
      fx: 'fx_hydra_atk', groundSprite: { scale: 95 / 40, playbackRate: 2.2,
        str: { id: 'str_waterhit', scale: 95 / 70 } } }));
  });

  it.each([false, true])('外圈讀檔沿用原中心，內圈讀檔不重播觸手。舊版快照 %s', (legacy) => {
    const { sim } = setup(39, 'kraken');
    expect(step(sim, 2500)).toContainEqual(cast('Abrazo del Kraken'));
    sim.moveStoryPlayer(CENTER + 300, CENTER);
    step(sim, 500);
    const saved = sim.toSnapshot(0);
    const tree = bossTreeSnapshotSchema.parse(saved.bosses[0]['bossTree']);
    const outer = tree.queue[0]!;
    if (outer.type !== 'impact') throw new Error('缺少海怪外圈。');
    expect(outer.continuation).toMatchObject({ programId: 'inner-wave', nodeId: 'outer' });
    // 舊版外圈僅靠預警區域保留鎖定位置，沒有動作樹的接續資料。
    if (legacy) delete outer.continuation;
    const restored = createBattleSimulator();
    restored.fromSnapshot({ ...saved, bosses: [{ ...saved.bosses[0], bossTree: tree }] }, config(39));
    restored.drainEvents();
    const effects = step(restored, 800);
    expect(effects.filter((event) => event.type === 'fx' && event.groundSprite)).toHaveLength(10);
    expect(hits(effects, 'kraken')).toEqual([]);
    const kraken = restored.getState().monsters.find((monster) => monster.defId === 'kraken');
    expect(kraken?.bossTelegraphs).toMatchObject([{ x: CENTER, y: CENTER, kind: 'circle', radius: 95 }]);

    restored.moveStoryPlayer(CENTER, CENTER);
    step(restored, 300);
    const inner = createBattleSimulator();
    inner.fromSnapshot(restored.toSnapshot(0), config(39));
    inner.drainEvents();
    expect(hits(step(inner, 550), 'kraken')).toEqual([]);
    const end = step(inner, 50);
    expect(hits(end, 'kraken')).toHaveLength(1);
    expect(end.filter((event) => event.type === 'fx' && event.groundSprite)).toHaveLength(1);
    expect(shakes(end)).toEqual([{ type: 'shake', durationMs: 300, magnitude: 5 }]);
  });

  it('Vórtice del abismo 向中心拉動，範圍外、中心 20 內與到期後不拉動', () => {
    const { sim, boss } = setup(16, 'kraken', 650);
    expect(step(sim, 2500)).toContainEqual(cast('Vórtice del abismo'));
    const x = boss()!.x;
    const y = boss()!.y;
    expect(boss()?.bossZones).toMatchObject([{ x, y, radius: 650, style: 'vortex', totalMs: 3200 }]);
    expect(boss()?.bossTelegraphs).toMatchObject([{ kind: 'circle', radius: 230, totalMs: 3200 }]);
    sim.moveStoryPlayer(x - 300, y + 120);
    expect(hits(step(sim, 100), 'kraken')).toHaveLength(0);
    expect(sim.getState().player.x).toBeGreaterThan(x - 300);
    expect(sim.getState().player.y).toBeLessThan(y + 120);
    sim.moveStoryPlayer(x - 651, y);
    step(sim, 100);
    expect(sim.getState().player).toMatchObject({ x: x - 651, y });
    sim.moveStoryPlayer(x - 10, y);
    step(sim, 100);
    expect(sim.getState().player).toMatchObject({ x: x - 10, y });
    const blast = step(sim, 2900);
    expect(hits(blast, 'kraken')).toHaveLength(1);
    expect(blast).toContainEqual({ type: 'sfx', sound: 'waves', volume: 0.5, limit: 2 });
    expect(shakes(blast)).toEqual([{ type: 'shake', durationMs: 350, magnitude: 5 }]);
    expect(boss()?.bossZones).toEqual([]);
    sim.moveStoryPlayer(x - 300, y);
    step(sim, 50);
    expect(sim.getState().player).toMatchObject({ x: x - 300, y });
  });

  it('Kraken 死亡後停止渦流的拉動，取消最後的爆發', () => {
    const { sim, boss } = setup(16, 'kraken', 650, 1);
    expect(step(sim, 2500)).toContainEqual(cast('Vórtice del abismo'));
    const x = boss()!.x;
    const y = boss()!.y;
    sim.moveStoryPlayer(x + 5, y);
    expect(step(sim, 100)).toContainEqual(expect.objectContaining({ type: 'monster_die', defId: 'kraken' }));
    sim.moveStoryPlayer(x - 300, y);
    const canceled = step(sim, 3200);
    expect(sim.getState().player).toMatchObject({ x: x - 300, y });
    expect(soundCount(canceled, 'waves')).toBe(0);
    expect(hits(canceled, 'kraken')).toHaveLength(0);
  });

  it('¡Tentáculos del Kraken! 常規召喚三隻觸手', () => {
    const events = step(setup(1, 'kraken').sim, 2500);
    expect(events).toContainEqual(cast('¡Tentáculos del Kraken!'));
    expect(events.filter((event) => event.type === 'monster_spawn' && event.defId === 'kraken_leg')).toHaveLength(3);
  });
});
