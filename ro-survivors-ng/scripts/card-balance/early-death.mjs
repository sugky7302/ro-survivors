// 首領前死亡診斷：node early-death.mjs job spec，列出死在首領（814s）前的場次、死亡時間與最後 20 秒傷害來源
import { run } from './harness.mjs';
const [job, spec] = [process.argv[2], +process.argv[3] || 0];
for (let seed = 1; seed <= 12; seed++) {
  const hitLog = [];
  const r = run({ job, spec, tier: 3, seed, strategy: 'defense', forceSkill: 'psi_mantle', forceItem: { id: 'p_armor', times: 3 },
    mech: ['manaFlow', 'chainSpell', 'surge'], prio: ['firebolt', 'coldbolt', 'lightning'], prioFirst: true, budget: { dmg: 0.08 }, hitLog });
  const end = Math.round(r.elapsedMs / 1000);
  if (r.outcome === 'victory' || end >= 800) continue;
  const by = {}; let tot = 0;
  for (const [t, d, id, tier] of hitLog) if (t >= end - 20) { const k = id + (tier ? '(' + tier + ')' : ''); by[k] = (by[k] || 0) + d; tot += d; }
  const top = Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, v]) => `${k}:${Math.round(v / tot * 100)}%`).join(' ');
  console.log(`seed${seed} died@${end}s lv${r.level} hits20s ${hitLog.filter(h => h[0] >= end - 20).length} top ${top} skills=${r.skillIds?.join(',') ?? ''}`);
}
