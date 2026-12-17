/**
 * 量測普通狩獵及節慶關卡。角色取建議等級上緣，優先選核心技能與防禦道具。
 * node scripts/calibrate-monster-level.mjs <stageId|all> [種子數] [逗號分隔的職業] [search|current|倍率] [起始種子]
 * 預設搜尋接近七成的倍率。用 current 驗證正式表，指定倍率時可用「血量/傷害」分別試算。
 */
import { resolve } from 'node:path';
import { createStaticModuleLoader } from './load-static-module.mjs';
import { run, WEAPONS } from './card-balance/harness.mjs';

const load = createStaticModuleLoader(resolve(import.meta.dirname, '..'));
const { listWorldEntries } = load('src/game/stages/world-map.catalog.ts');
const { getStageLevelRange } = load('src/game/stages/stage.rules.ts');
const [stage, count = '4', roster = 'knight,wizard,hunter', mode = 'search', start = '1'] = process.argv.slice(2);
const jobs = roster.split(',');
const seeds = Number(count);
const first = Number(start);
const target = 0.7;
const entries = listWorldEntries(true).filter(e => e.gate && ['hunt', 'festival'].includes(e.mode)
  && (stage === 'all' || stage === e.stageId));
if (!entries.length) throw Error('請指定狩獵或節慶關卡，或使用 all。');
if (new Set(jobs).size !== jobs.length || jobs.some(job => !Object.hasOwn(WEAPONS, job))) {
  throw Error('請使用不重複且有配裝的職業。');
}
if (!Number.isInteger(seeds) || seeds < 1 || !Number.isInteger(first) || first < 1 || first + seeds > 2 ** 32) {
  throw Error('請指定有效的種子數與起始種子。');
}
const factors = mode.split('/').map(Number);
if (!['current', 'search'].includes(mode) &&
    (factors.length > 2 || factors.some(value => !Number.isFinite(value) || value <= 0))) {
  throw Error('倍率必須是正數。');
}

/** 逐職保留未結算場次。程式錯誤直接中止，避免以假敗場壓低倍率。 */
function measure(entry, level, tier, m) {
  const [hp, damage = hp] = m === undefined ? [] : String(m).split('/').map(Number);
  const byJob = {};
  let wins = 0;
  for (const job of jobs) {
    const counts = { victory: 0, death: 0, unfinished: 0 };
    for (let seed = first; seed < first + seeds; seed++) {
      const result = run({
        stageId: entry.stageId, job, tier, level, seed, monsterLevel: true, stageCalibration: true,
        calibration: m === undefined ? undefined : { hp, damage },
        strategy: 'defense', targetGs: entry.gate.gsMin || undefined,
      });
      counts[result.outcome]++;
    }
    byJob[job] = counts;
    wins += counts.victory;
  }
  return { m: m ?? 'current', rate: wins / (jobs.length * seeds), byJob };
}

for (const entry of entries) {
  const { stageId, gate } = entry;
  const level = getStageLevelRange(stageId).max;
  // 四階地圖仍採用裝備系統最高的三階基底，按該圖入場分數補詞綴。
  const tier = Math.min(3, gate.tier);
  const trace = [];
  if (mode === 'search') {
    let lo = 0.001;
    let hi = 3;
    for (let i = 0; i < 8; i++) {
      const m = Number(Math.sqrt(lo * hi).toPrecision(4));
      const sample = measure(entry, level, tier, m);
      trace.push(sample);
      if (sample.rate === target) break;
      if (sample.rate < target) hi = m;
      else lo = m;
    }
  } else {
    trace.push(measure(entry, level, tier, mode === 'current' ? undefined : mode));
  }
  const best = trace.reduce((a, b) => Math.abs(a.rate - target) <= Math.abs(b.rate - target) ? a : b);
  console.log(JSON.stringify({ stageId, level, tier, first, seeds, ...best, trace }));
}
