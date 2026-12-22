import { computeLoadoutStats } from '../characters/stats/battle-stat-projection';
import { createRuntimeMonster } from '../spawning/wave-spawner';
import { expect, it } from 'vitest';
import { createCharacter, DEFAULT_CHARACTER_LOOK, initialStats } from '../characters';
import { DEFAULT_DIFFICULTY } from '../difficulty';
import { normalizeAccountStash } from '../inventory/account-stash';
import { huntPool } from '../loot/hunt-drops';
import { prepareExpedition } from '../modes/expedition/entry';
import { startExpedition } from '../modes/expedition/start';
import { evolvePet, petBonuses } from '../pets';
import type { DefaultBattleSimulator } from './battle-simulator';

const hero = createCharacter({
  name: '探索者', job: 'swordsman', slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats(),
}, { id: 'castle', createdAt: 1, characters: [] });
const idle = { moveX: 0, moveY: 0 };

/** 透過正式遠征入口驗證門檻，不預先授予其他關卡的戰績。 */
function prepare(stageId: string, gearScore: number, level: number, mvpsDefeated: string[]) {
  return prepareExpedition({
    stageId, gearScore, character: { ...hero, level, mvpsDefeated },
    stash: normalizeAccountStash(), difficulty: DEFAULT_DIFFICULTY, resuming: false, expandedContent: false,
  });
}

it.each([
  ['gl_knt01', 580, 68, 'lab_hunter', ['whisper_boss', 'mighty_raydric', 'dark_illusion'], 7],
  ['gl_prison1', 610, 72, 'dark_illusion', ['rybio_boss', 'injustice_boss', 'zealotus'], 8],
] as const)('%s 從出發、三次頭目戰到勝利結算', (id, gs, level, previous, bosses, count) => {
  expect(prepare(id, gs - 1, level, [previous])).toBeNull();
  expect(prepare(id, gs, level - 1, [previous])).toBeNull();
  expect(prepare(id, gs, level, [])).toBeNull();
  const config = prepare(id, gs, level, [previous])!;
  const sim = startExpedition(config, {
    seed: 77, debugEvents: true, walkGrid: null, isWalkable: () => true,
  }).simulator as DefaultBattleSimulator;
  sim.step(16, idle);
  const script = sim.waveState.script;
  expect(script.mapId).toBe(id);
  expect(script.bosses.map(boss => boss.id)).toEqual(bosses);
  const ids = [...script.defaultPool, ...bosses];
  const cards = ids.map(monster => huntPool('hunt_' + id, monster, false).cardId);
  expect(cards).not.toContain(undefined);
  expect(new Set(cards).size).toBe(count);
  // 快轉空檔，保留實際生成、半血保護、死亡與拾取倒數。
  for (const boss of script.bosses) {
    sim.elapsedMs = boss.t * 1000;
    sim.step(16, idle);
    const target = sim.monsters.find(m => m.defId === boss.id)!;
    sim.applyRawDamageToMonster(target, target.maxHp * 2, false, 'hit');
    sim.elapsedMs += 650;
    if (!target.dead) sim.applyRawDamageToMonster(target, target.maxHp * 2, false, 'hit');
    sim.step(16, idle);
    while (sim.pendingPicker) sim.choosePickerOption(0);
  }
  for (let n = 0; n < 400 && !sim.summary; n++) {
    sim.step(50, idle);
    while (sim.pendingPicker) sim.choosePickerOption(0);
  }
  expect(sim.summary).toMatchObject({ victory: true, mvpsDefeated: [bosses[2]] });
});

it('愛麗絲只需忠誠即可進化，魔女忠誠時套用完整加成', () => {
  const pets = { alice: { intimacy: 909, at: 1 }, zealotus: { intimacy: 910, at: 1 } };
  expect(evolvePet({ pets }, 'aliza', {}, 2).ok).toBe(false);
  pets.alice.intimacy++;
  expect(evolvePet({ pets }, 'aliza', {}, 2)).toMatchObject({ ok: true, collection: { pets: {
    alice: { intimacy: 910 }, aliza: { intimacy: 250 },
  } } });
  expect(petBonuses({ pets }, 'zealotus')).toEqual([
    { stat: 'damageMult', value: 0.04 }, { stat: 'critMult', value: 0.05 },
  ]);
});

it.each([[0.199, 1], [0.2, 0]])('4:30 的女僕只抽一次，亂數 %s 時出現 %s 隻', (draw, count) => {
  const sim = startExpedition(prepare('gl_knt01', 580, 68, ['lab_hunter'])!, {
    seed: 17, debugEvents: true, walkGrid: null, isWalkable: () => true,
  }).simulator as DefaultBattleSimulator;
  sim.rng = () => draw;
  sim.elapsedMs = 269980;
  sim.step(16, idle);
  expect(sim.monsters.some(m => m.defId === 'alice')).toBe(false);
  sim.step(16, idle);
  sim.step(16, idle);
  expect(sim.monsters.filter(m => m.defId === 'alice')).toHaveLength(count);
});

it('監獄反擊只控制普通魔物，受傷立即解除睡眠而保留昏眩', () => {
  const sim = startExpedition(prepare('gl_prison1', 610, 72, ['dark_illusion'])!, {
    seed: 17, debugEvents: true, walkGrid: null, isWalkable: () => true,
  }).simulator as DefaultBattleSimulator;
  Object.assign(sim.derived.ext, { counterSleepChance: 1, counterStunChance: 1 });
  sim.rng = () => 0.5;
  for (const defId of ['rybio', 'rybio_boss', 'zealotus']) {
    const mob = createRuntimeMonster({ id: 7, defId, x: 100, y: 100, elapsedSec: 1,
      difficulty: DEFAULT_DIFFICULTY, stageTier: 4, gemExpMult: 1, elite: false })!;
    sim.invulnMs = 0;
    expect(sim.hurtPlayer(10, mob, false)).toBe(true);
    expect(mob.statuses.sleepMs).toBe(defId === 'rybio' ? 3000 : 0);
    sim.applyRawDamageToMonster(mob, 1, false, 'hit');
    expect(mob.statuses.sleepMs).toBe(0);
    expect(mob.statuses.stunMs).toBe(defId === 'rybio' ? 2000 : 0);
  }
});

it('忠誠魔女的傷害與爆擊傷害會套用到角色戰鬥數值', () => {
  const stash = normalizeAccountStash();
  const base = computeLoadoutStats({ character: hero, stash }).stats;
  const withPet = computeLoadoutStats({ character: { ...hero, pet: 'zealotus' }, stash,
    pets: { pets: { zealotus: { intimacy: 910, at: 1 } } } }).stats;
  expect(withPet.damageMult - base.damageMult).toBeCloseTo(0.04);
  expect(withPet.critMult - base.critMult).toBeCloseTo(0.05);
});

it('瑞比歐卡只看基本 DEX，77 點起反擊機率增為三倍', () => {
  const stash = normalizeAccountStash({ inventory: [{ uid: 'armor', itemId: 2357, quality: 3, cards: [4194] }] });
  for (const dex of [76, 77]) {
    const character = { ...hero, equipped: { armor: 'armor' }, stats: { ...hero.stats, dex } };
    expect(computeLoadoutStats({ character, stash }).derived.ext['counterStunChance'])
      .toBeCloseTo(dex === 77 ? 0.09 : 0.03);
  }
});
