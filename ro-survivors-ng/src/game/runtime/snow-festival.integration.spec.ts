import { computeLoadoutStats } from '../characters/stats/battle-stat-projection';
import { expect, it } from 'vitest';
import { createCharacter, DEFAULT_CHARACTER_LOOK, initialStats } from '../characters';
import { DEFAULT_DIFFICULTY } from '../difficulty';
import { normalizeAccountStash } from '../inventory/account-stash';
import { prepareExpedition } from '../modes/expedition/entry';
import { startExpedition } from '../modes/expedition/start';
import { consumeFestivalIncense, craftStocking, redeemSnowCosmetic, SNOW_RECIPES, snowGifts } from '../modes/festival/festival.rules';
import { settlePetRun } from '../pets';
import { snowCardFactor } from './battle-monster-damage';
import type { DefaultBattleSimulator } from './battle-simulator';

it('許願襪只扣本活動禮物，卡崙蛋可孵化，雙頭目只結算一份', () => {
  const stash = normalizeAccountStash({ materials: { 7036: 5, 7555: 2 } });
  const crafted = craftStocking(stash, 2);
  expect(crafted.materials).toEqual({ 7219: 1, 7555: 2 });
  expect(consumeFestivalIncense(crafted, 'snow_festival').stash.materials).toEqual({ 7555: 2 });
  expect(snowGifts({ xmas_goblin: 1 })).toEqual([0, 0, 0]);
  expect(snowGifts({ xmas_goblin: 1, xmas_orc: 1, garm: 1 })).toEqual([1, 0, 1]);
  expect(settlePetRun({ pets: {} }, { eggs: [9150], seconds: 1, now: 1 }).pets['garm']).toBeDefined();
});

it('三種禮物只兌換自己的系列，重複兌換不扣庫存', () => {
  expect(SNOW_RECIPES.map(row => row.choices.length)).toEqual([15, 7, 6]);
  const stash = normalizeAccountStash({ materials: { 12355: 2 } });
  const empty = { owned: [], worn: {} };
  expect(redeemSnowCosmetic(stash, empty, 19543)).toBeUndefined();
  const result = redeemSnowCosmetic(stash, empty, 2236)!;
  expect(result.stash.materials).toEqual({ 12355: 1 });
  expect(result.cosmetics.owned).toEqual([2236]);
  expect(redeemSnowCosmetic(result.stash, result.cosmetics, 2236)).toBeUndefined();
});

it('玩具士兵卡不檢查距離，僅加成遠程物理傷害', () => {
  const ext = { xmasRangedPhysicalDamage: 0.08, xmasFrozenDamage: 0.25 };
  expect(snowCardFactor(ext, ['physical', 'projectile'], false)).toBe(1.08);
  expect(snowCardFactor(ext, ['physical', 'ranged_strike'], true)).toBeCloseTo(1.35);
  expect(snowCardFactor(ext, ['magic', 'projectile'], false)).toBe(1);
  expect(snowCardFactor(ext, ['physical', 'melee'], false)).toBe(1);
});

it('零裝備分數進入雪夜祭，掛襪後依序擊敗冰暴騎士和卡崙才結算', () => {
  const hero = createCharacter({
    name: '旅人', job: 'swordsman', slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats(),
  }, { id: 'snow', createdAt: 1, characters: [] });
  const config = prepareExpedition({
    stageId: 'snow_festival', gearScore: 0, character: { ...hero, level: 68 }, useIncense: true,
    stash: normalizeAccountStash(), difficulty: DEFAULT_DIFFICULTY, resuming: false, expandedContent: false,
  })!;
  const options = { seed: 1, debugEvents: true, walkGrid: null, isWalkable: () => true };
  const sim = startExpedition(config, options).simulator as DefaultBattleSimulator;
  const idle = { moveX: 0, moveY: 0 };
  expect(sim.waveState.script).toMatchObject({ mapId: 'xmas_fild01', stageTier: 4, runLengthSec: 1020 });
  expect(sim.waveState.script.bosses.map(b => b.t)).toEqual([150, 300, 450, 600, 720, 720, 840]);
  for (const t of [150, 300, 450, 600, 720, 840]) {
    sim.elapsedMs = t * 1000 - 10;
    sim.step(20, idle);
    if (t === 720) sim.step(20, idle);
    for (const mob of sim.monsters.filter(m => m.tier !== 'normal' && !m.dead)) sim.killMonster(mob);
  }
  expect(sim.mvpsDefeated).toEqual(['knight_of_windstorm']);
  expect(sim.summary).toBeNull();
  const resumed = startExpedition(config, options, sim.toSnapshot(1)).simulator as DefaultBattleSimulator;
  resumed.elapsedMs += 6000;
  resumed.step(20, idle);
  const rare = resumed.monsters.find(m => m.defId === 'garm')!;
  expect(rare).toBeDefined();
  resumed.killMonster(rare);
  resumed.checkVictoryCondition(20);
  resumed.checkVictoryCondition(30000);
  expect(resumed.summary).toMatchObject({ victory: true, mvpsDefeated: ['knight_of_windstorm', 'garm'] });
  expect(snowGifts(resumed.summary!.killsByMonster)).toEqual([5, 1, 1]);
});

it('忠誠卡崙寶寶的傷害與移動速度會套用到角色戰鬥數值', () => {
  const hero = createCharacter({ name: 'snow', job: 'swordsman', slot: 0,
    look: DEFAULT_CHARACTER_LOOK, stats: initialStats() }, { id: 'garm', createdAt: 1, characters: [] });
  const stash = normalizeAccountStash();
  const without = computeLoadoutStats({ character: hero, stash }).stats;
  const withPet = computeLoadoutStats({ character: { ...hero, pet: 'garm' }, stash,
    pets: { pets: { garm: { intimacy: 910, at: 1 } } } }).stats;
  expect(withPet.damageMult).toBeGreaterThan(without.damageMult);
  expect(withPet.speedMult).toBeGreaterThan(without.speedMult);
});
