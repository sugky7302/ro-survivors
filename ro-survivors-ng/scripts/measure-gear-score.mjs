import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { createStaticModuleLoader } from './load-static-module.mjs';

const root = resolve(fileURLToPath(new URL('../', import.meta.url)));
const planUrl = new URL('../../docs/equipment-tiering/PLAN.md', import.meta.url);
const jobs = ['swordsman', 'archer', 'mage'];
const slots = ['weapon', 'armor', 'shoes', 'acc1', 'garment', 'shield', 'head_top', 'acc2', 'head_mid', 'head_low'];
const names = ['粗糙', '普通', '優秀', '稀有', '史詩', '傳說', '遺物'];
const effectWeights = { minor: 0.25, gameplay: 1.25 };
const defaultSeed = 412;
const defaultSamples = 5400;
const maxSpreadExponent = 0.2;

// 依進度描述可穿戴欄數、已取得裝備的等級與品質。重複值表示相對抽樣權重。
const profiles = {
  prontera: [0, [1], [0]],
  sewer: [2, [1], [0, 0, 1]],
  sunken: [4, [1], [0, 1]],
  byalan: [6, [1], [1, 1, 2]],
  payon: [7, [1, 2], [1, 1, 2]],
  payon_cave: [8, [1, 2, 2], [1, 1, 2]],
  prt_castle: [9, [1, 2, 2], [1, 2]],
  geffen: [10, [2], [1, 2, 2]],
  goblin_camp: [10, [2, 2, 3], [2]],
  goblin_throne: [10, [2, 3], [2, 2, 3]],
  pyramid: [10, [2, 3, 3], [2, 3]],
  louyang: [10, [2, 2, 3], [2, 3, 3]],
  maze: [10, [2, 3, 3, 3, 3], [3, 3, 4]],
  orc_village: [10, [3], [3, 4]],
  toy_factory: [10, [3], [4, 4, 5]],
  deep_tide_rift: [10, [3], [4, 5, 5]],
};

