import { describe, expect, it } from 'vitest';

import { normalizeAccountStash } from '@game/inventory';
import { DEFAULT_CHARACTER_LOOK, createCharacter, initialStats, type Character } from '@game/characters';
import {
  DEFAULT_DIFFICULTY, type BattleInitConfig, type BattleSimulator, type BattleTestMonsterSpec,
  createBattleSimulator,
} from '@game/stages';
import { type BattleEvent } from '@game';
import { buildPlayerStatusHud } from '../player-status-hud';

const CENTER = 1200;
const STEP_MS = 20;

/** 建立神祇技能效果的測試場次。 */
function battle(
  skill: string, rank = 1, distance = 90, hp?: number, otherSkills: readonly string[] = [],
  options: { job?: Character['job']; talents?: Character['talents']; shield?: boolean } = {},
) {
  const character = createCharacter(
    { name: 'Tester', job: options.job ?? 'swordsman', slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats() },
    { id: 'deity-effects', createdAt: 1, characters: [] },
  );
  const shield = {
    uid: 'eq-shield', itemId: 2102, quality: 3, affixes: [], cards: [], refine: 0, ilvl: 1, tier: 1,
  };
  const config: BattleInitConfig = {
    character: {
      ...character,
      talents: options.talents ?? character.talents,
      equipped: options.shield ? { ...character.equipped, shield: shield.uid } : character.equipped,
    },
    stash: normalizeAccountStash(options.shield ? { inventory: [shield] } : {}),
    stageId: 'prontera',
    difficulty: DEFAULT_DIFFICULTY,
    isStory: true,
    mapBounds: { width: 2400, height: 2400, spawnX: CENTER, spawnY: CENTER, isWalkable: () => true },
    testInitialSkills: [skill, ...otherSkills],
    rng: () => 0.5,
    // 只驗證神祇技能效果：固定不啟用 mixPool，避免環境生成影響時間軸。
    stageMixPoolRules: false,
  };
  const sim = createBattleSimulator();
  sim.init(config);
  const snapshot = sim.toSnapshot(1);
  sim.fromSnapshot({
    ...snapshot,
    hp: hp ?? snapshot.hp,
    weapons: snapshot.weapons.map((weapon) =>
      rank > 0 && skill === 'shield_bash' && weapon.id === skill
        ? { ...weapon, history: [{ aspect: 'count', rarity: 0, amount: 2 }] }
        : weapon,
    ),
    runItems: rank > 0 ? [['skill', { item: skill, vals: Array.from({ length: rank }, () => 1), quality: 1 }]] : [],
  }, config);
  enemy(sim, distance);
  return sim;
}

/** 在測試位置建立受擊目標。 */
function enemy(sim: BattleSimulator, offset: number, overrides: Partial<BattleTestMonsterSpec> = {}) {
  return sim.spawnTestMonster({
    defId: 'poring', x: CENTER + offset, y: CENTER, hp: 100_000, statuses: { stunMs: 20_000 }, ...overrides,
  });
}

/** 推進指定毫秒數以觀察後續效果。 */
function advance(sim: BattleSimulator, durationMs: number) {
  for (let elapsed = 0; elapsed < durationMs; elapsed += STEP_MS) sim.step(STEP_MS, { moveX: 0, moveY: 0 });
  return sim.drainEvents();
}

/** 整理技能觸發與命中的時間順序。 */
function timeline(sim: BattleSimulator, durationMs: number): Array<{ at: number; event: BattleEvent }> {
  const events: Array<{ at: number; event: BattleEvent }> = [];
  for (let at = STEP_MS; at <= durationMs; at += STEP_MS) {
    events.push(...advance(sim, STEP_MS).map((event) => ({ at, event })));
  }
  return events;
}

/** 分別計算技能各部分的傷害。 */
function partDamage(sim: BattleSimulator, skill: string, part: string): number {
  return sim.getState().damageLog.find((entry) => entry.skillId === skill)?.byPart[part] ?? 0;
}

