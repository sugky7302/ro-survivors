// 進化成形率探針：node scripts/card-balance/evolve.mjs n=6 policy=random|focus jobs=a,b
// 每個職業（spec 0／1）跑 n 個種子，統計進化次數與第一次進化的時間（分）。
import { run } from './harness.mjs';
import { createStaticModuleLoader } from '../load-static-module.mjs';
import { resolve } from 'node:path';
const load = createStaticModuleLoader(resolve(import.meta.dirname, '../..'));
const { EVOLUTION_PAIRS } = load('src/game/skills/evolution-pairs.catalog.ts');
const args = Object.fromEntries(process.argv.slice(2).map(a => a.split('=')));
const n = +args.n || 6;
const policy = args.policy || 'random';
const jobs = (args.jobs || 'knight,crusader,wizard,sage,hunter,bard,priest,monk,assassin,rogue,blacksmith,alchemist').split(',');
const inPair = new Set(EVOLUTION_PAIRS.flatMap(p => p.skills));
let tot = { runs: 0, evo: 0, any: 0, first: [], wins: 0 };
const rows = [];
for (const job of jobs) for (const spec of [0, 1]) {
  const row = { job, spec, runs: 0, evo: 0, any: 0, first: [], wins: 0, pairSkills: 0 };
  for (let seed = 1; seed <= n; seed++) {
    let m = seed * 7919 + 13;
    const rnd = () => { m = (m * 1664525 + 1013904223) >>> 0; return m / 4294967296; };
    let firstMs = null, count = 0, evoOffered = 0;
    const choose = (cards, sim) => {
      if (cards.some(c => c.effect === 'battle.evolve')) evoOffered++;
      if (policy === 'focus') {
        const e = cards.findIndex(c => c.effect === 'battle.evolve'); if (e >= 0) return e;
        const t = cards.findIndex(c => c.effect && c.effect !== 'battle.evolve' && inPair.has(c.targetId)); if (t >= 0) return t;
        const p = cards.findIndex(c => inPair.has(c.targetId)); if (p >= 0) return p;
      }
      return Math.floor(rnd() * cards.length);
    };
    const onPick = (sim, card) => { if (card.effect === 'battle.evolve') { count++; firstMs ??= sim.elapsedMs; } };
    let r;
    try { r = run({ job, spec, seed, tier: 2, level: 40, difficulty: 'normal', choose, onPick }); } catch { continue; }
    row.runs++; row.evo += count; row.any += count > 0 ? 1 : 0; if (firstMs != null) row.first.push(firstMs / 60000);
    row.wins += r.outcome === 'victory' ? 1 : 0; row.offered = (row.offered ?? 0) + evoOffered;
  }
  rows.push(row);
  for (const k of ['runs', 'evo', 'any', 'wins']) tot[k] += row[k]; tot.first.push(...row.first);
  console.log(JSON.stringify({ job, spec, runs: row.runs, evoPerRun: +(row.evo / (row.runs || 1)).toFixed(2), anyRate: +(row.any / (row.runs || 1)).toFixed(2), firstMin: row.first.length ? +(row.first.reduce((a, b) => a + b, 0) / row.first.length).toFixed(1) : null, win: row.wins }));
}
console.log('TOTAL', JSON.stringify({ policy, runs: tot.runs, evoPerRun: +(tot.evo / tot.runs).toFixed(2), anyRate: +(tot.any / tot.runs).toFixed(2), firstMin: tot.first.length ? +(tot.first.reduce((a, b) => a + b, 0) / tot.first.length).toFixed(1) : null }));
