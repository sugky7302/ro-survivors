// 試算 Job 點數改成「依增益定價」的結果。只讀 scores.json，不改任何數值。
//   node scripts/skill-value/reprice.mjs   # 寫出 docs/skill-value/REPRICE.md
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const docs = resolve(import.meta.dirname, '../../../docs/skill-value');
const out = JSON.parse(readFileSync(resolve(docs, 'scores.json'), 'utf8'));
const branches = JSON.parse(readFileSync(resolve(import.meta.dirname, '../../src/game/talents/data/talent-branches.data.json'), 'utf8'));
const ladder = out.params.cardLadder;

/** 以對數距離找最接近的傷害卡階梯，換成點數 1～5；增益低於第一階的 0.7 倍一律 1 點。 */
function priceOf(gain) {
  if (!(gain > 0)) return 1;
  let best = 0;
  for (let i = 1; i < ladder.length; i++) {
    if (Math.abs(Math.log(gain / ladder[i])) < Math.abs(Math.log(gain / ladder[best]))) best = i;
  }
  return best + 1;
}

/** 可以依增益定價的方法。其他維持現行點數，等人工評分。 */
const priced = new Set(['auto', 'auto+template']);
const rows = out.talents.map(t => ({ ...t, next: priced.has(t.method) && t.gain > 0 ? priceOf(t.gain) : t.cost, repriced: priced.has(t.method) && t.gain > 0 }));

const lines = ['# Job 點數依增益定價試算（自動產生）', '',
  '只試算，不改數值。公式見 [PLAN.md](PLAN.md) 第 6 節。增益換算見 `model.mjs`，階梯為 +20/25/30/40/60%。', '',
  `可重定價的天賦：${rows.filter(r => r.repriced).length} / ${rows.length} 張。其餘（純機制、純學習、經濟、無效果）維持現行點數。`, ''];

const delta = {};
for (const r of rows.filter(x => x.repriced)) { const d = r.next - r.cost; delta[d] = (delta[d] ?? 0) + 1; }
lines.push('## 點數變動分布（新 − 舊）', '', '| 變動 | 張數 |', '| ---: | ---: |');
for (const d of Object.keys(delta).map(Number).sort((a, b) => a - b)) lines.push(`| ${d > 0 ? '+' : ''}${d} | ${delta[d]} |`);
lines.push('');

lines.push('## 各職業總成本與可買張數', '',
  '可買張數＝用點數上限（一轉 50、二轉 50、三階 70）依「增益÷點數」由高到低買，能買到的張數占比，和同上限下現行點數的比較。', '',
  '| 職業 | 階 | 上限 | 張數 | 現行總點 | 新總點 | 現行可買 | 新可買 | 現行可買增益合計% | 新可買增益合計% |', '| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |');
const byJob = {};
for (const r of rows) (byJob[r.job] ??= []).push(r);
/** 貪婪購買：依性價比由高到低，回傳張數與增益合計。 */
function buy(list, key, cap) {
  const sorted = [...list].filter(r => r.gain > 0).sort((a, b) => b.gain / b[key] - a.gain / a[key]);
  let spent = 0; let count = 0; let gain = 0;
  for (const r of sorted) { if (spent + r[key] <= cap) { spent += r[key]; count++; gain += r.gain; } }
  return { count, gain };
}
for (const [job, list] of Object.entries(byJob)) {
  const rank = branches.jobMeta[job]?.rank ?? 1;
  const cap = branches.rankPointCaps[String(rank)] ?? 50;
  const a = buy(list, 'cost', cap); const b = buy(list, 'next', cap);
  lines.push(`| ${job} | ${rank} | ${cap} | ${list.length} | ${list.reduce((s, r) => s + r.cost, 0)} | ${list.reduce((s, r) => s + r.next, 0)} | ${a.count} | ${b.count} | ${a.gain.toFixed(0)} | ${b.gain.toFixed(0)} |`);
}
lines.push('');

lines.push('## 變動最大的 30 張', '', '| 天賦 | 舊 | 新 | 增益% | 明細 |', '| --- | ---: | ---: | ---: | --- |');
for (const r of rows.filter(x => x.repriced).sort((a, b) => Math.abs(b.next - b.cost) - Math.abs(a.next - a.cost) || b.gain - a.gain).slice(0, 30)) {
  lines.push(`| ${r.id} | ${r.cost} | ${r.next} | ${r.gain.toFixed(1)} | ${r.parts} |`);
}
writeFileSync(resolve(docs, 'REPRICE.md'), lines.join('\n') + '\n');
console.log('已寫出 docs/skill-value/REPRICE.md');
