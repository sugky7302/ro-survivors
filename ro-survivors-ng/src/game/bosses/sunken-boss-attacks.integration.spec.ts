import { describe, expect, it } from 'vitest';

import { normalizeAccountStash } from '../inventory/account-stash';
import { createCharacter, DEFAULT_CHARACTER_LOOK } from '../characters/character.rules';
import { initialStats } from '../characters/character-growth.rules';
import { DEFAULT_DIFFICULTY } from '../difficulty/difficulty.catalog';
import { createBattleSimulator } from '../runtime/battle-simulator';
import type { BattleEvent } from '../events/battle-event';
import type { BattleInitConfig } from '../runtime/battle-init';
import type { BattleSimulator } from '../runtime/simulator';

const CENTER = 1200;
const IDLE = { moveX: 0, moveY: 0 };

function config(seed: number, overrides: Partial<BattleInitConfig> = {}): BattleInitConfig {
  const character = createCharacter(
    { name: 'Boss test', job: 'swordsman', slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats() },
    { id: 'sunken-boss-test', createdAt: 1, characters: [] },
  );
  return {
    character: { ...character, stats: { ...character.stats, vit: 100, str: 30 } },
    stash: normalizeAccountStash({}),
    stageId: 'sunken_story',
    difficulty: DEFAULT_DIFFICULTY,
    mapBounds: { width: 3000, height: 3000, spawnX: CENTER, spawnY: CENTER },
    seed,
    rng: () => 0.99,
    isStory: true,
    ...overrides,
  };
}

function setup(seed: number, defId: string, distance = 180, overrides: Partial<BattleInitConfig> = {}) {
  const sim = createBattleSimulator();
  sim.init(config(seed, overrides));
  const id = sim.spawnTestMonster({ defId, x: CENTER + distance, y: CENTER, hp: 100_000 });
  if (id === null) throw new Error(defId);
  sim.drainEvents();
  return { sim, boss: () => sim.getState().monsters.find((monster) => monster.id === id) };
}