describe('戰鬥神祇技能效果', () => {
  it.each([
    ['combo_finish', 150, 4],
    ['asura_strike', 300, 8],
    ['rush_quake', 250, 6],
  ])('%s 的命中特效送出原作震動參數', (skill, durationMs, magnitude) => {
    const sim = battle(skill, 0, 60);
    const events = advance(sim, 3000);
    expect(events).toContainEqual({ type: 'shake', durationMs, magnitude });
  });

  it('Arrow Shower 的每次齊射在 120 ms 後產生 Galerna', () => {
    const sim = battle('arrow_shower');
    const firstVolley = advance(sim, 400).find((event) => event.type === 'fx' && event.fx === 'fx_arrow_shower');
    expect(firstVolley?.type).toBe('fx');
    expect(advance(sim, 100).some((event) => event.type === 'fx' && event.fx === 'fx_galerna')).toBe(false);
    const echo = advance(sim, 20).find((event) => event.type === 'fx' && event.fx === 'fx_galerna');
    expect(echo?.type === 'fx' ? echo.radius : 0).toBeCloseTo(firstVolley?.type === 'fx' ? firstVolley.radius * 1.15 : 0);
    const echoes = advance(sim, 200).filter((event) => event.type === 'fx' && event.fx === 'fx_galerna');
    expect(echoes).toHaveLength(1);
    expect(partDamage(sim, 'arrow_shower', 'Galerna')).toBeGreaterThan(0);
  });

  it('Arrow Rain 的箭場在散布結束後每 400 ms 命中一次', () => {
    const sim = battle('arrow_rain');
    expect(advance(sim, 1600).some((event) => event.type === 'fx' && event.fx === 'fx_arrow_field')).toBe(false);
    const field = advance(sim, 100).find((event) => event.type === 'fx' && event.fx === 'fx_arrow_field');
    expect(field?.type === 'fx' ? field.durationMs : 0).toBe(4000);
    const pulses = advance(sim, 4000).filter((event) => event.type === 'damage' && event.part === 'Campo de flechas');
    expect(pulses).toHaveLength(10);
    expect(partDamage(sim, 'arrow_rain', 'Campo de flechas')).toBeGreaterThan(0);
  });

  it('Thunderstorm 在基本脈衝結束後施放一次 Lord of Vermilion', () => {
    const sim = battle('thunderstorm');
    const events = advance(sim, 3000);
    expect(events.filter((event) => event.type === 'fx' && event.fx === 'fx_lord_of_vermilion')).toHaveLength(1);
    expect(events.filter((event) => event.type === 'shake')).toEqual([{ type: 'shake', durationMs: 300, magnitude: 5 }]);
    expect(partDamage(sim, 'thunderstorm', 'Lord of Vermilion')).toBeGreaterThan(0);
  });

  it('Heal 額外治療並產生兩次 Coluceo', () => {
    const sim = battle('heal', 1, 90, 20);
    const events = advance(sim, 2420);
    expect(events.filter((event) => event.type === 'fx' && event.fx === 'fx_coluceo')).toHaveLength(2);
    expect(events.filter((event) => event.type === 'heal')).toHaveLength(3);
    expect(partDamage(sim, 'heal', 'Coluceo')).toBeGreaterThan(0);
  });

  it('Holy Light 的 Judex 持續兩秒並造成四次額外命中', () => {
    const sim = battle('holy_light');
    const events = advance(sim, 5000);
    const column = events.find((event) => event.type === 'fx' && event.fx === 'fx_judex');
    expect(column?.type === 'fx' ? column.durationMs : 0).toBe(2000);
    expect(events.filter((event) => event.type === 'damage' && event.part === 'Judex')).toHaveLength(4);
    expect(partDamage(sim, 'holy_light', 'Judex')).toBeGreaterThan(0);
  });

  it('Blessing 的 Clementia 啟用祝福期間的生命再生', () => {
    const sim = battle('blessing', 2, 90, 20);
    advance(sim, 420);
    const player = sim.getState().player;
    expect(player.buffs.some((buff) => buff.id === 'regen')).toBe(true);
    advance(sim, 2000);
    expect(sim.getState().player.hp).toBeGreaterThan(player.hp);
  });

  it('Concentration 施放時提供 True Sight 的三種增益', () => {
    const sim = battle('concentration', 2);
    advance(sim, 420);
    const buffs = sim.getState().player.buffs;
    for (const id of ['trueSight', 'trueSightPierce', 'crit']) {
      expect(buffs.some((buff) => buff.id === id)).toBe(true);
    }
  });

  it('Fan of Knives 的第一波套用增大的半徑', () => {
    const sim = battle('fan_of_knives');
    const effect = advance(sim, 420).find((event) => event.type === 'fx' && event.fx === 'fx_fan_of_knives');
    const { stats } = sim.getState().player;
    expect(effect?.type === 'fx' ? effect.radius : 0).toBeCloseTo(140 * 1.35 * (stats.areaMult + stats.skillMods['fan_of_knives']!.area));
  });

  it('Decrease AGI 的 Silentium 在緩速期間增加敵人承受傷害', () => {
    const sim = battle('decrease_agi', 2);
    advance(sim, 2000);
    const status = sim.getState().monsters[0]?.statuses;
    expect(status?.slowMs).toBeGreaterThan(0);
    expect(status?.vulnMult).toBeCloseTo(0.17);
    expect(status?.vulnMs).toBe(status?.slowMs);
  });

  it('Fire Wall 的外側火焰繞牆中心旋轉', () => {
    const sim = battle('fire_wall', 1, 130);
    advance(sim, 2450);
    const wall = sim.getState().zones.filter((zone) => zone.skillId === 'fire_wall');
    expect(wall).toHaveLength(3);
    advance(sim, 1000);
    const rotated = sim.getState().zones.filter((zone) => zone.skillId === 'fire_wall');
    expect(rotated).toHaveLength(3);
    expect(rotated.find((zone) => zone.id === wall[0]?.id)?.x).not.toBeCloseTo(wall[0]!.x);
    expect(rotated.find((zone) => zone.id === wall[1]?.id)?.x).toBeCloseTo(CENTER + 130);
  });

  it('Bash 命中給予半秒的護衛增益', () => {
    const sim = battle('bash');
    advance(sim, 400);
    const guard = sim.getState().player.buffs.find((buff) => buff.id === 'bashGuard');
    expect(guard?.durationMs).toBe(500);
    advance(sim, 520);
    expect(sim.getState().player.buffs.some((buff) => buff.id === 'bashGuard')).toBe(false);
  });

  it('Magnum 在五秒內使後續命中點燃目標', () => {
    const sim = battle('magnum', 1, 1);
    expect(advance(sim, 400)).not.toContainEqual({ type: 'shake', durationMs: 300, magnitude: 6 });
    expect(sim.getState().player.buffs.find((buff) => buff.id === 'igniteWeapon')?.durationMs).toBe(5000);
    expect(advance(sim, STEP_MS)).toContainEqual({ type: 'shake', durationMs: 300, magnitude: 6 });
    advance(sim, 650);
    expect(sim.getState().monsters[0]?.statuses.burnMs).toBeGreaterThan(0);
  });

  it('Sword Dance 末波完成後，後續普攻產生連鎖電擊傷害', () => {
    const sim = battle('sword_dance', 1, 0);
    advance(sim, 420);
    expect(partDamage(sim, 'sword_dance', 'Rayo (Deity)')).toBe(0);
    advance(sim, 1200);
    expect(sim.getState().player.buffs.find((buff) => buff.id === 'swordDanceCharge')?.durationMs).toBe(5000);
    expect(partDamage(sim, 'sword_dance', 'Rayo (Deity)')).toBeGreaterThan(0);
  });

  it('Provoke 把普通敵人拉近玩家，讓首領保留原來位置', () => {
    const sim = battle('provoke', 1, 140);
    const bossId = sim.spawnTestMonster({ defId: 'poring', tier: 'mini', x: CENTER - 140, y: CENTER,
      hp: 100_000, statuses: { stunMs: 20_000 } });
    expect(advance(sim, 720)).toContainEqual({ type: 'shake', durationMs: 120, magnitude: 2 });
    const monsters = sim.getState().monsters;
    expect(monsters[0]?.x).toBeCloseTo(CENTER + 47);
    expect(monsters.find((item) => item.id === bossId)?.x).toBe(CENTER - 140);
  });

  it('Demoralizing Shout 的士氣在 380 ms 後生效並維持六秒', () => {
    const sim = battle('demoralizing_shout');
    advance(sim, 760);
    expect(sim.getState().player.buffs.some((buff) => buff.id === 'morale')).toBe(false);
    advance(sim, 40);
    expect(sim.getState().player.buffs.find((buff) => buff.id === 'morale')?.durationMs).toBe(6000);
  });

  it('Frost Diver 只向首個凍結的目標補發 Cold Bolt', () => {
    const sim = battle('frost_diver');
    const events = timeline(sim, 4200);
    const freezeCast = events.find(({ event }) => event.type === 'skill_cast' && event.skillId === 'frost_diver')!;
    const coldCast = events.find(({ event }) => event.type === 'skill_cast' && event.skillId === 'coldbolt')!;
    expect(coldCast.at - freezeCast.at).toBe(Math.ceil(550 / STEP_MS) * STEP_MS);
    const bolts = events.filter(({ event }) => event.type === 'damage' && event.skillId === 'coldbolt');
    expect(bolts.map(({ at }) => at - coldCast.at)).toEqual([Math.ceil(450 / STEP_MS) * STEP_MS]);
    expect(sim.getState().monsters[0]?.statuses.freezeMs).toBeGreaterThan(0);
  });

  it('Holy Smite 提供額外狂熱充能，狂熱普攻附帶 Duple Light', () => {
    const sim = battle('holy_smite', 1, 0);
    advance(sim, 400);
    expect(sim.getState().player.buffs.find((buff) => buff.id === 'fervor')?.stacks).toBe(10);
    advance(sim, 1200);
    expect(partDamage(sim, 'holy_smite', 'Duple Light')).toBeGreaterThan(0);
  });

  it('Signum Crucis 的神祇脈衝標記敵人，使其死亡時觸發 Oratio', () => {
    const sim = battle('signum_crucis', 1, 110);
    sim.spawnTestMonster({ defId: 'poring', x: CENTER + 124, y: CENTER, hp: 24, statuses: { stunMs: 20000 } });
    const events = advance(sim, 7800);
    expect(events.some((event) => event.type === 'fx' && event.fx === 'fx_oratio')).toBe(true);
    expect(partDamage(sim, 'signum_crucis', 'Oratio')).toBeGreaterThan(0);
  });

  it('Aqua Benedicta 的光樹在水池結束後開始施放 Epiclesis', () => {
    const sim = battle('aqua_benedicta', 1, 100, 10);
    const initialEvents = advance(sim, 7300);
    expect(initialEvents.some((event) => event.type === 'fx' && event.fx === 'fx_epiclesis')).toBe(false);
    const events = advance(sim, 2200);
    const tree = events.find((event) => event.type === 'fx' && event.fx === 'fx_epiclesis');
    expect(tree?.type === 'fx' ? tree.durationMs : 0).toBe(5000);
    expect(partDamage(sim, 'aqua_benedicta', 'Epiclesis')).toBeGreaterThan(0);
  });

  it('Ruwach 觸碰使敵人致盲並治療玩家', () => {
    const sim = battle('ruwach', 1, 100, 20);
    for (const y of [CENTER - 87, CENTER + 87]) {
      sim.spawnTestMonster({ defId: 'poring', x: CENTER - 50, y, hp: 100_000, statuses: { stunMs: 20000 } });
    }
    advance(sim, 420);
    const state = sim.getState();
    expect(state.monsters[0]?.statuses.blindMs).toBeGreaterThan(1900);
    expect(state.player.hp).toBeGreaterThan(20);
  });

  it('Hiding 的煙霧使周圍敵人致盲兩秒', () => {
    const sim = battle('hiding');
    const events = advance(sim, 400);
    expect(events.some((event) => event.type === 'fx' && event.fx === 'fx_smoke_bomb')).toBe(true);
    expect(sim.getState().monsters[0]?.statuses.blindMs).toBeGreaterThan(1900);
  });

  it('Shadowstep 從敵人背後的落點發出暈眩波', () => {
    const sim = battle('shadowstep');
    const events = advance(sim, 400);
    const state = sim.getState();
    const wave = events.find((event) => event.type === 'fx' && event.fx === 'fx_shadow_dance');
    expect(wave?.type === 'fx' ? wave.radius : 0).toBe(120);
    expect(state.player.x).toBeCloseTo(CENTER + 90 + 34);
    expect(wave?.type === 'fx' ? wave.x : 0).toBeCloseTo(state.player.x);
  });

  it('Sand Attack 留下三秒的沙暴，反覆施加致盲及緩速', () => {
    const sim = battle('sand_attack', 1, 130);
    const events = advance(sim, 3200);
    const field = events.find((event) => event.type === 'fx' && event.fx === 'fx_sandstorm');
    expect(field?.type === 'fx' ? field.durationMs : 0).toBe(3000);
    expect(sim.getState().monsters[0]?.statuses.blindMs).toBeGreaterThan(1000);
    expect(sim.getState().monsters[0]?.statuses.slowMs).toBeGreaterThan(2500);
  });

  it('Poison Bomb 落地後留下四秒毒霧並持續造成中毒和緩速', () => {
    const sim = battle('poison_bomb', 1, 100);
    const events = advance(sim, 1380);
    const field = events.find((event) => event.type === 'fx' && event.fx === 'fx_toxic_cloud');
    expect(field?.type === 'fx' ? field.durationMs : 0).toBe(4000);
    expect(sim.getState().monsters[0]?.statuses.poisonMs).toBeGreaterThan(2800);
    expect(sim.getState().monsters[0]?.statuses.slowMs).toBeGreaterThan(500);
  });

  it('Shield Bash 的盾牌同時射向環形上的各個方向', () => {
    const sim = battle('shield_bash');
    const charge = advance(sim, 400);
    expect(charge).toContainEqual(expect.objectContaining({ type: 'fx', fx: 'fx_shield_bash_form', durationMs: 500 }));
    expect(sim.getState().projectiles.filter((projectile) => projectile.skillId === 'shield_bash')).toHaveLength(0);

    const launch = advance(sim, 500);
    expect(launch).toContainEqual(expect.objectContaining({ type: 'fx', fx: 'fx_shield_bash_launch' }));
    expect(launch).toContainEqual(expect.objectContaining({ type: 'sfx', sound: 'ef_shieldpress' }));
    expect(launch).toContainEqual(expect.objectContaining({ type: 'sfx', sound: 'ef_magnumbreak' }));
    const shields = sim.getState().projectiles.filter((projectile) => projectile.skillId === 'shield_bash');
    expect(shields.length).toBeGreaterThan(1);
    expect(shields.reduce((sum, projectile) => sum + projectile.vx, 0)).toBeCloseTo(0);
    expect(shields.reduce((sum, projectile) => sum + projectile.vy, 0)).toBeCloseTo(0);
    expect(launch.filter((event) => event.type === 'shake')).toEqual([{ type: 'shake', durationMs: 180, magnitude: 6 }]);
    const end = advance(sim, 600);
    expect(end.filter((event) => event.type === 'shake')).toEqual([{ type: 'shake', durationMs: 120, magnitude: 4 }]);
    expect(end).toContainEqual(expect.objectContaining({ type: 'fx', fx: 'fx_shield_bash_end' }));
    expect(end).toContainEqual(expect.objectContaining({ type: 'sfx', sound: 'ef_hit2' }));
  });

  it('Endure 的 Bastion 吸收受擊傷害，到期後反擊並免費施放兩種技能', () => {
    const sim = battle('endure', 1, 50);
    advance(sim, 400);
    const player = sim.getState().player;
    expect(player.shield).toBe(Math.round(player.maxHp * 0.2));
    enemy(sim, 17, { statuses: {} });
    advance(sim, 620);
    expect(sim.getState().player.shield).toBeLessThan(player.shield);
    expect(sim.getState().player.hp).toBe(player.hp);
    const events = advance(sim, 7500);
    expect(events).toContainEqual({ type: 'shake', durationMs: 200, magnitude: 5 });
    const casts = events.filter((event) => event.type === 'skill_cast').map((event) => event.skillId);
    expect(casts).toEqual(expect.arrayContaining(['demoralizing_shout', 'provoke']));
    expect(partDamage(sim, 'endure', 'Bastión (Deity)')).toBeGreaterThan(0);
  });

  it('HP Recovery 的 Yggdrasil 在圈內加倍再生', () => {
    const inside = battle('hp_recovery', 1, 180, 20);
    const outside = battle('hp_recovery', 1, 180, 20);
    const root = advance(inside, 400).find((event) => event.type === 'fx' && event.fx === 'fx_yggdrasil');
    expect(root?.type === 'fx' ? root.radius : 0).toBe(110);
    advance(outside, 400);
    outside.moveStoryPlayer(CENTER - 200, CENTER);
    advance(inside, 4000);
    advance(outside, 4000);
    expect(inside.getState().player.hp).toBeGreaterThan(outside.getState().player.hp);
  });

  it('Sight 每個火球在啟動時及每兩秒發出 Sightrasher', () => {
    const sim = battle('sight', 1, 50);
    const countPulses = (durationMs: number) =>
      advance(sim, durationMs).filter((event) => event.type === 'fx' && event.fx === 'fx_sightrasher').length;
    expect(countPulses(400)).toBe(3);
    expect(countPulses(1980)).toBe(0);
    expect(countPulses(20)).toBe(3);
    expect(partDamage(sim, 'sight', 'Sightrasher')).toBeGreaterThan(0);
  });

  it('Double Strafe 的 Sharp Shooting 命中射線內的目標與後方敵人', () => {
    const sim = battle('double_strafe', 1, 100);
    enemy(sim, 410);
    enemy(sim, 310, { y: CENTER + 80 });
    const events = advance(sim, 900);
    expect(events).toContainEqual({ type: 'shake', durationMs: 80, magnitude: 2 });
    expect(events.filter((event) => event.type === 'damage' && event.part === 'Sharp Shooting')).toHaveLength(2);
    expect(events.filter((event) => event.type === 'damage' && event.skillId === 'double_strafe' && !event.part)).toHaveLength(1);
  });

  it('Retreat 後退 156 單位，落地後提供五次保證雙重施放', () => {
    const sim = battle('retreat', 1, 100, undefined, ['firebolt']);
    expect(advance(sim, 620)).toContainEqual({ type: 'shake', durationMs: 80, magnitude: 2 });
    const player = sim.getState().player;
    expect(player.x).toBeCloseTo(CENTER - 156);
    expect(player.buffs.find((buff) => buff.id === 'windWalk')?.stacks).toBe(5);
    expect(player.buffs.find((buff) => buff.id === 'speed')?.durationMs).toBe(4000);
    const events = advance(sim, 2200);
    expect(events.filter((event) => event.type === 'skill_cast' && event.skillId === 'firebolt')).toHaveLength(2);
    expect(sim.getState().player.buffs.find((buff) => buff.id === 'windWalk')?.stacks).toBe(4);
  });

  it('Arcane Shot 依敵群選落點：拉到最密集群的中心並標記四秒', () => {
    const sim = battle('arcane_shot', 1, 90);
    const lone = enemy(sim, 90)!;
    const clusterA = enemy(sim, 300)!;
    const clusterB = enemy(sim, 320, { y: CENTER + 30 })!;
    const clusterC = enemy(sim, 310, { y: CENTER - 30 })!;
    advance(sim, 860);
    const state = sim.getState();
    const markMs = (id: number): number => state.monsters.find((monster) => monster.id === id)?.statuses.vulnMs ?? 0;
    // 落點是密集群（三隻）的質心，而非最近的單隻敵人。
    expect(markMs(clusterA)).toBeGreaterThan(3900);
    expect(markMs(clusterB)).toBeGreaterThan(3900);
    expect(markMs(clusterC)).toBeGreaterThan(3900);
    expect(markMs(lone)).toBe(0);
  });

  it('Throw Stone 每隔 260 ms 反彈一次，最多兩次並逐次衰減', () => {
    const sim = battle('throw_stone', 1, 90);
    enemy(sim, 210);
    enemy(sim, 340);
    const hits = advance(sim, 1320).flatMap((event) =>
      event.type === 'damage' && event.skillId === 'throw_stone' ? [event] : []);
    expect(hits.filter((event) => event.part === 'Rebote').map((event) => event.amount)).toEqual([
      Math.round(hits[0]!.amount * 0.7), Math.round(hits[0]!.amount * 0.49),
    ]);
  });

  it('Cart Revolution 往尚未命中的最遠敵人反彈兩次', () => {
    const sim = battle('cart_revolution', 1, 90);
    enemy(sim, 300);
    enemy(sim, 470);
    const events = advance(sim, 1520);
    expect(events.filter((event) => event.type === 'shake')).toEqual([{ type: 'shake', durationMs: 140, magnitude: 4 }]);
    const bounces = events.flatMap((event) => event.type === 'fx' && event.fx === 'fx_cart_bounce' ? [event.x] : []);
    expect(bounces).toEqual([CENTER + 300, CENTER + 470]);
    expect(partDamage(sim, 'cart_revolution', 'Rebote')).toBeGreaterThan(0);
  });

  it('Crazy Uproar 具有四次目標充能，下一次適用技能多打一個目標', () => {
    const ready = battle('crazy_uproar', 1, 55);
    expect(advance(ready, 400)).toContainEqual({ type: 'shake', durationMs: 180, magnitude: 3 });
    expect(ready.getState().player.buffs.find((buff) => buff.id === 'marketCry')?.stacks).toBe(4);

    const used = battle('crazy_uproar', 1, 55, undefined, ['bash']);
    enemy(used, -55);
    const hits = advance(used, 500).filter((event) => event.type === 'damage' && event.skillId === 'bash');
    expect(hits).toHaveLength(2);
    expect(used.getState().player.buffs.find((buff) => buff.id === 'marketCry')?.stacks).toBe(3);
  });

  it('Enlarge Weight 額外自療並在架勢中擊退攻擊者', () => {
    const sim = battle('enlarge_weight', 2, 90, 5);
    expect(advance(sim, 400)).toContainEqual({ type: 'shake', durationMs: 200, magnitude: 6 });
    const player = sim.getState().player;
    expect(player.hp - 5).toBeCloseTo(Math.round(player.maxHp * 0.37), 0);
    enemy(sim, 18, { statuses: {} });
    expect(advance(sim, 660).some((event) => event.type === 'fx' && event.fx === 'fx_armored_cart_hit')).toBe(true);
  });

  it('Zeny Rain 使標記敵人死亡時掉落 Zeny 並縮短 Mammonite 冷卻', () => {
    const sim = battle('zeny_rain', 1, 95, undefined, ['mammonite']);
    const victim = enemy(sim, 195, { hp: 20 });
    advance(sim, 720);
    expect(sim.getState().monsters.find((monster) => monster.id === victim)?.statuses.zenyMarkMs).toBeGreaterThan(9800);
    const payout = advance(sim, 620).filter((event) => event.type === 'fx' && event.fx === 'fx_zeny_payout');
    expect(payout).toHaveLength(1);
    const skills = sim.getState().player.skills;
    const mammonite = skills.find((slot) => slot.id === 'mammonite')!;
    expect(mammonite.maxCooldownMs - mammonite.cooldownMs).toBeGreaterThan(1800);
    expect(sim.getState().pickups.some((pickup) => pickup.kind === 'zeny')).toBe(true);
  });

  it('Cart Rush 在 260 ms 後觸發震波，路上留下三秒的塵土', () => {
    const sim = battle('cart_rush', 1, 165);
    enemy(sim, 415);
    const events = advance(sim, 680);
    expect(events).toContainEqual({ type: 'shake', durationMs: 160, magnitude: 5 });
    expect(sim.getState().player.x).toBeCloseTo(CENTER + 336);
    expect(events.some((event) => event.type === 'fx' && event.fx === 'fx_stampede' && event.radius === 110)).toBe(true);
    const dust = events.filter((event) => event.type === 'fx' && event.fx === 'fx_cart_dust');
    expect(dust.length).toBeGreaterThan(1);
    expect(dust.every((event) => event.type === 'fx' && event.durationMs === 3000)).toBe(true);
    expect(partDamage(sim, 'cart_rush', 'Estampida')).toBeGreaterThan(0);
  });

  it('Vending 擴大引誘半徑，怪物轉向機器，爆炸保持原半徑', () => {
    const sim = battle('vending', 1, 350);
    const lured = enemy(sim, 340, { statuses: {} });
    enemy(sim, 160, { tier: 'mini' });
    const spawn = advance(sim, 420).find((event) => event.type === 'fx' && event.fx === 'fx_vending_clientele');
    const startX = sim.getState().monsters.find((monster) => monster.id === lured)!.x;
    sim.moveStoryPlayer(CENTER + 550, CENTER);
    expect(advance(sim, 1500).filter((event) => event.type === 'shake')).toEqual([{ type: 'shake', durationMs: 120, magnitude: 3 }]);
    expect(sim.getState().monsters.find((monster) => monster.id === lured)?.x).toBeLessThan(startX);
    expect(partDamage(sim, 'vending', 'Cápsula')).toBeGreaterThan(0);
    const events = advance(sim, 3000);
    expect(events).toContainEqual({ type: 'shake', durationMs: 180, magnitude: 5 });
    const blast = events.find((event) => event.type === 'fx' && event.fx === 'fx_vending_blast');
    expect(blast?.type).toBe('fx');
    expect(spawn?.type === 'fx' ? spawn.radius : 0).toBeCloseTo((blast?.type === 'fx' ? blast.radius : 1) * 1.5);
  });

});

