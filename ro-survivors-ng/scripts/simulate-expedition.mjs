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
const { allocateTalent, getJobTalents, talentCost } = load('src/game/talents/talent.rules.ts');
const { prepareExpedition } = load('src/game/modes/expedition/entry.ts');
const { computeCharacterGearScore } = load('src/game/equipment/stats/gear-score.ts');
const weapons = {
  knight: 1402, crusader: 1104, wizard: 1601, sage: 1550, hunter: 1701, bard: 1901, priest: 1601,
  monk: 1501, assassin: 1252, rogue: 1201, blacksmith: 1301, alchemist: 1301, star_gladiator: 1801, soul_linker: 1601,
};
export const jobs = Object.keys(weapons);

/** 依目錄順序使用本職點數預算，讓同專精的所有裝備、難度與種子共用相同解鎖。 */
export function sampleTalents(job, spec, budget = 10) {
  let talents = {};
  let spent = 0;
  for (const node of getJobTalents(job)) {
    if (node.branch !== spec) continue;
    const cost = talentCost(node);
    if (spent + cost > budget) continue;
    const result = allocateTalent(node.id, job, 10, talents, spec);
    if (!result.changed) continue;
    talents = result.talents;
    spent += cost;
    if (spent === budget) break;
  }
  if (!Object.keys(talents).length) throw Error('樣本沒有解鎖天賦 ' + job + '/' + spec);
  return talents;
}

const SAMPLE_OPTIONS = new Set([
  'job', 'spec', 'tier', 'difficulty', 'seed', 'stat', 'stageId', 'strategy', 'elixir', 'traceBoss', 'steer',
  'focusBoss', 'bossMovement', 'growthLevel', 'armor', 'legacyMvp', 'fixedSkills', 'legacyStar', 'dynamic',
  'monsterLevel', 'fullSet', 'calibration', 'coreSkill', 'researchSetup', 'checkpointMs',
]);

/**
 * 只用合成角色與合法職業武器。相同種子每次重建倉庫和亂數，避免跨場污染。
 * 傳入未支援的選項會拋出錯誤，避免對照組靜默跑出相同結果。
 */
