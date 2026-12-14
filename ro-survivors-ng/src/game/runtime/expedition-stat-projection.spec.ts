import { expect, it } from 'vitest';
import type { ExpeditionRecord } from '../saves/run-session';
import { expeditionHp, projectExpeditionStats } from './expedition-stat-projection';

const sample: ExpeditionRecord = {
  v: 2, settlements: [], inventory: { gear: [], materials: {} },
  character: {
    id: 'mage1', level: 5, job: 'mage', jobLevel: 5, talents: {}, equipped: {},
    stats: { str: 1, agi: 1, vit: 1, int: 1, dex: 1, luk: 90 },
    selection: { core: null, banished: [] },
  },
  battle: {
    rules: 2, id: 'battle1', stage: 'prontera', rng: 20261214, weights: { firebolt: 100 },
    level: 1, hp: 60, elapsedMs: 0, kills: 0, events: [], skills: [],
    basic: { id: 'atk_staff', castMs: 0, actionMs: 0, cooldownMs: 0 },
    items: [{ id: 'd_luk', values: [1, 2] }, { id: 'd_vit', values: [4, 5] }],
  },
};

const modifiers = {
  flatHp: 20, atk: 0, matk: 80, def: 0, mdef: 0, regen: 0, potionBonus: 0,
  gear: { luk: 5 }, talents: { luk: 4 },
};

it('法師合計角色、裝備、天賦與多次料理，讀檔不會再次加成', () => {
  const lobby = projectExpeditionStats({ ...sample, battle: null }, modifiers);
  const run = projectExpeditionStats(sample, modifiers);
  expect(lobby.totals.luk).toBe(99);
  expect(run).toMatchObject({ totals: { luk: 102, vit: 10 }, regen: 0, maxHp: 132, potionMult: 1.2 });
  expect(run.goldBonus).toBeCloseTo(0.003 * (100 + 200 / 102), 10);
  expect(projectExpeditionStats({ ...sample, battle: { ...sample.battle!, level: 200 } }, modifiers)).toEqual(run);
  expect(projectExpeditionStats(JSON.parse(JSON.stringify(sample)), modifiers)).toEqual(run);
  expect(expeditionHp(60, run.maxHp, lobby.maxHp)).toBe(71);
  expect(expeditionHp(71, run.maxHp)).toBe(71);
  expect(expeditionHp(0, run.maxHp, lobby.maxHp)).toBe(0);
  expect(expeditionHp(132, lobby.maxHp, run.maxHp)).toBe(121);
});
