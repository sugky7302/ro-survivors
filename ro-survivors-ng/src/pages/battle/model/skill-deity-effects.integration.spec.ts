import { describe, expect, it } from 'vitest';

import { normalizeAccountStash } from '@entities/account-stash';
import { DEFAULT_CHARACTER_LOOK, createCharacter, initialStats } from '@entities/character';
import { DEFAULT_DIFFICULTY } from '@entities/difficulty';

import { createBattleSimulator } from './battle-simulator';
import type { BattleInitConfig, BattleSimulator } from './battle-state';

const CENTER = 1200;
const STEP_MS = 20;

function battle(skill: string, rank = 1, distance = 90, hp?: number) {
  const config: BattleInitConfig = {
    character: createCharacter(
      { name: 'Tester', job: 'swordsman', slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats() },
      { id: 'deity-effects', createdAt: 1, characters: [] },
    ),
    stash: normalizeAccountStash({}),
    stageId: 'prontera',
    difficulty: DEFAULT_DIFFICULTY,
    isStory: true,
    mapBounds: { width: 2400, height: 2400, spawnX: CENTER, spawnY: CENTER, isWalkable: () => true },
    testInitialSkills: [skill],
    rng: () => 0.5,
  };
  const sim = createBattleSimulator();
  sim.init(config);
  const snapshot = sim.toSnapshot(1);
  sim.fromSnapshot({
    ...snapshot,
    hp: hp ?? snapshot.hp,
    weapons: snapshot.weapons.map((weapon) =>
      skill === 'shield_bash' && weapon.id === skill
        ? { ...weapon, history: [{ aspect: 'count', rarity: 0, amount: 2 }] }
        : weapon,
    ),
    runItems: rank > 0 ? [['skill', { item: skill, vals: Array.from({ length: rank }, () => 1), quality: 1 }]] : [],
  }, config);
  sim.spawnTestMonster({
    defId: 'poring', x: CENTER + distance, y: CENTER, hp: 100_000, statuses: { stunMs: 20_000 },
  });
  return sim;
}

function advance(sim: BattleSimulator, durationMs: number) {
  for (let elapsed = 0; elapsed < durationMs; elapsed += STEP_MS) sim.step(STEP_MS, { moveX: 0, moveY: 0 });
  return sim.drainEvents();
}

function partDamage(sim: BattleSimulator, skill: string, part: string): number {
  return sim.getState().damageLog.find((entry) => entry.skillId === skill)?.byPart[part] ?? 0;
}

describe('戰鬥神祇技能效果', () => {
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
    advance(sim, 400);
    expect(sim.getState().player.buffs.find((buff) => buff.id === 'igniteWeapon')?.durationMs).toBe(5000);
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
    advance(sim, 720);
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
    advance(sim, 2700);
    expect(sim.getState().monsters[0]?.statuses.freezeMs).toBeGreaterThan(0);
    const bolts = advance(sim, 400).filter((event) => event.type === 'damage' && event.skillId === 'coldbolt');
    expect(bolts).toHaveLength(1);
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
    advance(sim, 400);
    const shields = sim.getState().projectiles.filter((projectile) => projectile.skillId === 'shield_bash');
    expect(shields.length).toBeGreaterThan(1);
    expect(shields.reduce((sum, projectile) => sum + projectile.vx, 0)).toBeCloseTo(0);
    expect(shields.reduce((sum, projectile) => sum + projectile.vy, 0)).toBeCloseTo(0);
  });
});