function step(sim: BattleSimulator, ms: number, frameMs = 50): BattleEvent[] {
  const events: BattleEvent[] = [];
  for (let elapsed = 0; elapsed < ms; elapsed += frameMs) {
    sim.step(Math.min(frameMs, ms - elapsed), IDLE);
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

function soundCount(events: readonly BattleEvent[], sound: string): number {
  return events.filter((event) => event.type === 'sfx' && event.sound === sound).length;
}

function shakes(events: readonly BattleEvent[]) {
  return events.filter((event) => event.type === 'shake');
}

describe('Penomena 的通用遠程攻擊', () => {
  it('預警 1300 ms 後播放落點特效，再等 120 ms 才判定傷害', () => {
    const { sim, boss } = setup(2, 'penomena');
    const start = step(sim, 600);
    expect(boss()?.telegraph).toMatchObject({ radius: 54, totalMs: 1300 });
    const impactFx = step(sim, 1300);
    expect(hits(impactFx, 'penomena')).toHaveLength(0);
    expect(start).toContainEqual({ type: 'sfx', sound: 'hydra_attack', volume: 0.3, limit: 3 });
    expect(boss()?.attackCooldownMs).toBe(1453);
    expect(impactFx).toContainEqual({ type: 'fx', fx: 'fx_hydra_atk', x: CENTER, y: CENTER, radius: 54,
      groundSprite: { scale: 1.15, playbackRate: 2.2 } });
    expect(hits(step(sim, 110, 10), 'penomena')).toHaveLength(0);
    expect(hits(step(sim, 10, 10), 'penomena')).toHaveLength(1);
  });

  it('隔牆時不開啟遠程預警。通視後開始預警，離開落點可避開傷害', () => {
    let open = false;
    const { sim, boss } = setup(2, 'penomena', 180, {
      mapBounds: { width: 3000, height: 3000, spawnX: CENTER, spawnY: CENTER,
        isWalkable: (x) => open || x <= 1250 || x >= 1310 },
    });
    expect(soundCount(step(sim, 900), 'hydra_attack')).toBe(0);
    expect(boss()?.telegraph).toBeUndefined();
    open = true;
    expect(soundCount(step(sim, 50), 'hydra_attack')).toBe(1);
    expect(boss()?.telegraph).toMatchObject({ x: CENTER, y: CENTER, radius: 54, remainingMs: 1300 });
    sim.moveStoryPlayer(CENTER, CENTER + 55);
    const missed = step(sim, 1420, 10);
    expect(hits(missed, 'penomena')).toHaveLength(0);
    expect(missed).toContainEqual(expect.objectContaining({ type: 'fx', x: CENTER, y: CENTER,
      fx: 'fx_hydra_atk', groundSprite: { scale: 1.15, playbackRate: 2.2 } }));
  });

  it('通用遠程預警還在進行時，Penomena 仍能開始獨立的頭目招式', () => {
    const { sim, boss } = setup(9, 'penomena', 500);
    step(sim, 2450);
    expect(boss()?.telegraph).toBeDefined();
    expect(step(sim, 50)).toContainEqual(cast('Tentáculos'));
    expect(boss()?.telegraph).toBeDefined();
    expect(boss()?.bossTelegraphs).toMatchObject([{ radius: 70 }]);
  });
});

describe('Ghostring 的招式', () => {
  it('Lamento 在原地預警 1500 ms，再命中圓內玩家', () => {
    const { sim, boss } = setup(2, 'ghostring');
    expect(step(sim, 2500)).toContainEqual(cast('Lamento'));
    expect(boss()?.bossTelegraphs).toMatchObject([{ kind: 'circle', x: boss()?.x, y: boss()?.y, radius: 185, totalMs: 1500 }]);
    expect(hits(step(sim, 1450), 'ghostring')).toHaveLength(0);
    const impact = step(sim, 50);
    expect(hits(impact, 'ghostring')).toHaveLength(1);
    expect(impact).toContainEqual({ type: 'sfx', sound: 'ef_soulstrike', volume: 0.3, limit: 3 });
    expect(shakes(impact)).toEqual([]);
  });

  it('Toque fantasma 每 300 ms 依目前位置生成一個落點，共五個', () => {
    const { sim, boss } = setup(0, 'ghostring');
    expect(step(sim, 2500)).toContainEqual(cast('Toque fantasma'));
    expect(boss()?.bossTelegraphs).toMatchObject([{ kind: 'circle', x: CENTER, y: CENTER, radius: 66, totalMs: 1000 }]);
    sim.moveStoryPlayer(CENTER + 310, CENTER);
    step(sim, 300);
    const second = boss()?.bossTelegraphs?.[1];
    expect(second).toBeDefined();
    expect(Math.hypot(second!.x - CENTER - 310, second!.y - CENTER)).toBeLessThanOrEqual(150);
    sim.moveStoryPlayer(CENTER, CENTER);
    const first = step(sim, 700);
    expect(hits(first, 'ghostring')).toHaveLength(1);
    const rest = step(sim, 1200);
    expect(soundCount([...first, ...rest], 'ef_soulstrike')).toBe(5);
    expect(shakes([...first, ...rest])).toEqual([]);
  });

  it('Desvanecerse 淡出 320 ms，再向玩家當時的位置傳送並預警', () => {
    const { sim, boss } = setup(3, 'ghostring');
    expect(step(sim, 2500)).toContainEqual(cast('Desvanecerse'));
    const oldX = boss()?.x;
    step(sim, 310, 10);
    expect(boss()?.x).toBe(oldX);
    expect(boss()?.bossOpacity).toBeLessThan(0.1);
    expect(boss()?.bossTelegraphs).toEqual([]);
    sim.moveStoryPlayer(CENTER + 200, CENTER + 100);
    step(sim, 10, 10);
    const x = boss()!.x;
    const y = boss()!.y;
    const distance = Math.hypot(x - CENTER - 200, y - CENTER - 100);
    expect(distance).toBeGreaterThanOrEqual(55);
    expect(distance).toBeLessThanOrEqual(85);
    expect(boss()).toMatchObject({ bossBurrowed: false, bossOpacity: 0,
      bossTelegraphs: [{ kind: 'circle', x, y, radius: 150, totalMs: 1100 }],
    });
    step(sim, 150);
    expect(boss()?.bossOpacity).toBe(1);
    const impact = step(sim, 950);
    expect(hits(impact, 'ghostring')).toHaveLength(1);
    expect(soundCount(impact, 'ef_soulstrike')).toBe(1);
    expect(shakes(impact)).toEqual([]);
  });
});

describe('Penomena 的頭目招式', () => {
  it('Tentáculos 蓄力後命中玩家，五個落點皆有水聲', () => {
    const { sim, boss } = setup(9, 'penomena');
    expect(step(sim, 2500)).toContainEqual(cast('Tentáculos'));
    expect(boss()?.bossTelegraphs).toMatchObject([{ kind: 'circle', x: CENTER, y: CENTER, radius: 70, totalMs: 1000 }]);
    const first = step(sim, 1000);
    expect(hits(first, 'penomena').length).toBeGreaterThan(0);
    const impacts = [...first, ...step(sim, 1200)];
    expect(soundCount(impacts, 'water_spray')).toBe(5);
    expect(shakes(impacts)).toEqual([]);
  });

  it('Raíces del fondo 鑽地三次，各次落點都播放金幣聲及震動', () => {
    const { sim, boss } = setup(8, 'penomena');
    const start = step(sim, 2500);
    expect(start).toContainEqual(cast('Raíces del fondo'));
    expect(start).toContainEqual({ type: 'sfx', sound: 'hammerfall', volume: 0.35, limit: 2 });
    expect(boss()?.bossBurrowed).toBe(true);
    step(sim, 450);
    expect(boss()?.bossTelegraphs).toMatchObject([{ kind: 'circle', x: CENTER, radius: 95, totalMs: 1000 }]);
    const impacts = step(sim, 3500);
    expect(hits(impacts, 'penomena')).toHaveLength(3);
    expect(soundCount(impacts, 'ef_coin')).toBe(3);
    expect(shakes(impacts)).toEqual(Array(3).fill({ type: 'shake', durationMs: 200, magnitude: 3.9 }));
    expect(boss()?.bossBurrowed).toBe(false);
  });

  it('Marea venenosa 三波鎖定同一中心，每波只傷害所在環帶', () => {
    const { sim, boss } = setup(7, 'penomena');
    expect(step(sim, 2500)).toContainEqual(cast('Marea venenosa'));
    const x = boss()!.x;
    const y = boss()!.y;
    expect(boss()?.bossTelegraphs).toMatchObject([{ kind: 'ring', x, y, innerRadius: 0, radius: 180, totalMs: 2600 }]);
    for (const [duration, distance] of [[2600, 60], [1400, 270], [1400, 450]] as const) {
      sim.moveStoryPlayer(x + distance, y);
      const wave = step(sim, duration);
      expect(hits(wave, 'penomena')).toHaveLength(1);
      expect(soundCount(wave, 'waves')).toBe(1);
      expect(shakes(wave)).toEqual([{ type: 'shake', durationMs: 250, magnitude: 4 }]);
    }
  });

  it('Brotes de Hydra 召喚四隻 Hydra', () => {
    const { sim } = setup(0, 'penomena');
    const events = step(sim, 2500);
    expect(events).toContainEqual(cast('Brotes de Hydra'));
    expect(events.filter((event) => event.type === 'monster_spawn' && event.defId === 'hydra')).toHaveLength(4);
  });
});

describe('Drake 的招式', () => {
  it('Sablazo 蓄力 750 ms，命中正前方的扇形', () => {
    const { sim, boss } = setup(9, 'drake');
    expect(step(sim, 2500)).toContainEqual(cast('Sablazo'));
    expect(boss()?.bossTelegraphs).toMatchObject([{ kind: 'cone', halfAngle: 0.5, radius: 480, totalMs: 750 }]);
    const impact = step(sim, 750);
    expect(hits(impact, 'drake')).toHaveLength(1);
    expect(impact.some((event) => (event.type === 'sfx' && !event.sound.startsWith('hit_fist')) || event.type === 'shake')).toBe(false);
  });

  it('Remolino 有四波，最後一波會命中半徑 510–680 的環帶', () => {
    const { sim, boss } = setup(8, 'drake');
    expect(step(sim, 2500)).toContainEqual(cast('Remolino'));
    const x = boss()!.x;
    const y = boss()!.y;
    expect(boss()?.bossTelegraphs).toMatchObject([{ kind: 'ring', innerRadius: 0, radius: 170, totalMs: 3300 }]);
    sim.moveStoryPlayer(x + 240, y);
    const first = step(sim, 3300);
    expect(hits(first, 'drake')).toHaveLength(0);
    sim.moveStoryPlayer(x, y);
    const middle = step(sim, 3200);
    expect(hits(middle, 'drake')).toHaveLength(0);
    expect(boss()?.bossTelegraphs).toMatchObject([{ kind: 'ring', x, y, innerRadius: 510, radius: 680, remainingMs: 1600 }]);
    sim.moveStoryPlayer(x + 575, y);
    const last = step(sim, 1600);
    expect(hits(last, 'drake')).toHaveLength(1);
    expect(soundCount([...first, ...middle, ...last], 'waves')).toBe(4);
    expect(shakes([...first, ...middle, ...last])).toEqual(Array(4).fill({ type: 'shake', durationMs: 250, magnitude: 4 }));
  });

  it('Oleaje 每波四道扇形，第二波轉 45 度，每波只出現一次音效與震動', () => {
    const { sim, boss } = setup(7, 'drake');
    expect(step(sim, 2500)).toContainEqual(cast('Oleaje'));
    const firstWarning = boss()?.bossTelegraphs?.[0];
    if (firstWarning?.kind !== 'cone') throw new Error('缺少扇形預警');
    expect(boss()?.bossTelegraphs).toHaveLength(4);
    expect(firstWarning).toMatchObject({ halfAngle: Math.PI / 8, radius: 700, totalMs: 1500 });
    sim.moveStoryPlayer(firstWarning.x + Math.cos(firstWarning.angle) * 200, firstWarning.y + Math.sin(firstWarning.angle) * 200);
    const first = step(sim, 1500);
    expect(hits(first, 'drake')).toHaveLength(1);
    expect(boss()?.bossTelegraphs).toHaveLength(4);
    expect(boss()?.bossTelegraphs?.[0]).toMatchObject({ angle: firstWarning.angle + Math.PI / 4 });
    const second = step(sim, 1500);
    expect(hits(second, 'drake')).toHaveLength(0);
    const third = step(sim, 1500);
    expect(hits(third, 'drake')).toHaveLength(1);
    for (const wave of [first, second, third]) {
      expect(soundCount(wave, 'waves')).toBe(1);
      expect(shakes(wave)).toEqual([{ type: 'shake', durationMs: 200, magnitude: 3 }]);
    }
  });

  it('¡A mí la tripulación! 召喚四隻 Pirate Skeleton', () => {
    const { sim } = setup(0, 'drake');
    const events = step(sim, 2500);
    expect(events).toContainEqual(cast('¡A mí la tripulación!'));
    expect(events.filter((event) => event.type === 'monster_spawn' && event.defId === 'pirate_skel')).toHaveLength(4);
  });
});
