// 首領戰槓桿：node boss-levers.mjs job spec tier mvpDamage bossShieldCd
import { run } from './harness.mjs';
const [job, spec, tier, mvpDamage, bossShieldCd] = [process.argv[2], +process.argv[3], +process.argv[4], +process.argv[5], +process.argv[6]];
const n = 12; const rows = [];
for (let seed = 1; seed <= n; seed++) {
  rows.push(run({ job, spec, tier, seed, strategy: 'defense', forceSkill: 'psi_mantle', forceItem: { id: 'p_armor', times: 3 },
    mech: ['manaFlow', 'chainSpell', 'surge'], prio: ['firebolt', 'coldbolt', 'lightning'], prioFirst: true, budget: { dmg: 0.08 }, mvpDamage, bossShieldCd }));
}
const avg = a => +(a.reduce((x, y) => x + y, 0) / a.length).toFixed(1);
console.log(JSON.stringify({ job, spec, tier, mvpDamage, bossShieldCd, win: rows.filter(r => r.outcome === 'victory').length, n,
  avgSec: Math.round(avg(rows.map(r => r.elapsedMs / 1000))) }));
