import { strict as assert } from 'node:assert';
import { resolve } from 'node:path';
import { createStaticModuleLoader } from './load-static-module.mjs';
import { sample, sampleTalents } from './simulate-expedition.mjs';

const load = createStaticModuleLoader(resolve(import.meta.dirname, '..'));
const { createCharacter, DEFAULT_CHARACTER_LOOK, initialStats, remainingStatPoints } = load('src/game/characters/index.ts');
const { normalizeAccountStash } = load('src/game/inventory/account-stash.ts');
const { canJobEquipItem } = load('src/game/equipment/loadouts/job-equipment.ts');
const { BASE_LIMITS } = load('src/game/equipment/base-progress.ts');
const { jobSkillIds } = load('src/game/skills/expedition-catalog.ts');
const { ACTIVE_SKILL_SPECS } = load('src/game/skills/skill-specs.catalog.ts');

/** 用同一名獵人比較防具。高等樣本只用於檢查能否到達終局，不納入單變量分析。 */
function outfit(level, tier, armor) {
  const hero = createCharacter({ name: 'Sample', slot: 0, job: 'archer', stats: initialStats(), look: DEFAULT_CHARACTER_LOOK },
    { id: 'simulation', characters: [], createdAt: 1 });
  const stats = { str: 10, dex: 10, agi: 10, vit: 10, int: 10, luk: 10 };
  if (level === 99) Object.assign(stats, { vit: 95, dex: 90, agi: 34 });
  assert.ok(remainingStatPoints(level, stats) >= 0);
  const spec = 0;
  const job = 'hunter';
  const core = jobSkillIds(job, { job, spec }).find(id => {
    const skill = ACTIVE_SKILL_SPECS[id];
    return skill && !skill.needsShield && !skill.weapons?.length && !id.startsWith('atk_');
  });
  const equipped = {};
  const limits = BASE_LIMITS[tier];
  const slots = { weapon: 1701, ...(armor && { head_top: 2207, armor: 2302, garment: 2502, shoes: 2402 }) };
  const inventory = Object.entries(slots).map(([uid, itemId]) => {
    assert.ok(canJobEquipItem(job, itemId));
    equipped[uid] = uid;
    return { uid, itemId, cards: Array(limits.cards).fill(null), affixes: [], quality: 2, tier, ilvl: 30,
      refine: limits.refine, baseProgress: { tier, fp: limits.fp, branch: uid === 'weapon' ? 'power' : 'defense' } };
  });
  const character = { ...hero, job, spec, promotion: job, level, jobLevel: 10, stats, equipped, talents: sampleTalents(job, spec),
    expedition: { core, banished: [] } };
  return { roster: [character], stash: normalizeAccountStash({ inventory }) };
}

for (let seed = 1; seed <= 20; seed++) {
  for (const [level, tier, armor] of [[40, 2, false], [40, 2, true], [99, 3, true]]) {
    const input = { seed, job: 'hunter', spec: 0, strategy: 'basic', tier, difficulty: 'normal' };
    const result = sample(input, outfit(level, tier, armor));
    const { outcome, elapsedMs, dps, kills, gold, bossFightMs } = result;
    console.log(JSON.stringify({ seed, level, tier, armor, outcome, elapsedMs, dps, kills, gold, bossFightMs }));
  }
}