describe('玩家技能的震動分段', () => {
  it('基礎 Retreat 在後撤 200 ms 結束時震動，再命中直線內的目標', () => {
    const sim = battle('retreat', 0, 100);
    enemy(sim, 210);
    enemy(sim, 140, { y: CENTER + 90 });
    const events = timeline(sim, 900);
    const cast = events.find(({ event }) => event.type === 'skill_cast' && event.skillId === 'retreat')!;
    expect(events.filter(({ event }) => event.type === 'shake')).toEqual([
      { at: cast.at + 200, event: { type: 'shake', durationMs: 80, magnitude: 2 } },
    ]);
    const hits = events.filter(({ event }) => event.type === 'damage' && event.part === 'Retreat');
    expect(hits).toHaveLength(2);
    expect(hits[0]!.at).toBeGreaterThan(cast.at + 200);
    expect(sim.getState().player.x).toBeCloseTo(CENTER - 156);
    expect(sim.getState().player.buffs.some((buff) => buff.id === 'windWalk')).toBe(false);
  });

  it('基礎 Vending 在 260 ms 落地，3500 ms 到期後爆炸', () => {
    const sim = battle('vending', 0, 100);
    const events = timeline(sim, 4100);
    const cast = events.find(({ event }) => event.type === 'skill_cast' && event.skillId === 'vending')!;
    expect(events.filter(({ event }) => event.type === 'shake')).toEqual([
      { at: cast.at + 260, event: { type: 'shake', durationMs: 120, magnitude: 3 } },
      { at: cast.at + 3500, event: { type: 'shake', durationMs: 180, magnitude: 5 } },
    ]);
    const blast = events.find(({ event }) => event.type === 'fx' && event.fx === 'fx_vending_blast');
    expect(blast).toMatchObject({ at: cast.at + 3500, event: { radius: 241.5 } });
    expect(events.filter(({ event }) => event.type === 'damage' && event.skillId === 'vending')
      .map(({ at }) => at)).toEqual([cast.at + 3500]);
  });

  it('Bash 只有重擊天賦在命中當步震動，並對鄰近敵人造成傷害', () => {
    const normal = battle('bash', 0, 45);
    enemy(normal, 102);
    expect(timeline(normal, 700).filter(({ event }) => event.type === 'shake')).toEqual([]);

    const trained = battle('bash', 0, 45, undefined, [], { talents: { 'swordsman.0.bowling_bash': 1 } });
    enemy(trained, 102);
    enemy(trained, 160);
    const events = timeline(trained, 700);
    const cast = events.find(({ event }) => event.type === 'skill_cast' && event.skillId === 'bash')!;
    expect(events.filter(({ event }) => event.type === 'shake')).toEqual([
      { at: cast.at + 100, event: { type: 'shake', durationMs: 300, magnitude: 5 } },
    ]);
    expect(events.filter(({ event }) => event.type === 'damage' && event.skillId === 'bash')).toHaveLength(2);
  });

  it.each([
    [true, 2000, true],
    [true, 500, false],
    [false, 2000, false],
  ])('Arcane Shot 天賦 %s 與燃燒 %s ms 決定拉動結束時的爆發', (trained, burnMs, bursts) => {
    const sim = battle('arcane_shot', 0, 90, undefined, [], {
      job: 'archer',
      talents: trained ? { 'archer.1.convergence': 1 } : {},
    });
    enemy(sim, 135, { statuses: { stunMs: 20_000, burnMs } });
    const events = timeline(sim, 1000);
    const pull = events.find(({ event }) => event.type === 'fx' && event.fx === 'fx_arcane_pull')!;
    expect(pull).toBeDefined();
    expect(events.filter(({ event }) => event.type === 'shake')).toEqual(bursts
      ? [{ at: pull.at + 260, event: { type: 'shake', durationMs: 180, magnitude: 5 } }]
      : []);
    const hits = events.filter(({ event }) => event.type === 'damage' && event.part === 'Convergencia elemental');
    expect(hits).toHaveLength(bursts ? 2 : 0);
    if (bursts) {
      expect(sim.getState().monsters.filter((monster) => monster.statuses.burnMs > 9700)).toHaveLength(2);
    }
  });

  it('Shield Bash 終點只結算仍存活的乘載目標，幅度依數量增加', () => {
    const sim = battle('shield_bash', 0, 65, undefined, [], {
      talents: { 'swordsman.2.bulldozer': 1 }, shield: true,
    });
    enemy(sim, 120);
    enemy(sim, 150, { isT3Unit: true });
    enemy(sim, 180, { tier: 'mini' });
    const events = timeline(sim, 1700);
    const cast = events.find(({ event }) => event.type === 'skill_cast' && event.skillId === 'shield_bash')!;
    expect(events.filter(({ event }) => event.type === 'shake')).toEqual([
      { at: cast.at + 500, event: { type: 'shake', durationMs: 180, magnitude: 6 } },
      { at: cast.at + 1060 + STEP_MS, event: { type: 'shake', durationMs: 160, magnitude: 5 } },
      { at: cast.at + 1060 + STEP_MS, event: { type: 'shake', durationMs: 120, magnitude: 4 } },
    ]);
    expect(events.filter(({ event }) => event.type === 'damage' && event.part === 'Aplastamiento (talento)'))
      .toHaveLength(2);
  });

  it('神祇 Arrow Repel 在移動 600 單位後引爆渦流', () => {
    const sim = battle('arrow_repel', 1, 150);
    enemy(sim, 400, { y: CENTER + 52 });
    enemy(sim, 620);
    const events = timeline(sim, 4300);
    const cast = events.find(({ event }) => event.type === 'skill_cast' && event.skillId === 'arrow_repel')!;
    expect(events.filter(({ event }) => event.type === 'shake')).toEqual([
      { at: cast.at + 820 + STEP_MS, event: { type: 'shake', durationMs: 200, magnitude: 5 } },
    ]);
    const burst = events.find(({ event }) => event.type === 'boss_area_fx' && event.style === 'wave');
    expect(burst).toMatchObject({ at: cast.at + 820 + STEP_MS, event: { area: { y: CENTER, radius: 150 } } });
    expect(burst?.event.type === 'boss_area_fx' ? burst.event.area.x : 0).toBeCloseTo(CENTER + 600);
    expect(events.filter(({ event }) => event.type === 'damage' && event.part === 'Vórtice')).toHaveLength(3);
  });
});

