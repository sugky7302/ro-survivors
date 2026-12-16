// 法系槓桿：node levers.mjs job spec tier density aoeBonus（密度縮放與範圍技能傷害加成）
import { run } from './harness.mjs';
const [job, spec, tier, density, aoeBonus] = [process.argv[2], +process.argv[3], +process.argv[4], +process.argv[5], +process.argv[6]];
const n = 12; const rows = [];
for (let seed = 1; seed <= n; seed++) {
  rows.push(run({ job, spec, tier, seed, strategy: 'defense', forceSkill: 'psi_mantle', forceItem: { id: 'p_armor', times: 3 },
    mech: ['manaFlow', 'chainSpell', 'surge'], prio: ['firebolt', 'coldbolt', 'lightning'], prioFirst: true, budget: { dmg: 0.08 }, density, aoeBonus }));
}
const avg = a => +(a.reduce((x, y) => x + y, 0) / a.length).toFixed(1);
console.log(JSON.stringify({ job, spec, tier, density, aoeBonus, win: rows.filter(r => r.outcome === 'victory').length, n,
  avgSec: Math.round(avg(rows.map(r => r.elapsedMs / 1000))), kills: avg(rows.map(r => r.kills)) }));
