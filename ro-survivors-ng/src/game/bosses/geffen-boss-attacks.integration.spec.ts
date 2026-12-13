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

const CENTER = 1800;
const IDLE = { moveX: 0, moveY: 0 };
const LEADER = 'kobold_leader';

function config(seed: number, tier3 = false): BattleInitConfig {
  const character = createCharacter(
    { name: 'Boss test', job: 'swordsman', slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats() },
    { id: 'geffen-boss-test', createdAt: 1, characters: [] },
  );
  return {
    character: { ...character, stats: { ...character.stats, vit: 2500, str: 30 } },
    stash: normalizeAccountStash({}), stageId: 'geffen',
    difficulty: { ...DEFAULT_DIFFICULTY, bossUp: tier3 ? 1 : 0 },
    mapBounds: { width: 4200, height: 4200, spawnX: CENTER, spawnY: CENTER },
    seed, rng: () => 0.99, isStory: true,
  };
}

function advance(sim: BattleSimulator, ms: number, input = IDLE): BattleEvent[] {
  const events: BattleEvent[] = [];
  for (let elapsed = 0; elapsed < ms; elapsed += 50) {
    sim.step(Math.min(50, ms - elapsed), input);
    events.push(...sim.drainEvents());
  }
  return events;
}

function restore(sim: BattleSimulator, init: BattleInitConfig) {
  const revived = createBattleSimulator();
  revived.fromSnapshot(sim.toSnapshot(0), init);
  revived.drainEvents();
  return revived;
}

function phase(hp: number, bossPhase: number, seed = 2) {
  const init = config(seed);
  const sim = createBattleSimulator();
  sim.init(init);
  sim.fromSnapshot({
    ...sim.toSnapshot(0), expNext: 1_000_000_000,
    bosses: [{ id: LEADER, x: CENTER + 400, y: CENTER, hp, maxHp: 100_000, bossPhase }],
  }, init);
  sim.drainEvents();
  return { sim, init };
}

function mob(sim: BattleSimulator, id: string) {
  return sim.getState().monsters.find((monster) => monster.defId === id);
}

function cast(nameKey: string) {
  return expect.objectContaining({ type: 'boss_cast', nameKey });
}

describe('Kobold Leader 血量階段', () => {
  it('30% HP 時部署柵欄並限制玩家越界', () => {
    const { sim } = phase(30_000, 1);
    expect(advance(sim, 50)).toContainEqual(cast('battle.announcement.leaderSDuel'));
    advance(sim, 600);
    advance(sim, 2200, { moveX: 1, moveY: 0 });
    expect(sim.getState().player.x).toBeCloseTo(CENTER + 324);
  });
});

const ARGIOPE = 'gef_argiope';
const DRAGON_FLY = 'gef_dragon_fly';
const AXE = 'kobold_axe';
const HAMMER = 'kobold_hammer';
const MACE = 'kobold_mace';