/** 讀取規格第 11.2 節，防止工具另存一份脫節的目標。 */
export function readCurve(markdown) {
  const section = markdown.match(/^### 11\.2[^\n]*\n([\s\S]*?)(?=^### 11\.3)/m)?.[1] ?? '';
  const rows = section.split('\n').flatMap((line) => {
    const columns = line.split('|').slice(1, -1).map((column) => column.trim());
    const quality = names.indexOf(columns[0]) - 1;
    if (quality < -1 || columns.length !== 9) return [];
    const tier = Number(columns[1]);
    const multiplier = Number(columns[4]);
    const effect = Number(columns[6]);
    const target = Number(columns[8]);
    if (![1, 2, 3].includes(tier) || !(multiplier > 0) || effect < 0 || !Number.isInteger(target) || target <= 0) {
      throw new Error(`無效的 GS 曲線列 ${line}`);
    }
    return [{ quality, tier, multiplier, effect, target }];
  });
  if (rows.length !== 21 || new Set(rows.map(({ quality, tier }) => `${quality}:${tier}`)).size !== 21) {
    throw new Error('第 11.2 節須包含 21 組不重複的品質與裝備等級。');
  }
  return rows;
}

/** 以線性插值讀取已排序的分位數。 */
function percentile(ordered, fraction) {
  const position = (ordered.length - 1) * fraction;
  const start = Math.floor(position);
  return ordered[start] + (ordered[Math.ceil(position)] - ordered[start]) * (position - start);
}

/** 以線性插值取得 P10、P50 與 P90。傳入樣本順序可任意。 */
export function distribution(values) {
  if (values.length === 0) throw new Error('分布需要至少一筆樣本。');
  const ordered = [...values].sort((a, b) => a - b);
  return { p10: percentile(ordered, 0.1), median: percentile(ordered, 0.5), p90: percentile(ordered, 0.9) };
}

/** 扣除規格分給效果的點數，保留底材、詞綴與精煉的計分空間。 */
function intrinsicBudget(target) {
  return target.target - target.effect * target.multiplier * 3.3;
}

/** 用校準批的 P5 與 P95 定出疏密。保留 0.05 分，避免整數捨入超出允許帶。 */
export function fitCurve(values, target, upgradedValues = []) {
  const ordered = [...values].sort((a, b) => a - b);
  const center = percentile(ordered, 0.5);
  const upgraded = [...upgradedValues].sort((a, b) => a - b);
  const low = percentile(ordered, 0.05);
  const high = percentile(ordered, 0.95);
  const lowRatio = ((upgraded.length ? Math.min(low, percentile(upgraded, 0.05)) : low) + 1) / (center + 1);
  const highRatio = ((upgraded.length ? Math.max(high, percentile(upgraded, 0.95)) : high) + 1) / (center + 1);
  const budget = intrinsicBudget(target);
  const lowMargin = target.target - Math.ceil(target.target * 0.9) + 0.45;
  const highMargin = Math.floor(target.target * 1.1) - target.target + 0.45;
  const lowExponent = lowRatio < 1 ? Math.log(1 - lowMargin / budget) / Math.log(lowRatio) : Infinity;
  const highExponent = highRatio > 1 ? Math.log(1 + highMargin / budget) / Math.log(highRatio) : Infinity;
  return { center, exponent: Math.min(maxSpreadExponent, lowExponent, highExponent) };
}

/** 用原本各屬性的相對權重估算本體 GS，再按實際裝備效果加分。 */
export function projectIntrinsic(raw, effectPoints, target, { center, exponent }) {
  const weight = ((raw + 1) / (center + 1)) ** exponent;
  return Math.round(intrinsicBudget(target) * weight + effectPoints * target.multiplier * 3.3);
}

/** 載入正式擲骰、原有 GS 計算與關卡資料。JIT 只供 Node 解析匯入。 */
async function loadRules() {
  await import('@angular/compiler');
  const load = createStaticModuleLoader(root);
  return {
    item: load('src/entities/item/index.ts'),
    stage: load('src/entities/stage/index.ts'),
    gear: load('src/widgets/battle-arena/model/loot/loot-system.ts'),
    forge: load('src/entities/item/model/forge.data.ts'),
    random: load('src/widgets/battle-arena/model/deterministic-rng.ts'),
    equipment: load('src/widgets/character-panel/model/character-panel.rules.ts'),
  };
}

/** 按關卡等級建立掉落預覽的底材聯集。只收錄有裝備定義的 ID。 */
function makePools(rules) {
  const { item, stage, forge, equipment } = rules;
  const encounters = stage.getStageEncounters(true);
  const source = [new Set(), new Set(), new Set()];
  for (const map of stage.listStages(true)) {
    const encounterIds = [...map.monsters, ...map.minis.map(({ id }) => id), map.mvp.id];
    for (const monsterId of encounterIds) {
      for (const itemId of encounters[monsterId]?.gear ?? []) source[map.tier - 1].add(itemId);
    }
  }
  const eligible = (id) => item.EQUIPMENT_CATALOG[id] && !item.EQUIPMENT_CATALOG[id].starter &&
    !(forge.FORGE_PILOT.enabled && id === forge.FORGE_PILOT.itemId);
  const baseIds = [...new Set(source.flatMap((set) => [...set]))].filter(eligible).sort((a, b) => a - b);
  const byTier = source.map((set) => new Set([...set].filter(eligible)));
  const all = new Map();
  for (const job of jobs) {
    for (const slot of slots) {
      const ids = baseIds.filter((id) => item.canEquipInSlot(item.EQUIPMENT_CATALOG[id], slot) && equipment.canJobEquipItem(job, id));
      if (ids.length === 0) throw new Error(`找不到 ${job} 的 ${slot} 底材。`);
      all.set(`${job}:${slot}`, { ids, tiers: byTier.map((tier) => ids.filter((id) => tier.has(id))) });
    }
  }
  return { all, byTier, baseIds };
}

/** 從均勻分布的離散候選取一項。 */
function pick(entries, random) {
  return entries[Math.floor(random() * entries.length)];
}

/** 透過正式掉落入口建立樣本。粗糙使用固定品質路徑，其他品質使用一般路徑。 */
function measureDrop(rules, itemId, quality, tier, job, random, seed, index, upgrade = false) {
  const dropQuality = upgrade ? quality - 1 : quality;
  const uid = upgrade ? `gs-measurement-${seed}-${index}` : 'gs-measurement';
  let instance = rules.gear.rollDroppedGearInstance({
    uid, itemId, quality: dropQuality, tier, itemLevel: [10, 30, 60][tier - 1],
    fixedQuality: dropQuality === -1, affixPoolRules: 2, affixTierRules: 1, gearEffectRules: 1,
    skillLevelAffixRules: 1, rng: random,
  });
  if (upgrade) {
    const draft = rules.item.quoteGearUpgrade(instance);
    const choices = draft && Object.fromEntries([...draft.affixes, ...draft.effects].map(({ id, options }) =>
      [id, Math.floor(random() * options.length)]));
    const promoted = draft && rules.item.materializeGearUpgrade(draft, choices);
    if (!promoted) throw new Error(`無法升階底材 ${itemId} 至品質 ${quality}。`);
    instance = promoted;
  }
  if (instance.quality !== quality || instance.tier !== tier || instance.forge || instance.affixPoolRules !== 2) {
    throw new Error(`掉落 ${itemId} 未使用指定的品質、等級或九部位池。`);
  }
  const effects = rules.item.resolveGearEffects(instance.gearEffects);
  const intrinsic = (rules.item.scoreLegacyItemIntrinsic ?? rules.item.scoreItemIntrinsic)(instance, job);
  const displayed = (rules.item.calculateLegacyItemGearScore ?? rules.item.calculateItemGearScore)(instance, job);
  const production = rules.item.scoreItemIntrinsic(instance, job);
  const twoHanded = rules.item.isTwoHandedWeapon(rules.item.EQUIPMENT_CATALOG[itemId]);
  return {
    intrinsic, displayed, production, twoHanded,
    effects: effects.map(({ kind }) => kind),
    rolledAffixes: instance.affixes?.length ?? 0,
    tieredAffixes: instance.affixes?.filter(({ tier }) => tier !== undefined).length ?? 0,
  };
}

/** 依業種與九種底材部位分層。兩個飾品欄在單件樣本合併。 */
function drawCell(rules, pools, target, count, seed, upgrade = false) {
  const random = rules.random.createMulberry32(seed);
  const sampleSlots = slots.filter((slot) => slot !== 'acc2');
  return Array.from({ length: count }, (_, index) => {
    const job = jobs[index % jobs.length];
    const slot = sampleSlots[Math.floor(index / jobs.length) % sampleSlots.length];
    const pool = pools.all.get(`${job}:${slot}`);
    return measureDrop(rules, pick(pool.ids, random), target.quality, target.tier, job, random, seed, index, upgrade);
  });
}

/** 將一件裝備拆成已知效果點和原本的本體權重。 */
function proposedScore(sample, target, fit) {
  const points = sample.effects.reduce((sum, kind) => sum + effectWeights[kind], 0);
  return projectIntrinsic(sample.intrinsic, points, target, fit);
}

/** 回傳在規格允許帶內的樣本比例。 */
function inBand(values, target) {
  return values.filter((value) => Math.abs(value - target) <= target * 0.1).length / values.length;
}

/** 以兩批種子估計中心及評估曲線，避免用同一批資料驗收校準。 */
function measureCell(rules, pools, curve, count, seed) {
  const centerSeed = (seed ^ Math.imul(curve.tier, 0x9e3779b9) ^ Math.imul(curve.quality + 2, 0x85ebca6b)) >>> 0;
  const validationSeed = (centerSeed ^ 0x632be59b) >>> 0;
  const fit = drawCell(rules, pools, curve, count, centerSeed);
  const samples = drawCell(rules, pools, curve, count, validationSeed);
  const upgradeFitSeed = (centerSeed ^ 0x165667b1) >>> 0;
  const upgradeFit = curve.quality > -1 ? drawCell(rules, pools, curve, count, upgradeFitSeed, true) : [];
  const calibration = fitCurve(fit.map(({ intrinsic }) => intrinsic), curve, upgradeFit.map(({ intrinsic }) => intrinsic));
  const actual = samples.map(({ intrinsic }) => intrinsic);
  const projected = samples.map((sample) => proposedScore(sample, curve, calibration));
  const upgradeSeed = (centerSeed ^ 0xc2b2ae35) >>> 0;
  const upgrades = curve.quality > -1 ? drawCell(rules, pools, curve, count, upgradeSeed, true) : [];
  const upgrade = upgrades.map((sample) => proposedScore(sample, curve, calibration));
  return {
    ...curve, ...calibration, centerSeed, validationSeed, upgradeFitSeed, upgradeSeed,
    ...(upgrade.length && { upgraded: distribution(upgrade), upgradedInBand: inBand(upgrade, curve.target),
      upgradedRaw: distribution(upgrades.map(({ intrinsic }) => intrinsic)),
      upgradedProduction: distribution(upgrades.map(({ production }) => production)) }),
    intrinsic: distribution(actual),
    production: distribution(samples.map(({ production }) => production)),
    display: distribution(samples.map(({ displayed }) => displayed)),
    projected: distribution(projected),
    actualInBand: inBand(actual, curve.target),
    projectedInBand: inBand(projected, curve.target),
    rolledAffixes: distribution(samples.map(({ rolledAffixes }) => rolledAffixes)).median,
    tieredAffixes: distribution(samples.map(({ tieredAffixes }) => tieredAffixes)).median,
    minor: samples.reduce((sum, sample) => sum + sample.effects.filter((kind) => kind === 'minor').length, 0),
    gameplay: samples.reduce((sum, sample) => sum + sample.effects.filter((kind) => kind === 'gameplay').length, 0),
  };
}

/** 生成有合法部位與職業的參考配裝。被雙手武器或頭飾占用的欄位不重複計分。 */
function drawLoadout(rules, pools, cells, profile, job, random) {
  const [limit, tiers, qualities] = profile;
  const occupied = new Set();
  let score = 0;
  let projected = 0;
  let fallback = 0;
  for (const slot of slots) {
    if (occupied.size >= limit) break;
    if (occupied.has(slot)) continue;
    const tier = pick(tiers, random);
    const quality = pick(qualities, random);
    const pool = pools.all.get(`${job}:${slot}`);
    let candidates = pool.tiers[tier - 1];
    if (candidates.length === 0) {
      candidates = pool.ids;
      fallback++;
    }
    const itemId = pick(candidates, random);
    const sample = measureDrop(rules, itemId, quality, tier, job, random);
    const cell = cells.get(`${quality}:${tier}`);
    const projectedIntrinsic = proposedScore(sample, cell, cell);
    score += sample.displayed;
    projected += sample.twoHanded ? Math.round(projectedIntrinsic * rules.item.GS_TWO_HANDED_MULTIPLIER) : projectedIntrinsic;
    occupied.add(slot);
    if (sample.twoHanded) occupied.add('shield');
    for (const covered of rules.item.EQUIPMENT_CATALOG[itemId].covers ?? []) occupied.add(covered);
  }
  return { score, projected, fallback };
}

/** 用合成配裝的候選 GS 中位數估算門檻。取 5 的倍數，空裝起始關為 0。 */
function measureStage(rules, pools, cells, stage, count, seed) {
  const profile = profiles[stage.id];
  if (!profile) throw new Error(`請先在量測工具設定 ${stage.id} 的參考配裝。`);
  const random = rules.random.createMulberry32(seed);
  const rows = Array.from({ length: count }, (_, index) => drawLoadout(rules, pools, cells, profile, jobs[index % jobs.length], random));
  const current = distribution(rows.map(({ score }) => score));
  const projected = distribution(rows.map((row) => row.projected));
  return {
    stage: stage.id, currentMin: stage.legacyGsMin ?? stage.gsMin, liveMin: stage.gsMin, proposedMin: Math.round(projected.median / 5) * 5,
    slots: profile[0], tiers: profile[1], qualities: profile[2], current, projected,
    fallback: rows.reduce((sum, row) => sum + row.fallback, 0),
  };
}

/** 產生可序列化的實測結果。種子與樣本數固定時可重現。 */
export async function measure({ seed = defaultSeed, samples = defaultSamples } = {}) {
  if (!Number.isSafeInteger(samples) || samples < 27) throw new Error('每格至少需要 27 件，以涵蓋三個職業及九種底材。');
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) throw new Error('種子須為 32 位元無號整數。');
  const rules = await loadRules();
  const curve = readCurve(await readFile(planUrl, 'utf8'));
  const pools = makePools(rules);
  const rows = curve.map((cell) => measureCell(rules, pools, cell, samples, seed));
  const cells = new Map(rows.map((row) => [`${row.quality}:${row.tier}`, row]));
  const stageSamples = Math.min(1800, samples);
  const stages = rules.stage.listStages(true).map((stage, index) => measureStage(
    rules, pools, cells, stage, stageSamples, (seed ^ Math.imul(index + 1, 0x27d4eb2d)) >>> 0,
  ));
  return {
    seed, samples, stageSamples, maxSpreadExponent, baseItemCount: pools.baseIds.length,
    excludedPilot: rules.forge.FORGE_PILOT.enabled ? rules.forge.FORGE_PILOT.itemId : null,
    baseItemCountsByTier: pools.byTier.map((set) => set.size),
    rows, stages,
  };
}

