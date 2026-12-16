// 元素箭三招（火箭、冰箭、雷擊）每升一級多一發的 A/B：node bolts.mjs job spec tier [perLevel]
import { run } from './harness.mjs';
const [job, spec, tier, perLevel] = [process.argv[2], +process.argv[3], +process.argv[4], process.argv[5] ? +process.argv[5] : false];
const n = 12; const rows = [];
for (let seed = 1; seed <= n; seed++) {
  rows.push(run({ job, spec, tier, seed, strategy: 'defense', forceSkill: 'psi_mantle', forceItem: { id: 'p_armor', times: 3 },
    mech: ['manaFlow', 'chainSpell', 'surge'], prio: ['firebolt', 'coldbolt', 'lightning'], prioFirst: true, budget: { dmg: 0.08 }, boltPerLevel: perLevel }));
}
const avg = a => +(a.reduce((x, y) => x + y, 0) / a.length).toFixed(1);
console.log(JSON.stringify({ job, spec, tier, perLevel, win: rows.filter(r => r.outcome === 'victory').length, n,
  avgSec: Math.round(avg(rows.map(r => r.elapsedMs / 1000))), kills: avg(rows.map(r => r.kills)), lv: avg(rows.map(r => r.level)) }));