describe('神祇戰鬥效果（極寒、連鎖閃電、靈魂充能）', () => {
  /** 建立固定亂數的單機戰鬥，並把指定技能設為神祇對象（階級由局內道具決定）。 */
  function createRun(options: {
    readonly skill: string;
    readonly rng: () => number;
    readonly rules?: boolean;
  }) {
    const character = createCharacter(
      { name: 'Deity', job: 'mage', slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats() },
      { id: 'deity-combat', createdAt: 1, characters: [] },
    );
    const config: BattleInitConfig = {
      character,
      stash: normalizeAccountStash({}),
      stageId: 'prontera',
      difficulty: DEFAULT_DIFFICULTY,
      isStory: true,
      mapBounds: { width: 2400, height: 2400, spawnX: CENTER, spawnY: CENTER, isWalkable: () => true },
      testInitialSkills: [options.skill],
      rng: options.rng,
      ...(options.rules === undefined ? {} : { deityCombatRules: options.rules }),
    };
    const sim = createBattleSimulator();
    sim.init(config);
    // 續玩同一份快照，取得含神祇階級的局內道具。
    sim.fromSnapshot({
      ...sim.toSnapshot(1),
      runItems: [['skill', { item: options.skill, vals: [1], quality: 1 }]],
    }, config);
    return { sim, config };
  }

  /** 建立靜止不動、不會反擊的測試怪物。 */
  function spawnDummy(sim: BattleSimulator, offsetX: number, hp: number): void {
    sim.spawnTestMonster({
      defId: 'poring', x: CENTER + offsetX, y: CENTER, hp, statuses: { stunMs: 60_000 },
    });
  }

  /** 推進固定步進直到條件成立，回傳期間的事件。 */
  function advanceUntil(sim: BattleSimulator, predicate: () => boolean, maxMs = 8_000): BattleEvent[] {
    const events: BattleEvent[] = [];
    for (let elapsed = 0; elapsed < maxMs; elapsed += STEP_MS) {
      sim.step(STEP_MS, { moveX: 0, moveY: 0 });
      events.push(...sim.drainEvents());
      if (predicate()) break;
    }
    return events;
  }

  /** 傷害紀錄是否已出現指定技能，避免只靠事件流判斷命中時機。 */
  function damageSeen(sim: BattleSimulator, skillId: string): boolean {
    return sim.getState().damageLog.some((entry) => entry.skillId === skillId);
  }

  it('冰箭術極寒在每次命中獨立判定，觸發時造成兩倍傷害', () => {
    const coldboltHit = (rules: boolean) => {
      const { sim } = createRun({ skill: 'coldbolt', rng: () => 0.1, rules });
      spawnDummy(sim, 90, 1_000_000);
      const events = advanceUntil(sim, () => damageSeen(sim, 'coldbolt'));
      const hit = events.find((event) => event.type === 'damage' && event.skillId === 'coldbolt');
      expect(hit?.type).toBe('damage');
      return hit?.type === 'damage' ? hit.amount : 0;
    };

    const withRules = coldboltHit(true);
    const legacy = coldboltHit(false);
    // 兩倍傷害在取整前套用，允許 1 點取整誤差。
    expect(Math.abs(withRules - legacy * 2)).toBeLessThanOrEqual(1);
    expect(withRules).toBeGreaterThan(legacy);
  });

  it('雷擊術每次主雷命中跳向附近最多兩名敵人，跳擊為 25% 且不連鎖', () => {
    const lightningHits = (rules: boolean) => {
      const { sim } = createRun({ skill: 'lightning', rng: () => 0.5, rules });
      for (const offset of [90, 140, 190]) spawnDummy(sim, offset, 1_000_000);
      const events = advanceUntil(sim, () => damageSeen(sim, 'lightning'));
      return events.filter((event): event is Extract<BattleEvent, { type: 'damage' }> =>
        event.type === 'damage' && event.skillId === 'lightning');
    };

    const hits = lightningHits(true);
    const main = hits.filter((event) => event.part === undefined);
    const jumps = hits.filter((event) => event.part === 'Chain Lightning');
    expect(main).toHaveLength(1);
    expect(jumps).toHaveLength(2);
    for (const jump of jumps) {
      expect(jump.amount).toBeGreaterThan(0);
      // 固定亂數下主雷與跳擊只有傷害基準不同，比例約為 4 倍。
      expect(main[0]!.amount / jump.amount).toBeCloseTo(4, 0);
    }

    // 舊續玩與舊重播不產生跳擊。
    const legacyHits = lightningHits(false);
    expect(legacyHits.filter((event) => event.part === 'Chain Lightning')).toHaveLength(0);
    expect(legacyHits).toHaveLength(1);
  });

  it('聖靈召喚擊殺累積靈魂充能，下次施放轉為追加目標並由快照還原', () => {
    const { sim, config } = createRun({ skill: 'soul_strike', rng: () => 0.5 });
    for (const offset of [60, 90, 120]) spawnDummy(sim, offset, 1);

    // 第一次施放只有 1 個目標，擊殺後得到 1 層充能。
    advanceUntil(sim, () => (sim.toSnapshot().soulCharge ?? 0) > 0);
    const afterKills = sim.toSnapshot();
    expect(afterKills.deityCombatRules).toBe(1);
    expect(afterKills.soulCharge).toBe(1);
    // 狀態列以同一個層數顯示，0 層時不會出現。
    const hud = () => buildPlayerStatusHud(sim.getState().player, (key) => key, sim.getState().soulCharge ?? 0);
    expect(sim.getState().soulCharge).toBe(1);
    expect(hud().find((status) => status.id === 'soulCharge')?.stacks).toBe(1);

    // 下一次施放把充能換成追加目標：一次擊殺 2 隻。
    const events: BattleEvent[] = [];
    for (let elapsed = 0; elapsed < 8_000; elapsed += STEP_MS) {
      sim.step(STEP_MS, { moveX: 0, moveY: 0 });
      events.push(...sim.drainEvents());
      if (events.filter((event) => event.type === 'monster_die').length >= 2) break;
    }
    expect(events.filter((event) => event.type === 'monster_die')).toHaveLength(2);
    // 這 2 次擊殺重新累積充能。
    expect(sim.toSnapshot().soulCharge).toBe(2);

    // 續玩快照保留充能與神祇戰鬥旗標，狀態列沿用還原後的層數。
    const resumed = createBattleSimulator();
    resumed.fromSnapshot(sim.toSnapshot(), config);
    expect(resumed.toSnapshot().soulCharge).toBe(2);
    expect(resumed.toSnapshot().deityCombatRules).toBe(1);
    expect(buildPlayerStatusHud(
      resumed.getState().player, (key) => key, resumed.getState().soulCharge ?? 0,
    ).find((status) => status.id === 'soulCharge')?.stacks).toBe(2);

    // 舊快照沒有神祇戰鬥旗標時不還原充能。
    const legacy = createBattleSimulator();
    legacy.fromSnapshot({ ...afterKills, deityCombatRules: undefined }, config);
    const legacySnapshot = legacy.toSnapshot();
    expect(legacySnapshot.deityCombatRules).toBeUndefined();
    expect(legacySnapshot.soulCharge).toBeUndefined();
  });
});
