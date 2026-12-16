// 驗證詛咒寶箱比例與守衛數：node curse-chest.mjs job spec
import { run } from './harness.mjs';
const [job, spec] = [process.argv[2] || 'knight', +process.argv[3] || 0];
let chests = 0, cursed = 0; const guards = [];
for (let seed = 1; seed <= 20; seed++) {
  const seen = new Map();
  run({ job, spec, tier: 3, seed, strategy: 'defense', budget: { dmg: 0.08 }, tickHook: sim => {
    for (const p of sim.pickups) if (p.kind === 'chest' || p.type === 'chest') {
      const rec = seen.get(p.id) ?? { cursed: !!p.cursed, guards: 0 };
      if (p.guardIds) rec.guards = Math.max(rec.guards, p.guardIds.length);
      seen.set(p.id, rec);
    }
  } });
  for (const r of seen.values()) { chests++; if (r.cursed) { cursed++; if (r.guards) guards.push(r.guards); } }
}
console.log(JSON.stringify({ job, spec, chests, cursed, rate: +(cursed / Math.max(1, chests)).toFixed(3), guardedChests: guards.length,
  guardCounts: [...new Set(guards)] }));
