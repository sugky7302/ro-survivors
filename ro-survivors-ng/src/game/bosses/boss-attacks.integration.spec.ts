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

function setup(seed: number, defId: string, distance = 180, hp = 100_000, vit = initialStats().vit) {
  const sim = createBattleSimulator();
  const character = createCharacter(
    { name: 'Boss test', job: 'swordsman', slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats() },
    { id: 'boss-test', createdAt: 1, characters: [] },
  );
  sim.init({
    character: { ...character, stats: { ...character.stats, vit } },
    stash: normalizeAccountStash({}),
    stageId: 'prontera',
    difficulty: DEFAULT_DIFFICULTY,
    mapBounds: { width: 2400, height: 2400, spawnX: CENTER, spawnY: CENTER },
    seed,
    rng: () => 0.99,
    isStory: true,
    // 只驗證頭目招式：固定不啟用 mixPool，避免環境生成影響時間軸（mixPool 另有整合測試）。
    stageMixPoolRules: false,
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
    expect(travel.filter((event) => event.type === 'sfx' && !event.sound.startsWith('hit_fist'))).toEqual([{ type: 'sfx', sound: 'hammerfall', volume: 0.4, limit: 3 }]);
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

function sounds(events: readonly BattleEvent[], sound: string) {
  return events.filter((event) => event.type === 'sfx' && event.sound === sound);
}

describe('普隆德拉原野其餘頭目的招式', () => {
  it('Dragon Fly Picado 每 850 ms 預警一次，共三次直線衝鋒', () => {
    const { sim, boss } = setup(9, 'dragon_fly', 450);
    expect(step(sim, 2500)).toContainEqual(cast('Picado'));
    expect(boss()?.bossTelegraphs).toMatchObject([{ kind: 'line', width: 70, radius: 400, totalMs: 750 }]);
    const first = step(sim, 750);
    expect(hits(first, 'dragon_fly')).toHaveLength(1);
    expect(sounds(first, 'hammerfall')).toHaveLength(0);
    const secondWarning = step(sim, 100);
    expect(boss()?.bossTelegraphs).toMatchObject([{ kind: 'line', width: 70, radius: 400, remainingMs: 750 }]);
    const impacts = [...secondWarning, ...step(sim, 1650)];
    expect(sounds(impacts, 'hammerfall')).toHaveLength(3);
    expect(impacts.filter((event) => event.type === 'shake')).toEqual(
      Array(3).fill({ type: 'shake', durationMs: 200, magnitude: 2.875 }),
    );
  });

  it('Dragon Fly Zumbido 在原地蓄力 1300 ms，播放聲波且不震動', () => {
    const { sim, boss } = setup(8, 'dragon_fly');
    expect(step(sim, 2500)).toContainEqual(cast('Zumbido'));
    expect(boss()?.bossTelegraphs).toMatchObject([{ kind: 'circle', x: boss()?.x, y: boss()?.y, radius: 175, totalMs: 1300 }]);
    const impact = step(sim, 1300);
    expect(hits(impact, 'dragon_fly')).toHaveLength(1);
    expect(impact).toContainEqual({ type: 'sfx', sound: 'mc_loud', volume: 0.4, limit: 2 });
    expect(impact.some((event) => event.type === 'shake')).toBe(false);
  });

  it('Dragon Fly Aguijonazo 命中前方扇形，落點沒有音效或震動', () => {
    const { sim, boss } = setup(7, 'dragon_fly');
    expect(step(sim, 2500)).toContainEqual(cast('Aguijonazo'));
    expect(boss()?.bossTelegraphs).toMatchObject([{ kind: 'cone', radius: 260, halfAngle: 0.45, totalMs: 850 }]);
    const impact = step(sim, 850);
    expect(hits(impact, 'dragon_fly')).toHaveLength(1);
    expect(impact.some((event) => (event.type === 'sfx' && !event.sound.startsWith('hit_fist')) || event.type === 'shake')).toBe(false);
  });

  it('Dragon Fly Enjambre 與傷害招式共用排程，召喚六隻 Chonchon', () => {
    const { sim, boss } = setup(0, 'dragon_fly');
    expect(step(sim, 2450)).not.toContainEqual(cast('Enjambre'));
    const events = step(sim, 50);
    expect(events).toContainEqual(cast('Enjambre'));
    expect(events.filter((event) => event.type === 'monster_spawn' && event.defId === 'chonchon')).toHaveLength(6);
    expect(boss()?.bossTelegraphs).toEqual([]);
  });

  it('Vocal Canto ensordecedor 在中心畫半徑 175 的圓，蓄力 1500 ms 後命中', () => {
    const { sim, boss } = setup(2, 'vocal');
    const start = step(sim, 2500);
    expect(start).toContainEqual(cast('Canto ensordecedor'));
    expect(start).toContainEqual({ type: 'sfx', sound: 'metaller_attack', volume: 0.45, limit: 2 });
    expect(boss()?.bossTelegraphs).toMatchObject([{ kind: 'circle', radius: 175, totalMs: 1500 }]);
    expect(hits(step(sim, 1450), 'vocal')).toHaveLength(0);
    const impact = step(sim, 50);
    expect(hits(impact, 'vocal')).toHaveLength(1);
    expect(sounds(impact, 'mc_loud')).toHaveLength(1);
    expect(impact.some((event) => event.type === 'shake')).toBe(false);
  });

  it('Vocal Saltos de grillo 間隔 1050 ms 重新選擇落點，三次落地皆震動', () => {
    const { sim, boss } = setup(0, 'vocal', 180, 100_000, 50);
    expect(step(sim, 2500)).toContainEqual(cast('Saltos de grillo'));
    expect(boss()?.bossTelegraphs).toMatchObject([{ kind: 'circle', x: CENTER, radius: 78, totalMs: 900 }]);
    const first = step(sim, 900);
    sim.moveStoryPlayer(CENTER + 100, CENTER);
    step(sim, 150);
    expect(boss()?.bossTelegraphs).toMatchObject([{ kind: 'circle', x: CENTER + 100, radius: 78, totalMs: 900 }]);
    const impacts = [...first, ...step(sim, 1950)];
    expect(hits(impacts, 'vocal')).toHaveLength(3);
    expect(sounds(impacts, 'hammerfall')).toHaveLength(3);
    expect(impacts.filter((event) => event.type === 'shake')).toEqual(
      Array(3).fill({ type: 'shake', durationMs: 200, magnitude: 3.95 }),
    );
  });

  it('Vocal Chirrido 以扇形預警，結算時只播放聲波', () => {
    const { sim, boss } = setup(3, 'vocal');
    expect(step(sim, 2500)).toContainEqual(cast('Chirrido'));
    expect(boss()?.bossTelegraphs).toMatchObject([{ kind: 'cone', radius: 320, halfAngle: 0.42, totalMs: 1100 }]);
    const impact = step(sim, 1100);
    expect(hits(impact, 'vocal')).toHaveLength(1);
    expect(impact).toContainEqual({ type: 'sfx', sound: 'mc_loud', volume: 0.4, limit: 2 });
    expect(impact.some((event) => event.type === 'shake')).toBe(false);
  });

  it('Mastering Rebote gelatinoso 三次跳躍都以目前玩家位置為落點', () => {
    const { sim, boss } = setup(19, 'mastering', 180, 100_000, 50);
    expect(step(sim, 2500)).toContainEqual(cast('Rebote gelatinoso'));
    expect(boss()?.bossTelegraphs).toMatchObject([{ kind: 'circle', x: CENTER, radius: 92, totalMs: 1000 }]);
    const first = step(sim, 1000);
    sim.moveStoryPlayer(CENTER - 120, CENTER);
    step(sim, 100);
    expect(boss()?.bossTelegraphs).toMatchObject([{ kind: 'circle', x: CENTER - 120, radius: 92, totalMs: 1000 }]);
    const impacts = [...first, ...step(sim, 2100)];
    expect(hits(impacts, 'mastering')).toHaveLength(3);
    expect(sounds(impacts, 'hammerfall')).toHaveLength(3);
    expect(impacts.filter((event) => event.type === 'shake')).toEqual(
      Array(3).fill({ type: 'shake', durationMs: 200, magnitude: 4.3 }),
    );
  });

  it('Mastering Lluvia de Porings 每 200 ms 依玩家位置產生八個落點', () => {
    const { sim, boss } = setup(54, 'mastering', 180, 100_000, 50);
    expect(step(sim, 2500)).toContainEqual(cast('Lluvia de Porings'));
    expect(boss()?.bossTelegraphs).toMatchObject([{ kind: 'circle', x: CENTER, radius: 60, totalMs: 1100 }]);
    sim.moveStoryPlayer(CENTER + 300, CENTER);
    step(sim, 200);
    const warnings = boss()?.bossTelegraphs ?? [];
    expect(warnings).toHaveLength(2);
    expect(Math.hypot(warnings[1]!.x - CENTER - 300, warnings[1]!.y - CENTER)).toBeLessThanOrEqual(180);
    sim.moveStoryPlayer(CENTER, CENTER);
    const first = step(sim, 900);
    expect(hits(first, 'mastering')).toHaveLength(1);
    const impacts = [...first, ...step(sim, 1400)];
    expect(sounds(impacts, 'water_spray')).toHaveLength(8);
    expect(sounds(impacts, 'water_spray')).toContainEqual({ type: 'sfx', sound: 'water_spray', volume: 0.3, limit: 3 });
    expect(impacts.some((event) => event.type === 'shake')).toBe(false);
  });

  it('Mastering Aplastamiento 在原地命中圓內玩家，震幅為 6', () => {
    const { sim, boss } = setup(7, 'mastering', 180, 100_000, 50);
    expect(step(sim, 2500)).toContainEqual(cast('Aplastamiento'));
    expect(boss()?.bossTelegraphs).toMatchObject([{ kind: 'circle', x: boss()?.x, y: boss()?.y, radius: 160, totalMs: 1400 }]);
    const impact = step(sim, 1400);
    expect(hits(impact, 'mastering')).toHaveLength(1);
    expect(sounds(impact, 'hammerfall')).toHaveLength(1);
    expect(impact).toContainEqual({ type: 'shake', durationMs: 200, magnitude: 6 });
  });

  it('Mastering Gran salto 起跳後落在鎖定的位置，震幅為 5.5', () => {
    const { sim, boss } = setup(39, 'mastering', 180, 100_000, 50);
    expect(step(sim, 2500)).toContainEqual(cast('Gran salto'));
    expect(boss()?.bossTelegraphs).toMatchObject([{ kind: 'circle', x: CENTER, y: CENTER, radius: 140, totalMs: 1500 }]);
    step(sim, 1300);
    expect(boss()?.bossElevation).toBeGreaterThan(100);
    const impact = step(sim, 200);
    expect(hits(impact, 'mastering')).toHaveLength(1);
    expect(boss()).toMatchObject({ x: CENTER, y: CENTER, bossElevation: 0 });
    expect(sounds(impact, 'hammerfall')).toHaveLength(1);
    expect(impact).toContainEqual({ type: 'shake', durationMs: 200, magnitude: 5.5 });
  });

  it('Mastering Ondas de gelatina 每波各自預警並命中一次', () => {
    const { sim, boss } = setup(16, 'mastering', 180, 100_000, 50);
    expect(step(sim, 2500)).toContainEqual(cast('Ondas de gelatina'));
    const x = boss()!.x;
    const y = boss()!.y;
    expect(boss()?.bossTelegraphs).toMatchObject([
      { kind: 'ring', x, y, innerRadius: 0, radius: 160, totalMs: 2400 },
    ]);
    step(sim, 2350);
    expect(boss()?.bossTelegraphs).toMatchObject([
      { innerRadius: 0, radius: 160, remainingMs: 50 },
      { innerRadius: 160, radius: 320, remainingMs: 1350 },
    ]);
    for (const [waitMs, distance] of [[50, 0], [1300, 240], [1300, 400]] as const) {
      sim.moveStoryPlayer(x + distance, y);
      const events = step(sim, waitMs);
      expect(hits(events, 'mastering')).toHaveLength(1);
      expect(events.filter((event) => event.type === 'shake'))
        .toEqual([{ type: 'shake', durationMs: 250, magnitude: 4 }]);
      expect(events).toContainEqual({ type: 'sfx', sound: 'waves', volume: 0.45, limit: 2 });
    }
    expect(boss()?.bossTelegraphs).toEqual([]);
  });

  it('Mastering Ondas de gelatina 第二、三波的內環是安全區', () => {
    const { sim, boss } = setup(16, 'mastering');
    expect(step(sim, 2500)).toContainEqual(cast('Ondas de gelatina'));
    const x = boss()!.x;
    const y = boss()!.y;
    sim.moveStoryPlayer(x + 240, y);
    expect(hits(step(sim, 2400), 'mastering')).toHaveLength(0);
    sim.moveStoryPlayer(x, y);
    const outerWaves = step(sim, 2600);
    expect(hits(outerWaves, 'mastering')).toHaveLength(0);
    expect(sounds(outerWaves, 'waves')).toHaveLength(2);
  });
});