/** 轉成可以直接貼進量測報告的 Markdown 表格。 */
export function measurementMarkdown(result) {
  const trio = ({ p10, median, p90 }) => [p10, median, p90].map((value) => +value.toFixed(1)).join('／');
  const percent = (ratio) => `${(ratio * 100).toFixed(1)}%`;
  const cells = result.rows.map((row) => `| ${names[row.quality + 1]} | ${row.tier} | ${row.target} | ${trio(row.intrinsic)} | ${trio(row.display)} | ${trio(row.projected)} | ${percent(row.actualInBand)} → ${percent(row.projectedInBand)} | ${row.center} | ${row.exponent.toFixed(4)} |`);
  const stages = result.stages.map((row) => `| ${row.stage} | ${row.currentMin} | ${row.liveMin} | ${row.proposedMin} | ${row.slots} | ${row.tiers.join('／')} | ${row.qualities.map((q) => names[q + 1]).join('／')} | ${trio(row.current)} | ${trio(row.projected)} | ${row.fallback} |`);
  return [
    `種子 \`${result.seed}\`。每格各 ${result.samples} 件校準和驗證樣本。每關 ${result.stageSamples} 組配裝。`,
    `一般掉落使用 ${result.baseItemCount} 個底材。等級 I／II／III 的底材數分別為 ${result.baseItemCountsByTier.join('／')}。`,
    '',
    '| 品質 | 裝備等級 | 規格目標 | 舊制本體 P10／P50／P90 | 舊制顯示 P10／P50／P90 | 候選本體 P10／P50／P90 | 帶內比例 | 校準中心 | 指數 |',
    '| --- | ---: | ---: | --- | --- | --- | --- | ---: |',
    ...cells, '',
    '| 品質 | 裝備等級 | 正式掉落 GS | 依 409b 升一階的正式 GS | 升階帶內比例 |',
    '| --- | ---: | --- | --- | ---: |',
    ...result.rows.map((row) => `| ${names[row.quality + 1]} | ${row.tier} | ${trio(row.production)} | ${row.upgradedProduction ? trio(row.upgradedProduction) : '—'} | ${row.upgraded ? percent(row.upgradedInBand) : '—'} |`), '',
    '| 關卡 | 舊門檻 | 正式門檻 | 樣本估計門檻 | 參考欄數 | 等級權重 | 品質權重 | 現行配裝 P10／P50／P90 | 候選配裝 P10／P50／P90 | 無同等級底材次數 |',
    '| --- | ---: | ---: | ---: | ---: | --- | --- | --- | --- | ---: |',
    ...stages, '',
  ].join('\n');
}

/** 讀取命令列參數並將量測寫至標準輸出。 */
async function main() {
  const { values } = parseArgs({ options: {
    seed: { type: 'string', default: String(defaultSeed) },
    samples: { type: 'string', default: String(defaultSamples) },
    format: { type: 'string', default: 'markdown' },
    help: { type: 'boolean' },
  } });
  if (values.help) {
    console.log('node scripts/measure-gear-score.mjs [--seed 412] [--samples 5400] [--format markdown|json]');
    return;
  }
  if (!['markdown', 'json'].includes(values.format)) throw new Error('輸出格式須為 markdown 或 json。');
  const result = await measure({ seed: Number(values.seed), samples: Number(values.samples) });
  console.log(values.format === 'json' ? JSON.stringify(result, null, 2) : measurementMarkdown(result));
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  await main();
}
