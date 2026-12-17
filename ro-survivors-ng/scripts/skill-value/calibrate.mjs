// 用卡片平衡探針的戰鬥模擬量測每招實際的施放頻率、每次施放命中數與每秒傷害，
// 對照 model.mjs 的預測。只讀資料，不改任何數值。
//   node scripts/skill-value/calibrate.mjs seeds=2 > /tmp/calibration.jsonl
import { run } from '../card-balance/harness.mjs';
import { createStaticModuleLoader } from '../load-static-module.mjs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../..');
const load = createStaticModuleLoader(root);
const { ACTIVE_SKILL_SPECS } = load('src/game/skills/skill-specs.catalog.ts');
const { ZERO_DAMAGE_SKILL_IDS } = load('src/game/combat/battle-constants.ts');
const { ADVANCED_SKILLS } = load('src/game/skills/advanced-skills.catalog.ts');
const args = Object.fromEntries(process.argv.slice(2).map(a => a.split('=')));
const seeds = +args.seeds || 2;
const only = args.only ? args.only.split(',') : undefined;

/** 基礎職業對應用來施放的二轉職業。傷害係數只和技能有關，職業只負責裝備與屬性。 */
const HOST = { swordsman: 'knight', mage: 'wizard', archer: 'hunter', acolyte: 'priest', thief: 'assassin',
  merchant: 'blacksmith', taekwon: 'star_gladiator', ninja: 'assassin', gunslinger: 'hunter' };
const { getJobSkillPool } = load('src/game/skills/job-skill-pool.catalog.ts');
const jobOf = {};
for (const job of Object.keys(HOST)) for (const id of getJobSkillPool(job)) jobOf[id] = HOST[job];
const { TALENT_CATALOG } = load('src/game/talents/talents.catalog.ts');
for (const node of Object.values(TALENT_CATALOG)) {
  const id = node.learn ?? node.start?.skill;
  if (id && !jobOf[id]) jobOf[id] = HOST[node.job] ?? node.job;
}
for (const [id, a] of ADVANCED_SKILLS) jobOf[id] = a.job;

const ids = Object.values(ACTIVE_SKILL_SPECS)
  .filter(s => !s.id.startsWith('atk_') && !ZERO_DAMAGE_SKILL_IDS.has(s.id) && !['buff', 'control'].includes(s.type) && !s.tags.includes('healing'))
  .map(s => s.id).filter(id => !only || only.includes(id));

for (const id of ids) {
  for (let seed = 1; seed <= seeds; seed++) {
    let sim; const stat = { hits: 0, damage: 0 };
    let first = -1, last = 0, firstCasts = 0, lastCasts = 0;
    try {
      const result = run({ job: jobOf[id] ?? 'knight', forceSkill: id, seed, difficulty: 'normal', strategy: 'single',
        tickHook(s) {
          if (!sim) {
            sim = s;
            const orig = s.applyRawDamageToMonster.bind(s);
            s.applyRawDamageToMonster = (m, amount, crit, skillId, ...rest) => {
              if (skillId === id) { stat.hits++; stat.damage += amount; }
              return orig(m, amount, crit, skillId, ...rest);
            };
          }
          const slot = s.skills.find(x => x.id === id);
          if (slot && slot.casts > 0) {
            if (first < 0) { first = s.elapsedMs; firstCasts = slot.casts; }
            last = s.elapsedMs; lastCasts = slot.casts;
          }
        } });
      const slot = sim?.skills.find(x => x.id === id);
      console.log(JSON.stringify({ id, seed, learned: !!slot, casts: slot?.casts ?? 0, hits: stat.hits, damage: Math.round(stat.damage),
        activeSec: first < 0 ? 0 : (last - first) / 1000, castsInWindow: lastCasts - firstCasts, outcome: result.outcome }));
    } catch (error) {
      console.log(JSON.stringify({ id, seed, error: String(error).slice(0, 120) }));
    }
  }
}
