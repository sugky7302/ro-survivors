import { describe, expect, it } from 'vitest';

import { normalizeAccountStash } from '@game/inventory';
import { DEFAULT_CHARACTER_LOOK, createCharacter, initialStats, type Character } from '@game/characters';
import {
  DEFAULT_DIFFICULTY, type BattleInitConfig, type BattleSimulator, type BattleTestMonsterSpec,
  createBattleSimulator,
} from '@game/stages';
import { type BattleEvent } from '@game';

const CENTER = 1200;
const STEP_MS = 20;

/** 建立含可選舊神祇資料的技能測試場次。 */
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
    // 固定不啟用 mixPool，避免環境生成影響時間軸。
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

  it.each(['aqua_benedicta', 'arcane_shot', 'arrow_rain', 'arrow_repel', 'arrow_shower', 'bash', 'blessing', 'cart_revolution', 'cart_rush', 'concentration', 'crazy_uproar', 'decrease_agi', 'demoralizing_shout', 'double_strafe', 'endure', 'enlarge_weight', 'fan_of_knives', 'fire_wall', 'frost_diver', 'heal', 'hiding', 'holy_light', 'holy_smite', 'hp_recovery', 'magnum', 'poison_bomb', 'provoke', 'retreat', 'ruwach', 'sand_attack', 'shadowstep', 'shield_bash', 'sight', 'signum_crucis', 'sword_dance', 'throw_stone', 'thunderstorm', 'vending', 'zeny_rain'])('忽略舊存檔的 %s 神祇階級', skill => {
    const player = battle(skill, 3).getState().player;
    expect(player.runItemSlots['skill']).toBeUndefined();
    expect(player.skillDeityRank).toBe(0);
    expect(player.stats).toEqual(battle(skill, 0).getState().player.stats);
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

});
