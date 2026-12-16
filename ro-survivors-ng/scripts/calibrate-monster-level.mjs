/**
 * 逐關校準怪物等級倍率：角色等級＝關卡最高建議等級、穿該階完整裝備，找出通關率約 70% 的血量／傷害倍率。
 * 樣本沿用卡片預算探針（每張卡傷害 +8%、寶箱優先防禦類消耗品），不是單純裸裝。
 * 用法：node scripts/calibrate-monster-level.mjs <stageId> [seeds=4] [jobs=knight,wizard,hunter]
 * 以對數二分搜尋 6 次，輸出一行 JSON。倍率同時乘在血量與傷害。
 */
import { resolve } from 'node:path';
import { createStaticModuleLoader } from './load-static-module.mjs';
import { run } from './card-balance/harness.mjs';

const root = resolve(import.meta.dirname, '..');
const load = createStaticModuleLoader(root);
const { listWorldEntries } = load('src/game/stages/world-map.catalog.ts');
const { getStageLevelRange } = load('src/game/stages/stage.rules.ts');
const [stageId, seedsArg, jobsArg] = process.argv.slice(2);
const seeds = Number(seedsArg || 4);
const jobs = (jobsArg || 'knight,wizard,hunter').split(',');
const entry = listWorldEntries(true).find(e => e.stageId === stageId && e.gate);
if (!entry) throw Error('找不到關卡 ' + stageId);
const level = Math.max(getStageLevelRange(stageId).max, 8);
const tier = entry.gate.tier <= 1 ? 1 : entry.gate.tier === 2 ? 2 : 3;

/** 勝率 = 勝場 / 場數，跨職業與種子合併。 */
function winRate(m) {
  let w = 0, n = 0;
  for (const job of jobs) for (let seed = 1; seed <= seeds; seed++) {
    n++;
    try {
      const r = run({ job, tier, level, stageId, seed, monsterLevel: true, calibration: { hp: m, damage: m },
        budget: { dmg: 0.08 }, strategy: 'defense', targetGs: entry.gate.gsMin || undefined });
      if (r.outcome === 'victory') w++;
    } catch { /* 未正常結算視為敗 */ }
  }
  return w / n;
}

let lo = Math.log(0.01), hi = Math.log(3), best = null, bestRate = -1;
const trace = [];
const rate1 = winRate(1);
trace.push([1, rate1]);
if (rate1 >= 0.7) { console.log(JSON.stringify({ stageId, level, tier, m: 1, rate: rate1, trace })); process.exit(0); }
best = 1; bestRate = rate1; hi = Math.log(1);
for (let i = 0; i < 6; i++) {
  const mid = Math.exp((lo + hi) / 2);
  const rate = winRate(mid);
  trace.push([Number(mid.toFixed(4)), rate]);
  if (Math.abs(rate - 0.7) < Math.abs(bestRate - 0.7)) { best = mid; bestRate = rate; }
  if (rate < 0.7) hi = Math.log(mid); else lo = Math.log(mid);
}
console.log(JSON.stringify({ stageId, level, tier, m: Number(best.toFixed(4)), rate: bestRate, trace }));
