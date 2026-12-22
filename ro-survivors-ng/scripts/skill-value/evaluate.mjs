// 技能與天賦價值評估：讀取 develop 的資料，依 docs/skill-value/PLAN.md 的公式算分。
// 只讀資料，不改任何數值。用法：
//   node scripts/skill-value/evaluate.mjs            # 寫出 docs/skill-value/TABLES.md 與 scores.json
//   node scripts/skill-value/evaluate.mjs --print    # 只印摘要
import { createStaticModuleLoader } from '../load-static-module.mjs';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { PARAMS, skillScore, talentValue, median, sourceOf } from './model.mjs';

const root = resolve(import.meta.dirname, '../..');
const load = createStaticModuleLoader(root);
const { ACTIVE_SKILL_SPECS } = load('src/game/skills/skill-specs.catalog.ts');
const { skillLevelValue } = load('src/game/skills/skills.rules.ts');
const { standaloneSkillDamageScale } = load('src/game/skills/rules/standalone-balance.ts');
const { ZERO_DAMAGE_SKILL_IDS } = load('src/game/combat/battle-constants.ts');
const { ADVANCED_SKILLS } = load('src/game/skills/advanced-skills.catalog.ts');
const { TALENT_CATALOG } = load('src/game/talents/talents.catalog.ts');
const rules = load('src/game/talents/talent.rules.ts');
const { TALENT_EFFECT_DETAILS } = load('src/game/talents/talent-effects.catalog.ts');
const { getJobSkillPool } = load('src/game/skills/job-skill-pool.catalog.ts');

const { skillCardDamageBonus } = load('src/game/skills/rules/skill-card-damage.ts');

const env = { skillCardDamageBonus, ACTIVE_SKILL_SPECS, skillLevelValue, standaloneSkillDamageScale, ZERO_DAMAGE_SKILL_IDS, ADVANCED_SKILLS };

// 1. 技能分數
const rows = [];
for (const spec of Object.values(ACTIVE_SKILL_SPECS)) {
  const row = skillScore(spec, env);
  rows.push({ id: spec.id, name: spec.name, source: sourceOf(spec.id, ADVANCED_SKILLS), ...row });
}
const damaging = rows.filter(r => r.kind === 'damage' && r.source !== 'basic');
const ref = median(damaging.map(r => r.raw));
for (const r of rows) r.sp = r.raw === undefined ? undefined : (r.raw / ref) * 100;
const scoreOf = Object.fromEntries(rows.filter(r => r.sp !== undefined).map(r => [r.id, r]));

// 2. 天賦價值（只算現行可抽的卡，效果等級固定為 1）
const talents = [];
for (const node of Object.values(TALENT_CATALOG)) {
  if (!rules.isPoolTalent(node)) continue;
  const result = talentValue(node, TALENT_EFFECT_DETAILS[node.id], { ...env, scoreOf, rows, ref, rarity: rules.talentRarity(node) });
  talents.push({
    id: node.id, job: node.job, rarity: rules.talentRarity(node), cost: rules.talentCost(node),
    skill: node.mod?.skill ?? node.learn ?? node.start?.skill, ...result,
  });
}
// 技能歸屬職業：一轉技能池優先，其次天賦節點的 learn／mod.skill，最後進階技能自帶 job。
const jobOf = {};
for (const node of Object.values(TALENT_CATALOG)) {
  const id = node.learn ?? node.start?.skill;
  if (id && !jobOf[id]) jobOf[id] = node.job;
}
for (const job of ['swordsman', 'mage', 'archer', 'acolyte', 'thief', 'merchant', 'taekwon', 'ninja', 'gunslinger']) {
  for (const id of getJobSkillPool(job)) jobOf[id] = job;
}
for (const [id, adv] of ADVANCED_SKILLS) jobOf[id] = adv.job;
for (const r of rows) r.job = jobOf[r.id];
const out = { params: PARAMS, ref, rows, talents };
if (process.argv.includes('--print')) {
  console.log('參考值（可傷害技能原始分中位數）', ref.toFixed(2), '共', damaging.length, '招');
  console.log(rows.filter(r => r.sp).sort((a, b) => b.sp - a.sp).slice(0, 15).map(r => `${r.id} ${r.sp.toFixed(0)}`).join(' | '));
  console.log('天賦', talents.length, '自動估值', talents.filter(t => t.method === 'auto').length);
} else {
  const dir = resolve(root, '../docs/skill-value');
  mkdirSync(dir, { recursive: true });
  writeFileSync(resolve(dir, 'scores.json'), JSON.stringify(out, null, 1));
  const { renderTables } = await import('./report.mjs');
  writeFileSync(resolve(dir, 'TABLES.md'), renderTables(out, getJobSkillPool));
  console.log('已寫出 docs/skill-value/TABLES.md 與 scores.json');
}