function engage(seed: number, id: string, options: { hp?: number; distance?: number; tier3?: boolean } = {}) {
  const init = config(seed, options.tier3 ?? false);
  const sim = createBattleSimulator();
  sim.init(init);
  sim.spawnTestMonster({ defId: id, x: CENTER + (options.distance ?? 520), y: CENTER, hp: options.hp ?? 100_000 });
  sim.drainEvents();
  return { sim, init, boss: () => mob(sim, id)!, warnings: () => mob(sim, id)?.bossTelegraphs ?? [] };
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

describe('吉芬原野基本招式與 Dragon Fly 共用招式', () => {
  it.each([
    { id: AXE, seed: 2, name: 'Hachazo', radius: 230, half: 0.55, ms: 750 },
    { id: HAMMER, seed: 2, name: 'Martillazo', radius: 220, half: 0.5, ms: 850 },
    { id: MACE, seed: 2, name: 'Mazazo', radius: 230, half: 0.55, ms: 750 },
    { id: DRAGON_FLY, seed: 7, name: 'Aguijonazo', radius: 270, half: 0.45, ms: 800 },
  ])('$name 在正確扇形範圍內結算', ({ id, seed, name, radius, half, ms }) => {
    const { sim, warnings } = engage(seed, id, { distance: 460 });
    expect(advance(sim, 2500)).toContainEqual(cast(name));
    expect(warnings()[0]).toMatchObject({ kind: 'cone', radius, halfAngle: half, totalMs: ms });
    expect(hits(advance(sim, ms - 50), id)).toHaveLength(0);
    expect(hits(advance(sim, 50), id)).toHaveLength(1);
  });

  it('吉芬版 Zumbido 使用自己的範圍及預警時間', () => {
    const { sim, warnings } = engage(5, DRAGON_FLY);
    expect(advance(sim, 2500)).toContainEqual(cast('Zumbido'));
    expect(warnings()[0]).toMatchObject({ kind: 'circle', radius: 185, totalMs: 1250 });
    const events = advance(sim, 1250);
    expect(hits(events, DRAGON_FLY)).toHaveLength(1);
    expect(sounds(events, 'mc_loud')).toHaveLength(1);
  });

  it('吉芬版 Picado 每 800 ms 建立長 420 的預警，共三次', () => {
    const { sim, warnings } = engage(0, DRAGON_FLY);
    expect(advance(sim, 2500)).toContainEqual(cast('Picado'));
    expect(warnings()[0]).toMatchObject({ kind: 'line', radius: 420, width: 75, totalMs: 700 });
    const first = advance(sim, 700);
    expect(hits(first, DRAGON_FLY)).toHaveLength(1);
    advance(sim, 100);
    expect(warnings()[0]).toMatchObject({ kind: 'line', radius: 420, totalMs: 700 });
    const next = advance(sim, 1780);
    expect(sounds(next, 'hammerfall').length).toBeGreaterThanOrEqual(2);
    expect(shakes(next)).toContainEqual({ type: 'shake', durationMs: 200, magnitude: 2.9375 });
  });

  it('Vuelo rasante 先命中直線再沿路衝鋒並留下軌跡', () => {
    const { sim, warnings, boss } = engage(15, DRAGON_FLY);
    expect(advance(sim, 2500)).toContainEqual(cast('Vuelo rasante'));
    const line = warnings()[0];
    expect(line).toMatchObject({ kind: 'line', radius: 620, width: 90, totalMs: 950 });
    const impact = advance(sim, 950);
    expect(hits(impact, DRAGON_FLY)).toHaveLength(1);
    expect(impact).toContainEqual(expect.objectContaining({ type: 'boss_area_fx', style: 'charge' }));
    advance(sim, 280);
    expect(boss().x).toBeCloseTo(line.x - 620);
  });

  it('Sombra en picado 在空中追蹤目標，鎖定後俯衝並震動兩次', () => {
    const { sim, warnings, boss } = engage(4, DRAGON_FLY);
    expect(advance(sim, 2500)).toContainEqual(cast('Sombra en picado'));
    expect(warnings()[0]).toMatchObject({ radius: 110, x: CENTER, y: CENTER, totalMs: 700, tint: 'shadow' });
    sim.moveStoryPlayer(CENTER, CENTER + 180);
    advance(sim, 1900);
    expect(boss().bossElevation).toBeCloseTo(280);
    const locked = warnings()[0];
    expect(locked.y).toBeCloseTo(CENTER + 180, 0);
    sim.moveStoryPlayer(CENTER, CENTER + 430);
    advance(sim, 600);
    expect(warnings()[0].y).toBe(locked.y);
    sim.moveStoryPlayer(locked.x, locked.y);
    const impact = advance(sim, 100);
    expect(boss().y).toBeCloseTo(locked.y);
    expect(boss().bossElevation ?? 0).toBe(0);
    expect(hits(impact, DRAGON_FLY)).toHaveLength(1);
    expect(shakes(impact)).toEqual([
      { type: 'shake', durationMs: 200, magnitude: 4.75 },
      { type: 'shake', durationMs: 300, magnitude: 5 },
    ]);
  });

  it('Aleteo 命中後在 320 ms 內推遠玩家 300', () => {
    const { sim, warnings } = engage(1, DRAGON_FLY);
    expect(advance(sim, 2500)).toContainEqual(cast('Aleteo'));
    expect(warnings()[0]).toMatchObject({ kind: 'cone', radius: 320, halfAngle: 0.62, totalMs: 750 });
    const impact = advance(sim, 750);
    expect(hits(impact, DRAGON_FLY)).toHaveLength(1);
    expect(sounds(impact, 'mc_loud')).toHaveLength(1);
    advance(sim, 320);
    expect(sim.getState().player.x).toBeCloseTo(CENTER - 300);
  });
});

describe('Argiope 的毒、蛛網與蛋囊', () => {
  it('正式存檔保留第三階的招式表、蛋囊識別碼與孵化時刻', () => {
    let encounter: ReturnType<typeof engage> | undefined;
    for (let seed = 0; seed < 16; seed++) {
      const candidate = engage(seed, ARGIOPE, { distance: 470, tier3: true });
      if (advance(candidate.sim, 2500).some((event) => event.type === 'boss_cast' && event.nameKey === 'Saco de huevos')) {
        encounter = candidate;
        break;
      }
    }
    if (!encounter) throw new Error('未找到第三階蛋囊施放。');
    const { sim, init, warnings } = encounter;
    const eggs = sim.getState().monsters.filter(({ defId }) => defId === 'argiope_egg');
    expect(eggs).toHaveLength(3);
    sim.moveStoryPlayer(3600, 350);
    advance(sim, 7500);

    const saved = decodeRunSnapshot(encodeRunSnapshot(sim.toSnapshot(0)));
    if (!saved) throw new Error('蛋囊快照無法解碼。');
    const resumed = createBattleSimulator();
    resumed.fromSnapshot(saved, init);
    expect(resumed.getState().monsters.filter(({ defId }) => defId === 'argiope_egg').map(({ id, hp }) => [id, hp]))
      .toEqual(eggs.map(({ id, hp }) => [id, hp]));
    expect(mob(resumed, ARGIOPE)?.bossTelegraphs).toEqual(warnings());

    for (const battle of [sim, resumed]) {
      battle.drainEvents();
      const events = advance(battle, 500);
      expect(spawnEvents(events, 'argiope_spawn')).toHaveLength(6);
      expect(mob(battle, 'argiope_egg')).toBeUndefined();
    }
    expect(resumed.getState().monsters.filter(({ defId }) => defId === 'argiope_spawn').map(({ id, x, y }) => [id, x, y]))
      .toEqual(sim.getState().monsters.filter(({ defId }) => defId === 'argiope_spawn').map(({ id, x, y }) => [id, x, y]));
  });

  it('Mordisco tóxico 交替預警兩個扇形，命中後每 500 ms 結算毒傷', () => {
    const { sim, warnings } = engage(3, ARGIOPE, { distance: 470 });
    expect(advance(sim, 2500)).toContainEqual(cast('Mordisco tóxico'));
    expect(warnings()[0]).toMatchObject({ kind: 'cone', radius: 260, halfAngle: 0.55, totalMs: 750 });
    advance(sim, 400);
    expect(warnings()).toHaveLength(2);
    const impact = advance(sim, 750);
    expect(hits(impact, ARGIOPE)).toHaveLength(2);
    expect(sounds(impact, 'ef_poisonattack')).toHaveLength(1);
    expect(hits(advance(sim, 100), ARGIOPE)).toHaveLength(1);
  });

  it('Escupitajo venenoso 預警三個位置並留下 5 秒毒區', () => {
    const { sim, warnings, boss } = engage(4, ARGIOPE, { distance: 470 });
    expect(advance(sim, 2500)).toContainEqual(cast('Escupitajo venenoso'));
    expect(warnings().map((warning) => warning.totalMs)).toEqual([1000, 1120, 1240]);
    const center = warnings()[1];
    expect(center).toMatchObject({ x: CENTER, y: CENTER, radius: 75 });
    const impact = advance(sim, 1240);
    expect(hits(impact, ARGIOPE)).toHaveLength(1);
    expect(boss().bossZones).toMatchObject(Array.from({ length: 3 }, () => ({ style: 'poison', radius: 75, totalMs: 5000 })));
    expect(hits(advance(sim, 380), ARGIOPE)).toHaveLength(1);
  });

  it('Telaraña 於預警結束後緩速，離開蛛網 400 ms 後解除', () => {
    const { sim, warnings, boss } = engage(5, ARGIOPE, { distance: 470 });
    expect(advance(sim, 2500)).toContainEqual(cast('Telaraña'));
    expect(warnings()).toHaveLength(3);
    expect(warnings()[1]).toMatchObject({ kind: 'circle', radius: 80, totalMs: 1300 });
    const impact = advance(sim, 1300);
    expect(hits(impact, ARGIOPE)).toHaveLength(0);
    expect(boss().bossZones).toHaveLength(3);
    expect(sim.getState().player.buffs).toContainEqual(expect.objectContaining({ id: 'slow', remainingMs: 400 }));
    sim.moveStoryPlayer(600, 600);
    advance(sim, 400);
    expect(sim.getState().player.buffs.some((buff) => buff.id === 'slow')).toBe(false);
  });

  it('Saco de huevos 在八秒後由每個活蛋囊孵出兩隻幼蟲', () => {
    const { sim, warnings } = engage(0, ARGIOPE, { distance: 470 });
    const start = advance(sim, 2500);
    expect(start).toContainEqual(cast('Saco de huevos'));
    expect(spawnEvents(start, 'argiope_egg')).toHaveLength(3);
    expect(warnings()).toMatchObject(Array.from({ length: 3 }, () => ({ kind: 'circle', radius: 130, totalMs: 8000 })));
    const eggs = sim.getState().monsters.filter((monster) => monster.defId === 'argiope_egg');
    expect(eggs.map((egg) => egg.maxHp)).toEqual([1200, 1200, 1200]);
    // 讓玩家遠離頭目，隔離這次施放的孵化。
    sim.moveStoryPlayer(3600, 350);
    expect(spawnEvents(advance(sim, 7950), 'argiope_spawn')).toHaveLength(0);
    sim.moveStoryPlayer(eggs[0].x, eggs[0].y);
    const hatching = advance(sim, 50);
    expect(spawnEvents(hatching, 'argiope_spawn')).toHaveLength(6);
    expect(hits(hatching, ARGIOPE).length).toBeGreaterThan(0);
    expect(mob(sim, 'argiope_egg')).toBeUndefined();
  });
});

describe('三種 Kobold 的陣形、震波與防禦', () => {
  it('Grieta 接續九段短線，只有首段震動', () => {
    const { sim, warnings } = engage(0, AXE);
    expect(advance(sim, 2500)).toContainEqual(cast('Grieta'));
    const first = warnings()[0];
    expect(first).toMatchObject({ kind: 'line', radius: 70, width: 64, totalMs: 450 });
    advance(sim, 260);
    expect(warnings()).toHaveLength(2);
    expect(warnings()[1].x).toBeCloseTo(first.x - 70);
    const events = advance(sim, 2270);
    expect(sounds(events, 'hammerfall')).toHaveLength(1);
    expect(shakes(events)).toEqual([{ type: 'shake', durationMs: 200, magnitude: expect.closeTo(3.28) }]);
  });

  it('Carga en formación 依同組頭目排出三列再共同衝鋒', () => {
    const { sim, warnings, boss } = engage(0, AXE);
    sim.spawnTestMonster({ defId: HAMMER, x: CENTER + 600, y: CENTER + 200, bornAtSec: 2.5 });
    sim.spawnTestMonster({ defId: MACE, x: CENTER + 600, y: CENTER - 200, bornAtSec: 2.5 });
    sim.drainEvents();
    expect(advance(sim, 2500)).toContainEqual(cast('Carga en formación'));
    expect(warnings()).toHaveLength(3);
    expect(warnings().map((warning) => warning.y - CENTER).sort((a, b) => a - b)).toEqual([-165, 0, 165]);
    const x = boss().x;
    const hit = advance(sim, 950);
    expect(hits(hit, AXE)).toHaveLength(1);
    expect(sounds(hit, 'hammerfall')).toHaveLength(1);
    advance(sim, 320);
    expect(boss().x).toBeCloseTo(x - 600);
    expect(mob(sim, HAMMER)!.x).toBeCloseTo(x - 600);
    expect(mob(sim, MACE)!.x).toBeCloseTo(x - 600);
  });

  it('Ondas sísmicas 的安全扇形可躲過環形傷害', () => {
    const { sim, warnings } = engage(0, HAMMER, { distance: 460 });
    expect(advance(sim, 2500)).toContainEqual(cast('Ondas sísmicas'));
    const wedge = warnings().find((warning) => warning.kind === 'cone');
    if (wedge?.kind !== 'cone') throw new Error('缺少安全區');
    expect(wedge).toMatchObject({ radius: 175, halfAngle: 0.55, tint: 'safe' });
    expect(warnings()).toContainEqual(expect.objectContaining({ kind: 'ring', radius: 175, innerRadius: 105 }));
    sim.moveStoryPlayer(wedge.x + Math.cos(wedge.angle) * 145, wedge.y + Math.sin(wedge.angle) * 145);
    const impact = advance(sim, 900);
    expect(hits(impact, HAMMER)).toHaveLength(0);
    expect(shakes(impact)).toEqual([{ type: 'shake', durationMs: 200, magnitude: 3.5 }]);
    advance(sim, 300);
    const ring = warnings().find((warning) => warning.kind === 'ring' && warning.radius === 280)!;
    expect(ring).toMatchObject({ innerRadius: 210 });
  });

  it('Guardia 回復非致命傷害並觸發一次圓形反擊', () => {
    const { sim, boss, warnings } = engage(0, MACE);
    expect(advance(sim, 2500)).toContainEqual(cast('Guardia'));
    expect(boss().bossGuardMs).toBe(3000);
    const hp = boss().hp;
    sim.moveStoryPlayer(boss().x, boss().y);
    const contact = advance(sim, 250);
    expect(contact).toContainEqual(expect.objectContaining({ type: 'damage', isPlayerTarget: false, skillId: 'atk_fist' }));
    expect(boss().hp).toBe(hp);
    expect(warnings()[0]).toMatchObject({ kind: 'circle', radius: 200, totalMs: 650 });
    const counter = advance(sim, 650);
    expect(hits(counter, MACE)).toHaveLength(1);
    expect(shakes(counter)).toEqual([{ type: 'shake', durationMs: 200, magnitude: 7 }]);
  });

  it('¡Arqueros! 仍可獨立召喚三隻 Kobold Archer', () => {
    const { sim } = engage(3, MACE);
    const events = advance(sim, 2500);
    expect(events).toContainEqual(cast('¡Arqueros!'));
    expect(spawnEvents(events, 'kobold_archer')).toHaveLength(3);
  });
});

describe('Kobold Leader 的常規招式、物件與位移快照', () => {
  it('Gran tajo 依玩家位置連續揮砍三次', () => {
    const { sim, warnings } = engage(0, LEADER);
    expect(advance(sim, 2500)).toContainEqual(cast('Gran tajo'));
    expect(warnings()[0]).toMatchObject({ kind: 'cone', radius: 470, halfAngle: 0.32, totalMs: 750 });
    const events = advance(sim, 1850);
    expect(hits(events, LEADER)).toHaveLength(3);
    expect(sounds(events, 'hammerfall')).toHaveLength(3);
    expect(shakes(events)).toHaveLength(0);
  });

  it('Torbellino de acero 帶著雙刀追擊並每 500 ms 命中', () => {
    const { sim, warnings, boss } = engage(5, LEADER, { distance: 470 });
    expect(advance(sim, 2500)).toContainEqual(cast('Torbellino de acero'));
    expect(warnings()[0]).toMatchObject({ kind: 'circle', radius: 120, totalMs: 700 });
    const x = boss().x;
    const events = advance(sim, 1700);
    expect(boss().x).toBeLessThan(x - 85);
    expect(boss().bossBlades).toHaveLength(2);
    expect(hits(events, LEADER).length).toBeGreaterThan(0);
  });

  it('Triple corte 同時預警三線，僅播一次揮砍音效', () => {
    const { sim, warnings } = engage(7, LEADER);
    expect(advance(sim, 2500)).toContainEqual(cast('Triple corte'));
    expect(warnings()).toMatchObject(Array.from({ length: 3 }, () => ({ kind: 'line', radius: 520, width: 60, totalMs: 850 })));
    const hit = advance(sim, 850);
    expect(hits(hit, LEADER)).toHaveLength(1);
    expect(sounds(hit, 'hammerfall')).toHaveLength(1);
  });

  it('Espada giratoria 投劍命中，接著衝到劍旁並散出八把刀', () => {
    const { sim, warnings, boss, init } = engage(15, LEADER);
    expect(advance(sim, 2500)).toContainEqual(cast('Espada giratoria'));
    expect(warnings()[0]).toMatchObject({ kind: 'line', radius: 520, width: 56, totalMs: 900 });
    const throwDamage = advance(sim, 1380);
    expect(hits(throwDamage, LEADER)).toHaveLength(1);
    expect(warnings()[0]).toMatchObject({ kind: 'line', radius: 520, width: 76, totalMs: 650 });
    const x = boss().x;
    advance(sim, 780);
    expect(boss().x).toBeLessThan(x - 220);
    const resumed = restore(sim, init);
    expect(mob(resumed, LEADER)!.x).toBeCloseTo(boss().x);
    expect(mob(resumed, LEADER)!.bossBlades).toEqual(boss().bossBlades);
    expect(mob(resumed, LEADER)!.bossTelegraphs).toEqual(boss().bossTelegraphs);
    advance(sim, 150);
    expect(boss().x).toBeCloseTo(x - 520);
    expect(warnings()).toHaveLength(8);
    advance(sim, 750);
    expect(boss().bossBlades).toHaveLength(8);
  });

  it('位移期間頭目死亡會清除刀刃與後續傷害', () => {
    const { sim, boss, warnings } = engage(15, LEADER, { hp: 1 });
    expect(advance(sim, 2500)).toContainEqual(cast('Espada giratoria'));
    advance(sim, 2100);
    expect(boss().bossBlades).toHaveLength(1);
    for (let elapsed = 0; mob(sim, LEADER) && elapsed < 170; elapsed += 10) {
      sim.moveStoryPlayer(boss().x, boss().y);
      advance(sim, 10);
    }
    expect(mob(sim, LEADER)).toBeUndefined();
    expect(warnings()).toHaveLength(0);
    expect(hits(advance(sim, 2500), LEADER)).toHaveLength(0);
  });

  it('Estandarte de la tribu 提高附近 Kobold 傷害並治療頭目', () => {
    const { sim, boss } = engage(4, LEADER);
    expect(advance(sim, 2500)).toContainEqual(cast('Estandarte de la tribu'));
    const banner = mob(sim, 'kobold_banner')!;
    expect(banner.maxHp).toBe(3000);
    const id = sim.spawnTestMonster({ defId: 'kobold', x: banner.x, y: banner.y - 35 });
    const minion = () => sim.getState().monsters.find((monster) => monster.id === id)!;
    const base = minion().damage;
    advance(sim, 500);
    expect(boss().bossBanner).toMatchObject({ radius: 650 });
    expect(minion().damage).toBe(Math.round(base * 1.3));
    const saved = sim.toSnapshot(0);
    const wounded = createBattleSimulator();
    wounded.fromSnapshot({
      ...saved, time: 0, bosses: [{ id: LEADER, x: CENTER + 260, y: CENTER, maxHp: 100_000, hp: 85_000 }],
    }, config(4));
    expect(advance(wounded, 2500)).toContainEqual(cast('Estandarte de la tribu'));
    expect(advance(wounded, 500)).not.toContainEqual(cast('Estandarte de la tribu'));
    expect(mob(wounded, LEADER)!.hp).toBeGreaterThan(85_000);
  });

  it('正式存檔保存旗幟與已加成的犬妖，續玩時只施加一次倍率', () => {
    const { sim, init, boss } = engage(4, LEADER, { hp: 1, distance: 540 });
    expect(advance(sim, 2500)).toContainEqual(cast('Estandarte de la tribu'));
    const banner = mob(sim, 'kobold_banner')!;
    const id = sim.spawnTestMonster({ defId: 'kobold', x: banner.x + 180, y: banner.y, hp: 100_000 });
    const rawDamage = sim.getState().monsters.find((monster) => monster.id === id)!.damage;
    advance(sim, 500);
    const buffedDamage = sim.getState().monsters.find((monster) => monster.id === id)!.damage;
    expect(buffedDamage).toBe(Math.round(rawDamage * 1.3));

    const saved = decodeRunSnapshot(encodeRunSnapshot(sim.toSnapshot(0)))!;
    const continued = createBattleSimulator();
    continued.fromSnapshot(saved, init);
    expect(mob(continued, LEADER)?.bossBanner).toEqual(boss().bossBanner);
    expect(mob(continued, 'kobold_banner')?.id).toBe(banner.id);
    advance(continued, 50);
    expect(continued.getState().monsters.find((monster) => monster.id === id)?.damage).toBe(buffedDamage);

    continued.moveStoryPlayer(banner.x, banner.y);
    advance(continued, 200);
    expect(mob(continued, 'kobold_banner')).toBeUndefined();
    expect(continued.getState().monsters.find((monster) => monster.id === id)?.damage).toBe(rawDamage);
  });

  it('摧毀旗幟後解除附近 Kobold 的傷害加成', () => {
    const { sim, boss } = engage(4, LEADER, { hp: 1, distance: 540 });
    expect(advance(sim, 2500)).toContainEqual(cast('Estandarte de la tribu'));
    const banner = mob(sim, 'kobold_banner')!;
    const id = sim.spawnTestMonster({ defId: 'kobold', x: banner.x + 180, y: banner.y, hp: 100_000 });
    const minion = () => sim.getState().monsters.find((monster) => monster.id === id)!;
    const base = minion().damage;
    advance(sim, 500);
    expect(minion().damage).toBe(Math.round(base * 1.3));
    sim.moveStoryPlayer(banner.x, banner.y);
    advance(sim, 200);
    expect(mob(sim, 'kobold_banner')).toBeUndefined();
    expect(boss().bossBanner).toBeUndefined();
    expect(minion().damage).toBe(base);
  });

  it('¡A mí, kobolds! 沿用既有召喚四隻 Kobold', () => {
    const { sim } = engage(1, LEADER);
    const events = advance(sim, 2500);
    expect(events).toContainEqual(cast('¡A mí, kobolds!'));
    expect(spawnEvents(events, 'kobold')).toHaveLength(4);
  });
});

describe('Kobold Leader 的階段快照與死亡取消', () => {
  it('60% HP 的來援在讀檔後繼續移動，最多增加六層防禦', () => {
    const { sim, init } = phase(60_000, 0);
    const start = advance(sim, 50);
    expect(start).toContainEqual(cast('battle.announcement.callToArms'));
    expect(spawnEvents(start, 'kobold_runner')).toHaveLength(12);
    expect(shakes(start)).toEqual([{ type: 'shake', durationMs: 400, magnitude: 5 }]);
    advance(sim, 1200);
    const resumed = restore(sim, init);
    const runners = resumed.getState().monsters.filter((enemy) => enemy.defId === 'kobold_runner');
    expect(runners).toHaveLength(12);
    expect(runners.map(({ id }) => id)).toEqual(sim.getState().monsters.filter((enemy) => enemy.defId === 'kobold_runner').map(({ id }) => id));
    expect(advance(resumed, 4800)).not.toContainEqual(cast('battle.announcement.callToArms'));
    expect(mob(resumed, LEADER)!.bossGuardMs).toBeGreaterThan(0);
    expect(resumed.toSnapshot(0).bosses[0]).toMatchObject({ bossPhase: 1, geffenEncounter: { stacks: 6 } });
    const after = restore(resumed, init);
    advance(after, 50);
    expect(mob(after, LEADER)!.bossGuardMs).toBeGreaterThan(0);
  });

  it('來援途中頭目死亡，跑者立即停止前進', () => {
    const { sim } = phase(1, 0);
    expect(advance(sim, 50)).toContainEqual(cast('battle.announcement.callToArms'));
    const runner = () => mob(sim, 'kobold_runner')!;
    for (let elapsed = 0; mob(sim, LEADER) && elapsed < 200; elapsed += 10) {
      const leader = mob(sim, LEADER)!;
      sim.moveStoryPlayer(leader.x, leader.y);
      advance(sim, 10);
    }
    expect(mob(sim, LEADER)).toBeUndefined();
    const before = { x: runner().x, y: runner().y };
    advance(sim, 500);
    expect(runner()).toMatchObject(before);
  });

  it('讀檔後決鬥邊界繼續生效，頭目死亡立即解除', () => {
    const { sim, init } = phase(1, 1);
    expect(advance(sim, 50)).toContainEqual(cast('battle.announcement.leaderSDuel'));
    advance(sim, 650);
    const resumed = restore(sim, init);
    advance(resumed, 2000, { moveX: -1, moveY: 0 });
    expect(resumed.getState().player.x).toBeCloseTo(CENTER - 324);
    expect(mob(resumed, LEADER)!.bossDuel).toMatchObject({ radius: 340 });
    for (let elapsed = 0; mob(resumed, LEADER) && elapsed < 1500; elapsed += 50) {
      const leader = mob(resumed, LEADER)!;
      resumed.moveStoryPlayer(leader.x, leader.y);
      advance(resumed, 50);
    }
    expect(mob(resumed, LEADER)).toBeUndefined();
    resumed.moveStoryPlayer(CENTER - 324, CENTER);
    advance(resumed, 700, { moveX: -1, moveY: 0 });
    expect(resumed.getState().player.x).toBeLessThan(CENTER - 324);
  });
});

describe('Tier 3 專屬招式', () => {
  it('Lluvia de arañitas 只在 Tier 3 首領強化啟動後產生 30% 最大 HP 真傷', () => {
    const id = ARGIOPE;
    const { sim, warnings } = engage(2, id, { distance: 470, tier3: true });
    expect(advance(sim, 2500)).toContainEqual(cast('Lluvia de arañitas'));
    expect(warnings()[0]).toMatchObject({ kind: 'circle', radius: 95, tint: 'tier3', totalMs: 1100 });
    const amount = Math.round(sim.getState().player.stats.maxHp * 0.3);
    const hit = advance(sim, 1100);
    expect(hits(hit, id)).toContainEqual(expect.objectContaining({ amount }));
    expect(shakes(hit)).toEqual([{ type: 'shake', durationMs: 200, magnitude: 3.9 }]);
    const ordinary = engage(2, id, { distance: 470 });
    expect(advance(ordinary.sim, 2500)).not.toContainEqual(cast('Lluvia de arañitas'));
  });

  it.each([{ id: AXE, seed: 0 }, { id: HAMMER, seed: 3 }, { id: MACE, seed: 0 }])(
    '$id 的 Asalto combinado 保留三角形缺口，中央落點造成真傷', ({ id, seed }) => {
      const { sim, warnings } = engage(seed, id, { distance: 470, tier3: true });
      expect(advance(sim, 2500)).toContainEqual(cast('Asalto combinado'));
      expect(warnings().filter((warning) => warning.kind === 'line')).toHaveLength(4);
      expect(warnings()).toContainEqual(expect.objectContaining({ kind: 'circle', radius: 170, totalMs: 2400 }));
      const amount = Math.round(sim.getState().player.stats.maxHp * 0.3);
      const events = advance(sim, 2400);
      expect(hits(events, id)).toContainEqual(expect.objectContaining({ amount }));
      expect(shakes(events)).toContainEqual({ type: 'shake', durationMs: 150, magnitude: 3 });
    },
  );

  it('三種 Kobold 共用 16 秒 Asalto combinado 冷卻', () => {
    const base = config(2, true);
    const init = {
      ...base, mapBounds: { ...base.mapBounds!, isWalkable: (x: number) => x <= CENTER + 350 || x >= CENTER + 620 },
    };
    const sim = createBattleSimulator();
    sim.init(init);
    sim.spawnTestMonster({ defId: AXE, x: CENTER + 620, y: CENTER + 30 });
    sim.spawnTestMonster({ defId: HAMMER, x: CENTER + 620, y: CENTER - 30 });
    sim.drainEvents();
    const before = advance(sim, 8000);
    expect(before.filter((event) => event.type === 'boss_cast' && event.nameKey === 'Asalto combinado')).toHaveLength(1);
  });

  it('Tajo del caudillo 留出 26 度安全缺口並在兩側施放真傷扇形', () => {
    const { sim, warnings } = engage(5, LEADER, { tier3: true });
    expect(advance(sim, 2500)).toContainEqual(cast('Tajo del caudillo'));
    const [first, second] = warnings();
    if (first.kind !== 'cone' || second.kind !== 'cone') throw new Error('缺少扇形預警');
    expect(first.radius).toBe(720);
    const gap = second.angle - second.halfAngle - (first.angle + first.halfAngle);
    expect(gap).toBeCloseTo(26 * Math.PI / 180);
    sim.moveStoryPlayer(first.x + Math.cos(first.angle) * 210, first.y + Math.sin(first.angle) * 210);
    const events = advance(sim, 1500);
    expect(hits(events, LEADER)).toContainEqual(expect.objectContaining({
      amount: Math.round(sim.getState().player.stats.maxHp * 0.3),
    }));
    expect(sounds(events, 'ef_soulstrike')).toHaveLength(2);
  });
});
