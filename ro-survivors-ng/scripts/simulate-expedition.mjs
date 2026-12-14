import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createStaticModuleLoader } from './load-static-module.mjs';

const root = resolve(import.meta.dirname, '..');
const load = createStaticModuleLoader(root);
const { simulateExpedition } = load('src/game/testing/expedition-simulation.ts');
const { createCharacter, DEFAULT_CHARACTER_LOOK, initialStats, remainingStatPoints } = load('src/game/characters/index.ts');
const { normalizeAccountStash } = load('src/game/inventory/account-stash.ts');
const { getWorldEntryForStage } = load('src/game/stages/world-map.catalog.ts');
const { prepareHunt } = load('src/game/modes/expedition/hunt.ts');
const { applyHuntLevel } = load('src/game/difficulty/hunt-rewards.ts');
const { DEFAULT_DIFFICULTY } = load('src/game/difficulty/difficulty.catalog.ts');
const { arenaVersionRules, expeditionConfigs } = load('src/game/modes/expedition/expedition-config.ts');
const { canJobEquipItem } = load('src/game/equipment/loadouts/job-equipment.ts');
const { BASE_LIMITS } = load('src/game/equipment/base-progress.ts');
const { getBaseJob } = load('src/game/jobs/jobs.rules.ts');
const { jobSkillIds } = load('src/game/skills/expedition-catalog.ts');
const { ACTIVE_SKILL_SPECS } = load('src/game/skills/skill-specs.catalog.ts');
const weapons = {
  knight: 1402, crusader: 1104, wizard: 1601, sage: 1550, hunter: 1701, bard: 1901, priest: 1601,
  monk: 1501, assassin: 1252, rogue: 1201, blacksmith: 1301, alchemist: 1301, star_gladiator: 1801, soul_linker: 1601,
};
export const jobs = Object.keys(weapons);

/** 依目錄分配本職十點。指定分類時重現舊配點，省略時輪流取各分類。 */
export function sampleTalents(job, spec) {
  let talents = {};
  const nodes = getJobTalents(job);
  const groups = [...new Set(nodes.map(node => node.branch))].map(branch => nodes.filter(node => node.branch === branch));
  const candidates = spec === undefined
    ? Array.from({ length: Math.max(...groups.map(group => group.length)) }, (_, i) =>
        groups.flatMap(group => group.slice(i, i + 1))).flat()
    : nodes.filter(node => node.branch === spec);
  for (const node of candidates) {
    const result = allocateTalent(node.id, job, 10, talents);
    if (result.changed) talents = result.talents;
    if (Object.values(talents).reduce((sum, cost) => sum + cost, 0) === 10) break;
  }
  if (!Object.keys(talents).length) throw Error('樣本沒有解鎖天賦 ' + job + '/' + spec);
  return talents;
}

/** 只用合成角色與合法職業武器。相同種子每次重建倉庫和亂數，避免跨場污染。 */
export function sample({ job, spec, tier, difficulty, seed, stat, stageId = 'prontera', strategy = 'single', elixir,
  coreSkill, traceBoss, steer, focusBoss, bossMovement, growthLevel, armor, legacyMvp, legacyBranch, fixedSkills, legacyStar }, campaign) {
  const base = getBaseJob(job);
  const hero = createCharacter({ name: 'Sample', slot: 0, job: base, stats: initialStats(), look: DEFAULT_CHARACTER_LOOK },
    { id: 'simulation', characters: [], createdAt: 1 });
  const itemId = weapons[job];
  if (!canJobEquipItem(job, itemId)) throw Error('職業武器不符 ' + job);
  const inventory = tier ? [{
    itemId, uid: 'weapon', cards: Array(BASE_LIMITS[tier].cards).fill(null), affixes: [], quality: 2, tier,
    refine: BASE_LIMITS[tier].refine, ilvl: 30, baseProgress: {
      tier, fp: BASE_LIMITS[tier].fp, ...(tier > 1 && { branch: 'power' }),
    },
  }] : [];
  const stats = { str: 10, dex: 10, agi: 10, vit: 10, int: 10, luk: 10 };
  if (stat) stats[stat] += 10;
  const level = 40;
  if (remainingStatPoints(level, stats) < 0) throw Error('樣本超出配點預算');
  const pool = jobSkillIds(job, { job });
  if (coreSkill && !pool.includes(coreSkill)) throw Error('核心不在職業技能池 ' + coreSkill);
  const preferred = new Set(getJobTalents(job).filter(node => node.branch === spec).map(node => node.learn));
  const core = coreSkill !== undefined ? coreSkill : pool.find(id => {
    if (spec !== undefined && !preferred.has(id) && getJobTalents(job).some(node => node.learn === id)) return false;
    const skill = ACTIVE_SKILL_SPECS[id];
    return skill && !skill.needsShield && !skill.weapons?.length && !id.startsWith('atk_');
  });
  const character = { ...hero, job, promotion: job, level, jobLevel: 10, stats, talents: sampleTalents(job, spec),
    expedition: { core: core ?? null, banished: [] }, equipped };
  const settings = applyHuntLevel(DEFAULT_DIFFICULTY, difficulty);
  const hunt = prepareHunt(getWorldEntryForStage(stageId, true), settings);
  const { initial } = expeditionConfigs({
    character: campaign?.roster?.[0] ?? character, stageId, stash: campaign?.stash ?? normalizeAccountStash({ inventory }), difficulty: settings,
    expandedContent: true, ...(hunt && { hunt }), standaloneBalanceRules: true,
    gearEffectRules: 2, skillLevelAffixRules: true, overflowRules: true,
  }, { seed, rules: arenaVersionRules(), debugEvents: false, walkGrid: null, isWalkable: () => true });
  const priority = strategy === 'basic' ? ['basic'] : strategy === 'single' ? [core] : [];
  if (elixir) priority.unshift(elixir);
  const rules = { ...initial, ...(legacyBranch && { mvpBranch: undefined }), ...(legacyMvp && { mvpSkillRules: false }), ...(legacyStar && { starSkillRules: false }) };
  return simulateExpedition(rules, {
    fixedSkills,
    traceBoss, steer, focusBoss, bossMovement, priority, targetItem: campaign?.target ?? itemId,
    onSettled: campaign && (result => Object.assign(campaign, result)),
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  for (const stageId of ['prontera', 'pyramid']) {
    const input = { job: 'knight', spec: 0, tier: 1, difficulty: 'normal', seed: 42, stageId };
    console.log(JSON.stringify({ input, result: sample(input) }));
  }
}
