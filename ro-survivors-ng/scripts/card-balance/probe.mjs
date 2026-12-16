import { run } from './harness.mjs';
const args = Object.fromEntries(process.argv.slice(2).map(a => a.split('=')));
const n = +args.n || 10;
const budget = { dmg: +args.dmg || 0, cd: +args.cd || 0, dr: +args.dr || 0 };
let w = 0, t = 0, d = 0;
const rows = [];
for (let seed = 1; seed <= n; seed++) {
  const r = run({ job: args.job || 'hunter', spec: +args.spec || 0, difficulty: args.diff || 'normal', tier: +args.tier || 2, level: +args.level || 40, seed, budget, strategy: args.strat || 'single', mech: args.mech ? args.mech.split(',') : undefined, prio: args.prio ? args.prio.split(',') : undefined, forceSkill: args.skill, forceItem: args.force ? { id: args.force, times: +args.times || 3 } : undefined });
  rows.push(r);
  if (r.outcome === 'victory') w++; else d++;
}
const avg = rows.reduce((a, r) => a + r.elapsedMs, 0) / n / 1000;
console.log(JSON.stringify({ ...args, budget, n, win: w, winRate: w / n, avgSec: Math.round(avg), kills: Math.round(rows.reduce((a, r) => a + r.kills, 0) / n), mechPicks: rows.reduce((a, r) => a + Object.values(r.mechs).reduce((x, y) => x + y, 0), 0) / n, avgLv: +(rows.reduce((a, r) => a + r.level, 0) / n).toFixed(1) }));
