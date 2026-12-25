import { resolve } from 'node:path';
import { createStaticModuleLoader } from '../load-static-module.mjs';
import { outfit, WEAPONS } from '../card-balance/harness.mjs';

/** 載入正式遊戲規則。所有子模組共用同一份，避免目錄被重複編譯。 */
export const load = createStaticModuleLoader(resolve(import.meta.dirname, '../..'));
const { listWorldEntries } = load('src/game/stages/world-map.catalog.ts');
const { getStageLevelRange } = load('src/game/stages/stage.rules.ts');
const { BASE_AFFIX_STATS, BASE_LIMITS } = load('src/game/equipment/base-progress.ts');
const { affixTierBands } = load('src/game/items/affix-tiers.rules.ts');
const { affixEffectKey, innateEffectKeys } = load('src/game/equipment/affix-overlap.rules.ts');
const { computeCharacterGearScore } = load('src/game/equipment/stats/gear-score.ts');
const { initialStats, remainingStatPoints } = load('src/game/characters/index.ts');

export const JOBS = Object.keys(WEAPONS);
/** 三個成長階段、裝備基底及詞綴階級。一般掉落的詞綴最高為 T5。 */
export const PHASES = [
  { level: 40, tier: 2, affixTier: 3 }, { level: 70, tier: 3, affixTier: 4 }, { level: 99, tier: 3, affixTier: 5 },
];
const MAGIC = new Set(['wizard', 'sage', 'priest', 'soul_linker']);
const RANGED = new Set(['hunter', 'bard']);

/** 列出具有正式門檻的狩獵與節慶關卡，並附上建議等級上緣。 */
export const STAGES = listWorldEntries(true)
  .filter(entry => entry.gate && ['hunt', 'festival'].includes(entry.mode))
  .map(entry => ({ id: entry.stageId, gate: entry.gate, level: getStageLevelRange(entry.stageId).max }));

/** 取等級最接近且有 GS 門檻的關卡，用來對照標準配裝是否足以入場。 */
export function phaseGearScore(level) {
  const stages = STAGES.filter(stage => stage.gate.gsMin > 0);
  const gap = Math.min(...stages.map(stage => Math.abs(stage.level - level)));
  return Math.max(...stages.filter(stage => Math.abs(stage.level - level) === gap).map(stage => stage.gate.gsMin));
}

/** 回傳職業的主屬性。 */
export function primaryStat(job) {
  return MAGIC.has(job) ? 'int' : RANGED.has(job) ? 'dex' : 'str';
}

/** 依關卡校準沿用的順序分配全部點數，三個階段使用相同規則以便比較成長。 */
export function allocateStats(job, level) {
  const stats = initialStats();
  const primary = primaryStat(job);
  const order = [primary, 'vit', primary, 'agi', 'vit'];
  if (primary !== 'dex') order.push('dex');
  for (let changed = true; changed;) {
    changed = false;
    for (const key of order) {
      if (stats[key] >= 99) continue;
      stats[key]++;
      if (remainingStatPoints(level, stats) < 0) stats[key]--;
      else changed = true;
    }
  }
  return stats;
}

/** 指定裝備的合法詞綴，數值取該階中點。底材已有的屬性會跳過，結果符合正式掉落規則。 */
export function standardAffixes(itemId, job, phase) {
  const innate = innateEffectKeys(itemId, 2);
  const wanted = [primaryStat(job), 'vit', 'hp', 'crit', 'armor', 'agi', 'dex', 'cd'];
  return [...new Set(wanted)]
    .filter(stat => BASE_AFFIX_STATS.includes(stat) && !innate.has(affixEffectKey(stat)))
    .slice(0, BASE_LIMITS[phase.tier].affixes)
    .map(stat => {
      const [low, high] = affixTierBands(stat)[phase.affixTier - 1];
      return { stat, tier: phase.affixTier, value: (low + high) / 2 };
    });
}

/** 建立一組標準配裝。每次回傳獨立資料，呼叫端可直接改動。 */
export function createProfile(job, phase) {
  // 不使用共用工具的 targetGs。它會加入超出正式上限的護甲，使怪物幾乎無法造成傷害。
  const { character: base, core, stash } = outfit({
    job, tier: phase.tier, level: 40, jobLevel: 50, stats: initialStats(), fullSlots: true, quality: 3,
  });
  const inventory = stash.inventory.map(item => item.itemId && Object.values(base.equipped).includes(item.uid)
    ? { ...item, affixPoolRules: 2, affixes: standardAffixes(item.itemId, job, phase) } : item);
  const character = { ...base, level: phase.level, stats: allocateStats(job, phase.level) };
  const profile = { id: `${job}@${phase.level}`, job, ...phase, character, core, stash: { ...stash, inventory } };
  return { ...profile, gearScore: computeCharacterGearScore(character, profile.stash), gateGs: phaseGearScore(phase.level) };
}

/** 建立全部 42 組標準配裝。 */
export function createProfiles(jobs = JOBS, phases = PHASES) {
  return phases.flatMap(phase => jobs.map(job => createProfile(job, phase)));
}
