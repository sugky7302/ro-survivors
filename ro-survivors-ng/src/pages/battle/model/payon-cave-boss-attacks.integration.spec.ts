import { describe, expect, it } from 'vitest';
import { normalizeAccountStash } from '@entities/account-stash';
import { createCharacter, DEFAULT_CHARACTER_LOOK, initialStats } from '@entities/character';
import { DEFAULT_DIFFICULTY } from '@entities/difficulty';

import { createBattleSimulator } from './simulation/battle-simulator';
import { BossAttackController } from './bosses/controller';
import { createRuntimeMonster } from './spawning/wave-spawner';
import type { BattleEvent, BattleInitConfig, BattleSimulator } from './battle-state';
import { skillAtomSnapshotSchema } from './skills/skill-atom-snapshot';

const CENTER = 1500;
const IDLE = { moveX: 0, moveY: 0 };
const MAP = { width: 3600, height: 3600, spawnX: CENTER, spawnY: CENTER };

function config(seed: number, stageId: BattleInitConfig['stageId'] = 'prontera'): BattleInitConfig {
  const character = createCharacter(
    { name: 'Boss test', job: 'swordsman', slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats() },
    { id: 'payon-cave-test', createdAt: 1, characters: [] },
  );
  return {
    character: { ...character, stats: { ...character.stats, vit: 150, str: 30 } },
    stash: normalizeAccountStash({}),
    stageId,
    difficulty: DEFAULT_DIFFICULTY,
    mapBounds: MAP,
    seed,
    rng: () => 0.99,
    isStory: true,
    // 只驗證頭目招式與鐘罩階段：固定不啟用 mixPool，避免環境生成影響時間軸。
    stageMixPoolRules: false,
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

function moonPhase(hp = 660_000, bossPhase = 0, stageId?: BattleInitConfig['stageId']) {
  const sim = createBattleSimulator();
  const base = config(2, stageId);
  const init = { ...base, character: { ...base.character, stats: { ...base.character.stats, vit: 800 } } };
  sim.init(init);
  sim.fromSnapshot({
    ...sim.toSnapshot(0),
    expNext: 1_000_000_000,
    bosses: [{ id: 'moonlight', x: CENTER + 400, y: CENTER, hp, maxHp: 1_000_000, bossPhase }],
  }, init);
  sim.drainEvents();
  return { sim, init };
}

describe('Moonlight Flower 月之鐘', () => {
  it('場地版 HP 降至 66% 時施放月之鐘，9 秒後響起', () => {
    const { sim } = moonPhase();
    expect(step(sim, 50)).toContainEqual(cast('battle.announcement.moonBell'));
    expect(step(sim, 8950)).not.toContainEqual(expect.objectContaining({ type: 'sfx', sound: 'bell_toll' }));
    expect(step(sim, 50)).toContainEqual({ type: 'sfx', sound: 'bell_toll', volume: 0.9, limit: 2 });
  });
});

/** 建立指定版本的斐揚頭目場景，預設使用新局規則。 */
function encounter(
  seed: number, defId: string, distance = 410, hp = 100_000,
  options: Pick<BattleInitConfig, 'bossTreeRules'> = {},
) {
  const init = { ...config(seed), ...options };
  const sim = createBattleSimulator();
  sim.init(init);
  const id = sim.spawnTestMonster({ defId, x: CENTER + distance, y: CENTER, hp });
  if (id === null) throw new Error(defId);
  sim.drainEvents();
  const boss = () => sim.getState().monsters.find((monster) => monster.id === id);
  return { sim, init, boss, warnings: () => boss()?.bossTelegraphs ?? [] };
}

function hits(events: readonly BattleEvent[], defId: string) {
  return events.filter((event) => event.type === 'damage' && event.isPlayerTarget && event.skillId === 'mob_' + defId);
}

function sounds(events: readonly BattleEvent[], sound: string) {
  return events.filter((event) => event.type === 'sfx' && event.sound === sound);
}

function quakes(events: readonly BattleEvent[]) {
  return events.filter((event) => event.type === 'shake');
}

function moonlight(sim: BattleSimulator) {
  return sim.getState().monsters.find((monster) => monster.defId === 'moonlight')!;
}

/** 當測試調整個別首領 HP 時，同步更新精確戰況及舊存檔欄位。 */
function restore(sim: BattleSimulator, init: BattleInitConfig, hpById: Record<string, number> = {}) {
  const saved = sim.toSnapshot(0);
  const resumed = createBattleSimulator();
  const atoms = skillAtomSnapshotSchema.safeParse(saved.skillAtomState);
  const skillAtomState = atoms.success ? {
    ...atoms.data,
    monsters: atoms.data.monsters.map((m) => m.defId in hpById ? { ...m, hp: hpById[m.defId]! } : m),
  } : saved.skillAtomState;
  resumed.fromSnapshot({
    ...saved, skillAtomState, bosses: saved.bosses.map((boss) =>
      typeof boss['id'] === 'string' && boss['id'] in hpById ? { ...boss, hp: hpById[boss['id']] } : boss),
  }, init);
  resumed.drainEvents();
  return resumed;
}

describe('斐揚洞穴的圓形和扇形招式', () => {
  it.each([
    { id: 'skeleton_general', seed: 16, name: 'Tajo del general', kind: 'cone', radius: 240, ms: 900, count: 1, spread: 0, sound: '', shakeMs: 0, amplitude: 0 },
    { id: 'cat_o_nine_tail', seed: 16, name: 'Zarpazos', kind: 'cone', radius: 220, ms: 700, count: 2, spread: 550, sound: 'ef_firehit', shakeMs: 200, amplitude: 3 },
    { id: 'cat_o_nine_tail', seed: 9, name: 'Nueve colas', kind: 'circle', radius: 220, ms: 1400, count: 1, spread: 0, sound: 'ef_firehit', shakeMs: 250, amplitude: 6 },
    { id: 'hyegun', seed: 1, name: 'Abrazo de la muerte', kind: 'circle', radius: 190, ms: 1300, count: 1, spread: 0, sound: 'ef_soulstrike', shakeMs: 0, amplitude: 0 },
    { id: 'moonlight', seed: 39, name: 'Abanico de llamas', kind: 'cone', radius: 280, ms: 1000, count: 1, spread: 0, sound: 'ef_firehit', shakeMs: 200, amplitude: 3 },
    { id: 'moonlight', seed: 16, name: 'Luna de fuego', kind: 'circle', radius: 250, ms: 1600, count: 1, spread: 0, sound: 'ef_firehit', shakeMs: 250, amplitude: 6 },
  ])('$name 在預警結束時命中並觸發原作音效', ({ id, seed, name, kind, radius, ms, count, spread, sound, shakeMs, amplitude }) => {
    const { sim, warnings } = encounter(seed, id);
    expect(step(sim, 2500)).toContainEqual(cast(name));
    expect(warnings()[0]).toMatchObject({ kind, radius, totalMs: ms });
    expect(hits(step(sim, ms - 50), id)).toHaveLength(0);
    const impact = step(sim, 50 + spread);
    expect(hits(impact, id)).toHaveLength(count);
    if (sound) expect(sounds(impact, sound)).toHaveLength(count);
    expect(quakes(impact)).toEqual(Array.from({ length: shakeMs ? count : 0 }, () => (
      { type: 'shake', durationMs: shakeMs, magnitude: amplitude }
    )));
  });

  it('¡Arqueros, disparad! 每 200 ms 建立預警，七次命中都觸發塵土震動', () => {
    const { sim, warnings } = encounter(1, 'skeleton_general');
    expect(step(sim, 2500)).toContainEqual(cast('¡Arqueros, disparad!'));
    expect(warnings()[0]).toMatchObject({ kind: 'circle', radius: 60, x: CENTER, totalMs: 1100 });
    step(sim, 200);
    expect(warnings()).toHaveLength(2);
    const events = step(sim, 2100);
    expect(hits(events, 'skeleton_general').length).toBeGreaterThan(0);
    expect(sounds(events, 'hammerfall')).toHaveLength(7);
    expect(quakes(events)).toEqual(Array.from({ length: 7 }, () => ({ type: 'shake', durationMs: 200, magnitude: 3.5 })));
  });

  it('Talismanes 每 350 ms 建立預警，五次落點都播放黑煙音效', () => {
    const { sim, warnings } = encounter(40, 'hyegun');
    expect(step(sim, 2500)).toContainEqual(cast('Talismanes'));
    expect(warnings()[0]).toMatchObject({ kind: 'circle', radius: 66, totalMs: 1000 });
    step(sim, 350);
    expect(warnings()).toHaveLength(2);
    const impact = step(sim, 2050);
    expect(hits(impact, 'hyegun').length).toBeGreaterThan(0);
    expect(sounds(impact, 'ef_soulstrike')).toHaveLength(5);
    expect(quakes(impact)).toHaveLength(0);
  });
});

describe('斐揚洞穴的位移招式', () => {
  it('¡A la carga! 先命中直線區域，然後沿線衝鋒 500', () => {
    const { sim, boss, warnings } = encounter(40, 'skeleton_general');
    expect(step(sim, 2500)).toContainEqual(cast('¡A la carga!'));
    const line = warnings()[0];
    expect(line).toMatchObject({ kind: 'line', width: 90, radius: 500, totalMs: 1000 });
    expect(hits(step(sim, 1000), 'skeleton_general')).toHaveLength(1);
    const movement = step(sim, 280);
    expect(boss()!.x).toBeCloseTo(line.x - 500);
    expect(quakes(movement)).toEqual([{ type: 'shake', durationMs: 200, magnitude: 3.125 }]);
  });

  it('Saltos del vampiro 的四次跳躍各重新鎖定落點', () => {
    const { sim, boss, warnings } = encounter(16, 'hyegun');
    expect(step(sim, 2500)).toContainEqual(cast('Saltos del vampiro'));
    const landings = [
      { x: CENTER, y: CENTER }, { x: CENTER, y: CENTER + 170 },
      { x: CENTER, y: CENTER - 170 }, { x: CENTER + 170, y: CENTER },
    ];
    for (const [index, landing] of landings.entries()) {
      if (index > 0) {
        sim.moveStoryPlayer(landing.x, landing.y);
        step(sim, 50);
      }
      expect(warnings()[0]).toMatchObject({ ...landing, radius: 80, totalMs: 850 });
      const impact = step(sim, 850);
      expect(boss()!).toMatchObject(landing);
      expect(sounds(impact, 'ef_soulstrike')).toHaveLength(1);
      expect(hits(impact, 'hyegun')).toHaveLength(1);
    }
  });

  it.each([
    { version: 4, restoredWarnings: 0 },
    { version: 5, restoredWarnings: 0 },
    { version: 6, restoredWarnings: 1 },
  ] as const)('Gran salto 依場次版本 $version 還原途中快照', ({ version, restoredWarnings }) => {
    const { sim, init, boss, warnings } = encounter(9, 'hyegun', undefined, undefined, { bossTreeRules: version });
    expect(step(sim, 2500)).toContainEqual(cast('Gran salto'));
    expect(warnings()[0]).toMatchObject({ kind: 'circle', x: CENTER, radius: 110, totalMs: 1200 });
    step(sim, 1000);
    expect(boss()?.bossElevation).toBeGreaterThan(0);
    const resumed = restore(sim, init);
    const restoredBoss = resumed.getState().monsters.find((monster) => monster.defId === 'hyegun')!;
    expect(restoredBoss.x).toBeCloseTo(boss()!.x);
    expect(restoredBoss.y).toBeCloseTo(boss()!.y);
    expect(restoredBoss.bossElevation ?? 0).toBeCloseTo(restoredWarnings ? boss()!.bossElevation! : 0);
    expect(restoredBoss.bossTelegraphs ?? []).toHaveLength(restoredWarnings);
    const afterResume = step(resumed, 200);
    expect(sounds(afterResume, 'ef_soulstrike')).toHaveLength(restoredWarnings);
    expect(hits(afterResume, 'hyegun')).toHaveLength(restoredWarnings);
    expect(hits(step(sim, 200), 'hyegun')).toHaveLength(1);
    expect(boss()!.x).toBeCloseTo(CENTER);
  });

  it.each([
    { id: 'cat_o_nine_tail', seed: 1, name: 'Paso de zorro', radius: 150, ms: 1000, count: 1, amplitude: 5 },
    { id: 'moonlight', seed: 54, name: 'Paso de la luna', radius: 160, ms: 1050, count: 1, amplitude: 5.2 },
    { id: 'moonlight', seed: 7, name: 'Danza lunar', radius: 130, ms: 900, count: 3, amplitude: 4.6 },
  ])('$name 淡出後傳送到玩家附近並從新位置攻擊', ({ id, seed, name, radius, ms, count, amplitude }) => {
    const { sim, boss, warnings } = encounter(seed, id);
    expect(step(sim, 2500)).toContainEqual(cast(name));
    sim.moveStoryPlayer(CENTER, CENTER + 200);
    step(sim, 300);
    expect(warnings()).toHaveLength(0);
    expect(boss()!.bossOpacity).toBeLessThan(0.1);
    step(sim, 20);
    expect(warnings()[0]).toMatchObject({ kind: 'circle', x: boss()!.x, y: boss()!.y, radius, totalMs: ms });
    const distance = Math.hypot(boss()!.x - CENTER, boss()!.y - CENTER - 200);
    expect(distance).toBeGreaterThanOrEqual(55);
    expect(distance).toBeLessThanOrEqual(85);

    const impacts = step(sim, ms + (count - 1) * 1100);
    expect(sounds(impacts, 'ef_firehit')).toHaveLength(count);
    expect(hits(impacts, id)).toHaveLength(count);
    expect(quakes(impacts)).toEqual(Array.from({ length: count }, () => (
      { type: 'shake', durationMs: 250, magnitude: amplitude }
    )));
  });

  it('四段跳途中死亡會撤銷後續落點', () => {
    const { sim, boss, warnings } = encounter(16, 'hyegun', 460, 1);
    expect(step(sim, 2500)).toContainEqual(cast('Saltos del vampiro'));
    step(sim, 640);
    expect(boss()?.bossElevation).toBeGreaterThan(0);
    const after: BattleEvent[] = [];
    for (let elapsed = 0; boss() && elapsed < 180; elapsed += 10) {
      sim.moveStoryPlayer(boss()!.x, boss()!.y);
      after.push(...step(sim, 10));
    }
    expect(boss()).toBeUndefined();
    expect(warnings()).toHaveLength(0);
    expect(sounds([...after, ...step(sim, 4000)], 'ef_soulstrike')).toHaveLength(0);
  });
});

describe('狐火與召喚', () => {
  it.each([
    { id: 'cat_o_nine_tail', seed: 40, name: 'Fuego de zorro', radius: 60, ms: 1050, count: 6, spacing: 250, fireMs: 2000, amplitude: 3.2 },
    { id: 'moonlight', seed: 19, name: 'Fuego fatuo', radius: 66, ms: 1100, count: 7, spacing: 240, fireMs: 2500, amplitude: 3.32 },
  ])('$name 分段落下火球，在首個落點震動並留下火區', ({ id, seed, name, radius, ms, count, spacing, fireMs, amplitude }) => {
    const { sim, boss, warnings } = encounter(seed, id);
    expect(step(sim, 2500)).toContainEqual(cast(name));
    expect(warnings()[0]).toMatchObject({ kind: 'circle', x: CENTER, y: CENTER, radius, totalMs: ms });
    const flight = step(sim, ms - 520);
    expect(flight).toContainEqual(expect.objectContaining({ type: 'boss_ember', targetX: CENTER, targetY: CENTER, durationMs: 520 }));
    const first = step(sim, 520);
    expect(hits(first, id)).toHaveLength(1);
    expect(boss()!.bossZones?.[0]).toMatchObject({ style: 'fire', totalMs: fireMs });
    expect(boss()!.bossZones?.[0].radius).toBeCloseTo(radius * 0.8);
    sim.moveStoryPlayer(CENTER, CENTER + 500);
    const impacts = [...flight, ...first, ...step(sim, (count - 1) * spacing)];
    expect(impacts.filter((event) => event.type === 'boss_ember')).toHaveLength(count);
    expect(boss()!.bossZones).toHaveLength(count);
    expect(sounds(impacts, 'ef_firehit')).toHaveLength(1);
    expect(quakes(impacts)).toEqual([{ type: 'shake', durationMs: 250, magnitude: expect.closeTo(amplitude) }]);
  });

  it.each([
    { id: 'skeleton_general', seed: 9, name: '¡A formar!', minion: 'skel_soldier', count: 3 },
    { id: 'skeleton_general', seed: 2, name: '¡Arqueros, a mí!', minion: 'skel_archer', count: 2 },
    { id: 'cat_o_nine_tail', seed: 2, name: '¡Hermanas!', minion: 'nine_tail', count: 3 },
    { id: 'hyegun', seed: 2, name: '¡Despertad!', minion: 'bon_gun', count: 4 },
    { id: 'moonlight', seed: 1, name: 'Las nueve colas', minion: 'nine_tail', count: 3 },
  ])('$name 仍召喚 $count 隻 $minion', ({ id, seed, name, minion, count }) => {
    const { sim } = encounter(seed, id);
    const events = step(sim, 2500);
    expect(events).toContainEqual(cast(name));
    expect(events.filter((event) => event.type === 'monster_spawn' && event.defId === minion)).toHaveLength(count);
  });
});

describe('Moonlight Flower 鐘罩階段與快照', () => {
  it('鐘外承受 999 真傷，躲在未封印的鐘底下可避開傷害', () => {
    const outside = moonPhase().sim;
    expect(hits(step(outside, 9050), 'moonlight')).toContainEqual(expect.objectContaining({ amount: 999 }));

    const inside = moonPhase().sim;
    step(inside, 50);
    const bell = moonlight(inside).moonBell!;
    expect(bell).toMatchObject({ radius: 150, sealed: false, remainingMs: 9000 });
    expect(Math.hypot(bell.x - CENTER, bell.y - CENTER)).toBeGreaterThanOrEqual(380);
    inside.moveStoryPlayer(bell.x + 145, bell.y);
    const events = step(inside, 9000);
    expect(hits(events, 'moonlight')).toHaveLength(0);
    expect(sounds(events, 'bell_ding')).toHaveLength(4);
    expect(quakes(events)).toContainEqual({ type: 'shake', durationMs: 700, magnitude: 10 });
    expect(moonlight(inside)).toMatchObject({ x: bell.x, y: bell.y + 30, moonBell: { tolled: true } });
  });

  it('場地版低於兩道血量門檻時先結算月之鐘，下一拍才施放封印之鐘', () => {
    const { sim } = moonPhase(320_000);
    expect(step(sim, 50)).toContainEqual(cast('battle.announcement.moonBell'));
    const bell = moonlight(sim).moonBell!;
    sim.moveStoryPlayer(bell.x, bell.y);
    expect(step(sim, 8950)).not.toContainEqual(cast('battle.announcement.sealedBell'));
    expect(step(sim, 100)).toContainEqual(cast('battle.announcement.sealedBell'));
    expect(moonlight(sim).moonBell).toMatchObject({ sealed: true, totalMs: 23_000 });
  });

  it('封印守衛在 600 ms 後登場，讀檔後擊殺同一隻守衛可解除封印', () => {
    const { sim, init } = moonPhase(330_000, 1);
    expect(step(sim, 50)).toContainEqual(cast('battle.announcement.sealedBell'));
    const bell = moonlight(sim).moonBell!;
    expect(step(sim, 550).some((event) => event.type === 'monster_spawn' && event.defId === 'cat_o_nine_tail')).toBe(false);
    const beforeSpawn = restore(sim, init);
    const spawn = step(beforeSpawn, 50);
    expect(spawn).toContainEqual(expect.objectContaining({ type: 'monster_spawn', defId: 'cat_o_nine_tail' }));
    const guardian = beforeSpawn.getState().monsters.find((monster) => monster.defId === 'cat_o_nine_tail')!;
    expect(guardian.maxHp).toBe(166_250); // 175 000 基礎 HP × 一般戰鬥的 0.95 倍率。

    const restored = restore(beforeSpawn, init, { cat_o_nine_tail: 1 });
    expect(moonlight(restored).moonBell).toMatchObject({ sealed: true, x: bell.x, y: bell.y, remainingMs: 22_400 });
    expect(step(restored, 50)).not.toContainEqual(cast('battle.announcement.sealedBell'));
    restored.moveStoryPlayer(guardian.x, guardian.y);
    expect(step(restored, 300)).toContainEqual({
      type: 'announce', key: 'battle.announcement.theBellIsOpenGetUnderIt',
    });
    expect(moonlight(restored).moonBell?.sealed).toBe(false);
    restored.moveStoryPlayer(bell.x, bell.y);
    const impact = step(restored, 22_050);
    expect(sounds(impact, 'bell_toll')).toHaveLength(1);
    expect(hits(impact, 'moonlight')).toHaveLength(0);
    expect(restored.toSnapshot(0).bosses.find((boss) => boss['id'] === 'moonlight')?.['bossPhase']).toBe(2);
  });

  it('守衛逾期後即使死亡，躲在鐘下仍承受真傷', () => {
    const { sim, init } = moonPhase(330_000, 1);
    step(sim, 50);
    const bell = moonlight(sim).moonBell!;
    const waiting: BattleEvent[] = [];
    for (let index = 0; index < 20; index++) {
      sim.moveStoryPlayer(index % 2 === 0 ? 450 : 3150, 450);
      waiting.push(...step(sim, 1000));
    }
    waiting.push(...step(sim, 650));
    expect(waiting).toContainEqual({ type: 'announce', key: 'battle.announcement.tooLateTheBellStaysSealed' });
    const restored = restore(sim, init, { cat_o_nine_tail: 1 });
    const guardian = restored.getState().monsters.find((monster) => monster.defId === 'cat_o_nine_tail')!;
    restored.moveStoryPlayer(guardian.x, guardian.y);
    step(restored, 300);
    expect(restored.getState().monsters.some((monster) => monster.defId === 'cat_o_nine_tail')).toBe(false);
    expect(moonlight(restored).moonBell?.sealed).toBe(true);
    restored.moveStoryPlayer(bell.x, bell.y);
    expect(hits(step(restored, 2050), 'moonlight')).toContainEqual(expect.objectContaining({ amount: 999 }));
  });

  it('鐘罩隱身期間暫停中毒、出血和燃燒，也無法被普攻鎖定', () => {
    const sim = createBattleSimulator();
    sim.init(config(2));
    sim.spawnTestMonster({
      defId: 'moonlight', x: CENTER + 200, y: CENTER, hp: 1000,
      statuses: { poisonMs: 7000, poisonDps: 8, bleedMs: 8000, bleedDps: 8, burnMs: 9000, burnDps: 800 },
    });
    expect(step(sim, 500)).toContainEqual(cast('battle.announcement.moonBell'));
    const before = moonlight(sim);
    sim.moveStoryPlayer(before.x, before.y);
    const hidden = step(sim, 500);
    expect(moonlight(sim)).toMatchObject({
      hp: before.hp, bossOpacity: 0,
      statuses: { poisonMs: 6500, bleedMs: 7500, burnMs: 8500 },
    });
    expect(hidden.some((event) => event.type === 'damage' && !event.isPlayerTarget)).toBe(false);
    const bell = moonlight(sim).moonBell!;
    sim.moveStoryPlayer(bell.x + 140, bell.y);
    step(sim, 8500);
    expect(moonlight(sim).statuses.burnMs).toBe(8500);
    step(sim, 50);
    expect(moonlight(sim).statuses.burnMs).toBe(8450);
  });

  it('移除施放者時，未生成的封印守衛與鐘聲一併取消', () => {
    // 透過排程器模擬強制移除。玩家技能在鐘罩期間無法攻擊頭目。
    const controller = new BossAttackController();
    controller.reset(2);
    const boss = createRuntimeMonster({
      id: 1, defId: 'moonlight', x: CENTER + 400, y: CENTER,
      elapsedSec: 0, difficulty: DEFAULT_DIFFICULTY, stageTier: 1, gemExpMult: 1, elite: false,
    })!;
    boss.bossPhase = 1;
    boss.hp = Math.floor(boss.maxHp * 0.33);
    const events: BattleEvent[] = [];
    let guardianSpawns = 0;
    const host = {
      nowMs: 50, bounds: MAP, gcdMultiplier: 1, cadence: 1, allowSummons: true, endless: false,
      target: () => ({ x: CENTER, y: CENTER }),
      hurt: () => { throw new Error('已移除的鐘罩造成傷害'); },
      emit: (event: BattleEvent) => { events.push(event); },
      spawn: () => false,
      spawnBellGuardian: () => { guardianSpawns++; return undefined; },
    };
    controller.update(boss, host);
    expect(events).toContainEqual(cast('battle.announcement.sealedBell'));
    expect(controller.view(boss, 50)?.moonBell?.sealed).toBe(true);
    boss.dead = true;
    controller.cancel(boss);
    controller.update(boss, { ...host, nowMs: 23_500 });
    expect(controller.view(boss, 23_500)).toBeUndefined();
    expect(guardianSpawns).toBe(0);
    expect(sounds(events, 'bell_toll')).toHaveLength(0);
  });

  it('塔版只在 50% HP 施放一次 10 秒月之鐘', () => {
    const above = moonPhase(500_001, 0, 'endless');
    expect(step(above.sim, 50)).not.toContainEqual(cast('battle.announcement.moonBell'));
    const { sim, init } = moonPhase(300_000, 0, 'endless');
    expect(step(sim, 50)).toContainEqual(cast('battle.announcement.moonBell'));
    const bell = moonlight(sim).moonBell!;
    expect(bell).toMatchObject({ totalMs: 10_000, sealed: false });
    const resumed = restore(sim, init);
    resumed.moveStoryPlayer(bell.x, bell.y);
    const events = step(resumed, 11_600);
    expect(sounds(events, 'bell_toll')).toHaveLength(1);
    expect(events).not.toContainEqual(cast('battle.announcement.sealedBell'));
    expect(moonlight(resumed).moonBell).toBeUndefined();
  });
});
