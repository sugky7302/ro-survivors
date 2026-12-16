// 首領戰診斷：node boss-fight.mjs job spec，列出每場首領出現時間、死亡時間、首領剩餘血量
import { run } from './harness.mjs';
const [job, spec] = [process.argv[2], +process.argv[3] || 0];
for (let seed = 1; seed <= 8; seed++) {
  const hitLog = [];
  const r = run({ job, spec, tier: 3, seed, strategy: 'defense', forceSkill: 'psi_mantle', forceItem: { id: 'p_armor', times: 3 },
    mech: ['manaFlow', 'chainSpell', 'surge'], prio: ['firebolt', 'coldbolt', 'lightning'], prioFirst: true, budget: { dmg: 0.08 }, hitLog });
  const first = hitLog.find(h => h[2] === 'mastering'); const end = Math.round(r.elapsedMs / 1000);
  console.log(seed, r.outcome === 'victory' ? 'WIN' : first ? `boss@${first[0]}s died@${end}s bossLeft ${r.bossLeft}%` : `died before boss @${end}s`);
}
