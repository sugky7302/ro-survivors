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

  it('Shield Bash 的盾牌同時射向環形上的各個方向', () => {
    const sim = battle('shield_bash');
    advance(sim, 400);
    const shields = sim.getState().projectiles.filter((projectile) => projectile.skillId === 'shield_bash');
    expect(shields.length).toBeGreaterThan(1);
    expect(shields.reduce((sum, projectile) => sum + projectile.vx, 0)).toBeCloseTo(0);
    expect(shields.reduce((sum, projectile) => sum + projectile.vy, 0)).toBeCloseTo(0);
  });
});