export function sample(options, campaign) {
  const unknown = Object.keys(options).filter(key => !SAMPLE_OPTIONS.has(key));
  if (unknown.length) throw Error('不支援的模擬選項 ' + unknown.join(', '));
  const {
    job, spec, tier, difficulty, seed, stat, stageId = 'prontera', strategy = 'single', elixir, traceBoss, steer,
    focusBoss, bossMovement, growthLevel, armor, legacyMvp, fixedSkills, legacyStar, dynamic, monsterLevel, fullSet,
    calibration, coreSkill, researchSetup, checkpointMs,
  } = options;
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
  const stats = growthLevel && (monsterLevel || researchSetup) ? { str: 1, dex: 1, agi: 1, vit: 1, int: 1, luk: 1 }
    : { str: 10, dex: 10, agi: 10, vit: 10, int: 10, luk: 10 };
  if (stat) stats[stat] += 10;
  const level = growthLevel ?? 40;
  const equipped = tier ? { weapon: 'weapon' } : {};
  if (growthLevel) {
    const primary = ['wizard', 'sage', 'priest', 'soul_linker'].includes(job) ? 'int'
      : ['hunter', 'bard'].includes(job) ? 'dex' : 'str';
    // 以相同成本在主屬性、體力與敏捷之間分配，保留未滿一次加點的餘額。
    const order = [primary, 'vit', primary, 'agi', 'vit'];
    for (let pass = 0; pass < 99; pass++) {
      let changed = false;
      for (const key of order) {
        if (stats[key] >= 99) continue;
        stats[key]++;
        if (remainingStatPoints(level, stats) < 0) stats[key]--;
        else changed = true;
      }
      if (!changed) break;
    }
  }
  if (armor) {
    for (const [uid, id] of Object.entries({ head_top: 2207, armor: 2302, garment: 2502, shoes: 2402 })) {
      if (!canJobEquipItem(job, id)) throw Error('職業防具不符 ' + job);
      inventory.push({ ...inventory[0], uid, itemId: id, cards: Array(BASE_LIMITS[tier].cards).fill(null),
        baseProgress: { tier, fp: BASE_LIMITS[tier].fp, branch: 'defense' } });
      equipped[uid] = uid;
    }
  }
  if (fullSet && tier) {
    // 完整一階裝備：十個欄位都穿該階的裝備，強化與 FP 取該階上限，不插卡也不加詞綴。
    const slots = { head_top: 2256, head_mid: 2296, head_low: 2265, armor: 2311, shield: 2115, garment: 2507, shoes: 2418, acc1: 22847, acc2: 22847 };
    for (const [uid, id] of Object.entries(slots)) {
      if (equipped[uid] || !canJobEquipItem(job, id)) continue;
      inventory.push({ ...inventory[0], uid, itemId: id, cards: Array(BASE_LIMITS[tier].cards).fill(null),
        baseProgress: { tier, fp: BASE_LIMITS[tier].fp, branch: 'defense' } });
      equipped[uid] = uid;
    }
  }
  if (remainingStatPoints(level, stats) < 0) throw Error('樣本超出配點預算');
  const pool = jobSkillIds(job, { job });
  if (coreSkill && !pool.includes(coreSkill)) throw Error('核心不在職業技能池 ' + coreSkill);
  const preferred = new Set(getJobTalents(job).filter(node => node.branch === spec).map(node => node.learn));
  const core = coreSkill !== undefined ? coreSkill : pool.find(id => {
    if (spec !== undefined && !preferred.has(id) && getJobTalents(job).some(node => node.learn === id)) return false;
    const skill = ACTIVE_SKILL_SPECS[id];
    return skill && !skill.needsShield && !skill.weapons?.length && !id.startsWith('atk_');
  });
  const character = { ...hero, job, spec, promotion: job, level, jobLevel: 10, stats, talents: sampleTalents(job, spec, researchSetup ? 8 : 10),
    expedition: { core: core ?? null, banished: [] }, equipped };
  const settings = applyHuntLevel(DEFAULT_DIFFICULTY, difficulty);
  const hunt = prepareHunt(getWorldEntryForStage(stageId, true), settings);
  const entry = {
    character: campaign?.roster?.[0] ?? character, stageId, stash: campaign?.stash ?? normalizeAccountStash({ inventory }),
    difficulty: settings, expandedContent: true,
  };
  const config = researchSetup ? prepareExpedition({
    ...entry, resuming: false, useIncense: false, gearScore: computeCharacterGearScore(entry.character, entry.stash),
  }) : {
    ...entry, ...(hunt && { hunt }), standaloneBalanceRules: true,
    gearEffectRules: 2, skillLevelAffixRules: true, overflowRules: true,
  };
  if (!config) throw Error('研究樣本未通過正式入場');
  const { initial } = expeditionConfigs(config,
    { seed, rules: arenaVersionRules(), debugEvents: false, walkGrid: null, isWalkable: () => true });
  const priority = strategy === 'basic' ? ['basic'] : strategy === 'single' ? [core] : [];
  if (elixir) priority.unshift(elixir);
  const rules = { ...initial, ...(calibration && { levelCalibrationOverride: calibration }), ...(monsterLevel && { monsterLevelRules: true, dynamicLevelRules: false }), ...(dynamic && { dynamicLevelRules: true,
    character: { ...initial.character, stagesCleared: [stageId] } }), ...(legacyMvp && { mvpSkillRules: false }), ...(legacyStar && { starSkillRules: false }) };
  let checkpoint;
  const result = simulateExpedition(rules, {
    fixedSkills,
    ...(checkpointMs !== undefined && { checkpoint: { atMs: checkpointMs, record: value => { checkpoint = value; } } }),
    ...(strategy === 'attack-first' && { pickStrategy: strategy }),
    traceBoss, steer, focusBoss, bossMovement, priority, targetItem: campaign?.target ?? itemId,
    onSettled: campaign && (result => Object.assign(campaign, result)),
  });
  return checkpointMs === undefined ? result : { ...result, checkpoint };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  for (const stageId of ['prontera', 'pyramid']) {
    const input = { job: 'knight', spec: 0, tier: 1, difficulty: 'normal', seed: 42, stageId };
    console.log(JSON.stringify({ input, result: sample(input) }));
  }
}
