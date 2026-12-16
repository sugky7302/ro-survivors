import { run } from './harness.mjs';
const [job, spec, tier, scale] = [process.argv[2], +process.argv[3], +process.argv[4], process.argv[5]];
const n = 12; const rows = []; const agg = {};
for (let seed = 1; seed <= n; seed++) {
  const hitLog = []; const samples = [];
  const r = run({ job, spec, tier, seed, strategy: process.argv[6] || 'defense', forceSkill: 'psi_mantle', forceItem: { id: 'p_armor', times: 3 },
    v2: process.argv[5] === 'v2', mech: ['manaFlow', 'chainSpell', 'surge'], budget: { dmg: 0.08 }, hitLog,
    sample: sim => samples.push({ s: Math.round(sim.elapsedMs / 1000), mon: sim.monsters.length, hp: Math.round(sim.hp), shield: Math.round(sim.shield) }) });
  rows.push(r);
  // 最後 60 秒的受擊與怪物數
  const end = Math.round(r.elapsedMs / 1000);
  const last = hitLog.filter(([t]) => t >= end - 30), prev = hitLog.filter(([t]) => t >= end - 90 && t < end - 60);
  const sum = a => a.reduce((x, [, d]) => x + d, 0);
  (agg.last30 ??= []).push(sum(last) / 30); (agg.prev ??= []).push(sum(prev) / 30);
  (agg.hits30 ??= []).push(last.length / 30);
  agg.mon ??= []; agg.mon.push(samples.at(-1)?.mon ?? 0); (agg.mon0 ??= []).push(samples[1]?.mon ?? 0);
  (agg.bigHit ??= []).push(Math.max(0, ...last.map(([, d]) => d)));
}
const avg = a => +(a.reduce((x, y) => x + y, 0) / a.length).toFixed(1);
console.log(JSON.stringify({ rules: process.argv[5] || 'v1', strat: process.argv[6] || 'defense', job, spec, tier, win: rows.filter(r => r.outcome === 'victory').length, n, avgSec: Math.round(avg(rows.map(r => r.elapsedMs / 1000))),
  dmgPerSec_last30: avg(agg.last30), dmgPerSec_60to90before: avg(agg.prev), hitsPerSec_last30: avg(agg.hits30), maxHit_last30: avg(agg.bigHit),
  monstersAtDeath: avg(agg.mon), monstersAt30s: avg(agg.mon0), kills: avg(rows.map(r => r.kills)) }));
