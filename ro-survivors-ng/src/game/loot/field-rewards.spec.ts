import { expect, it } from 'vitest';
import { createMulberry32 } from '@engine';
import { fieldRewardStats, luckRewards } from '../characters/stats/expedition-stats';
import { DEFAULT_DIFFICULTY, applyHuntLevel, fieldTable, HUNT_LEVELS } from '../difficulty';
import { normalizeAccountStash } from '../inventory/account-stash';
import { adjustDiscoveryWeights } from '../progression/expedition-quality';
import { prepareHunt } from '../modes/expedition/hunt';
import { getWorldEntryForStage, listWorldEntries } from '../stages/world-map.catalog';
import { evaluateWorldEntry } from '../stages/world-map.rules';
import { rollFieldGear, salvageableShards } from './field-gear';
import { MVP_LEGENDARY, grantField, materialChance, rollMvpRewards, settleField } from './field-rewards';
import { huntPool } from './hunt-drops';

const entry = getWorldEntryForStage('geffen')!;
const hunt = prepareHunt(entry, applyHuntLevel(DEFAULT_DIFFICULTY, 'hell6'))!;
const field = { hunt, stage: entry.stageId, seed: 3, kills: 10000, gear: [], victory: true,
  mvps: [entry.gate!.mvp.id], auto: false, materials: 0, exalted: 0 };

it('四種難度沿用普通、噩夢與最高地獄的掉落表，裝備分數差一點不能滿足門檻', () => {
  expect(HUNT_LEVELS.map(fieldTable)).toEqual([1, 1, 2, 4]);
  const gated = listWorldEntries(true).find(e => e.gate?.gsMin)!;
  const gearScore = gated.gate!.gsMin!;
  expect(evaluateWorldEntry({ jobLevel: 1, gearScore: gearScore - 1 }, gated).gsOk).toBe(false);
  expect(evaluateWorldEntry({ jobLevel: 1, gearScore }, gated).gsOk).toBe(true);
  expect(settleField({ ...field, stage: 'prontera' })).toBeUndefined();
});

it('各狩獵地圖有可用的 MVP 裝備來源', () => {
  const missing = listWorldEntries(true).filter(e => {
    const h = prepareHunt(e, applyHuntLevel(DEFAULT_DIFFICULTY, 'hell6'));
    if (!h || !e.gate?.mvp) return false;
    return !huntPool(e.entryId, e.gate.mvp.id, !!e.gate.expanded, h.selection.version).equipment.length;
  });
  expect(missing.map(e => e.stageId)).toEqual([]);
});

it('幸運 100 與貪婪相加，升階石單次套用尋寶，MVP 裝備固定', () => {
  const luck = luckRewards(100);
  const weights = [95, 5];
  adjustDiscoveryWeights(weights, 1, luck.discoveryBonus);
  expect(weights).toEqual([95, 6]);
  const rewards = fieldRewardStats({ zenyMult: 1, luckGoldBonus: luck.goldBonus, luckDiscoveryBonus: luck.discoveryBonus, gearDiscovery: 0 }, 0.1);
  expect(rewards.zenyMult).toBeCloseTo(1.4);
  expect(rewards.discovery).toBeCloseTo(0.2);
  expect(materialChance(0.05, luck.discoveryBonus)).toBeCloseTo(0.06);
  const base = settleField(field)!;
  expect(Object.values(base.rewards.affixShards).reduce((a, b) => a + b, 0)).toBe(100);
  const stash = grantField(normalizeAccountStash({}), base.rewards, 'run');
  expect(stash.materials).toEqual(base.rewards.materials);
  expect(stash.settledRunIds).toEqual(['run']);
  const origins = new Set();
  for (let seed = 0; seed < 1000; seed++) {
    const input = { ...field, kills: 100, seed };
    const normal = settleField(input)!;
    const lucky = settleField({ ...input, materials: 0.2 })!;
    expect(lucky.gear).toEqual(normal.gear);
    for (const item of normal.gear) origins.add(item.mvpOrigin);
    expect(settleField({ ...input, victory: false })!.gear).toEqual([]);
  }
  expect(origins).toEqual(new Set(['fixed', 'exalted']));
});

it('噩夢無崇高，地獄限單 T6，深淵可出雙 T7', () => {
  /** 強制命中所有已開放的掉落。 */
  const zero = () => 0;
  expect(rollMvpRewards(1, 100, zero)).toEqual({ fixed: false, ranks: [] });
  expect(rollMvpRewards(2, 100, zero).ranks).toEqual([]);
  expect(rollMvpRewards(3, 0, zero)).toEqual({ fixed: false, ranks: [6] });
  expect(rollMvpRewards(4, 0, zero)).toEqual({ fixed: true, ranks: [7, 7] });
  for (const tier of [1, 2, 3] as const) {
    const gear = rollFieldGear('item', 1104, 3, tier, 1, 10, () => 0.9999);
    expect(gear.affixes).toHaveLength(tier === 1 ? 2 : 4);
    for (const affix of gear.affixes!) expect(affix).toMatchObject({ tier: tier === 1 ? 3 : 5 });
  }
});

it('勾選後分解稀有以下與低 FP 史詩，保護特殊物品與已鑲嵌物品', () => {
  const rare = rollFieldGear('a', 1104, 2, 3, 1, 0, createMulberry32(1));
  const epic = rollFieldGear('b', 1104, 3, 3, 1, 0, () => 0);
  const gear = [rare, epic];
  expect(settleField({ ...field, victory: false, gear })?.gear).toEqual(gear);
  const result = settleField({ ...field, kills: 0, victory: false, gear, auto: true })!;
  const kept = settleField({ ...field, kills: 0, victory: false, gear, auto: true, protectedUids: new Set([rare.uid]) })!;
  expect(kept.gear).toEqual([rare]);
  expect(kept.zeny).toBe(10);
  expect(result.zeny).toBe(20);
  expect(result.gear).toEqual([]);
  expect(Object.values(result.rewards.affixShards).reduce((a, b) => a + b, 0)).toBe(6);
  for (const patch of [{ quality: 4 }, { safe: true }, { cards: [4001] },
    { baseProgress: { ...epic.baseProgress!, fp: 3 } }, { gearEffects: ['stigmata'] }, { mvpOrigin: 'exalted' as const }]) {
    expect(salvageableShards({ ...epic, ...patch })).toBeUndefined();
  }
});

it('各圖首領的固定傳奇組合彼此不同且不提供分裂', () => {
  const ids = new Set(listWorldEntries(true).flatMap(e => e.gate?.mvp ? [e.gate.mvp.id] : []));
  const sets = [...ids].map(id => [...MVP_LEGENDARY[id]].sort().join('/'));
  expect(new Set(sets).size).toBe(ids.size);
  expect(sets.join('/')).not.toContain('skyrend');
});

it('已停用的技能等級碎片不再掉落，濃縮礦石仍會掉落', () => {
  const dropped = new Set<number>();
  for (let seed = 0; seed < 200; seed++) {
    const { rewards } = settleField({ ...field, kills: 3000, seed })!;
    expect(Object.keys(rewards.affixShards).some(key => key.startsWith('skillLevel.'))).toBe(false);
    Object.keys(rewards.materials).map(Number).forEach(id => dropped.add(id));
  }
  expect(dropped.has(7619)).toBe(true);
  expect(dropped.has(7620)).toBe(true);
});
