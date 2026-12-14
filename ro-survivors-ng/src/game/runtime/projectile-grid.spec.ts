import { expect, it } from 'vitest';
import { createMulberry32 } from '@engine';
import { compareTargetPriority } from '../combat/target-priority';
import type { RuntimeMonster } from '../spawning/wave-spawner';
import { updateProjectiles } from './battle-projectiles';
import { DefaultBattleSimulator } from './battle-simulator';
import { useProjectileGrid } from './projectile-grid';

/** 固定種子與反向 ID，讓錯用識別碼排序的實作也能被偵測。 */
function scene(n: number, shots: number, width: number) {
  const sim = new DefaultBattleSimulator();
  const rng = createMulberry32(123);
  const hits: number[] = [];
  sim.playerX = sim.playerY = 0;
  for (let i = 0; i < n; i++) {
    sim.monsters.push({
      id: n - i, x: (rng() - 0.5) * width, y: (rng() - 0.5) * width, radius: 4 + 16 * rng(),
      tier: i < 2 ? 'mvp' : 'normal', dead: false, elite: i % 8 === 0, statuses: { stunMs: 0 },
    } as RuntimeMonster);
  }
  for (let i = 0; i < shots; i++) {
    sim.projectiles.push({
      id: i, x: (rng() - 0.5) * width, y: (rng() - 0.5) * width, radius: 4 + 16 * rng(),
      ttlMs: 5000, maxTtlMs: 5000, vx: 0, vy: 0, owner: 'player', skillId: 'test', isBasic: false,
      pierceLeft: 4, rawDamage: 1, hitIds: new Set(), element: 'neutral', fx: '', skyrendSplit: true,
    });
  }
  sim.bossAttacks.isHidden = m => m.id === n;
  sim.damageMonsterWithPipeline = ({ monster }) => {
    hits.push(monster.id);
    rng();
  };
  return { sim, hits, rng };
}

/** 完整排序作為前 k 名選取的對照。 */
function sorted(sim: DefaultBattleSimulator, k: number) {
  return sim.findSkillCandidates(600).sort((a, b) =>
    compareTargetPriority(a.monster, b.monster) || a.distanceSq - b.distanceSq)
    .slice(0, k).map(({ monster }) => sim.toSkillTargetRef(monster));
}

it.each([[40, 10, 1600], [600, 200, 1600], [600, 200, 160]])('比對 %i 隻、%i 枚、場寬 %i 的命中順序與亂數', (n, shots, width) => {
  const results = (['scan', 'grid', 'auto'] as const).map(strategy => {
    const { sim, hits, rng } = scene(n, shots, width);
    expect(useProjectileGrid(sim.monsters, sim.projectiles, shots)).toBe(n === 600 && width === 1600);
    for (const k of [1, 3, 8, 12]) expect(sim.findNearestEnemies(k, 600)).toEqual(sorted(sim, k));
    updateProjectiles.call(sim, 0.05, 50, shots, strategy);
    return { hits, state: rng.capture?.(), shots: sim.projectiles.map(p => [p.id, ...p.hitIds]) };
  });
  expect(results[1]).toEqual(results[0]);
  expect(results[2]).toEqual(results[0]);
});

it('隱藏首領、同距離、拖曳跨格與下一步擊退後重建', () => {
  for (const strategy of ['scan', 'grid'] as const) {
    const { sim, hits } = scene(200, 2, 1600);
    sim.monsters.forEach((m, i) => {
      m.x = i < 5 ? 0 : 500;
      m.y = 0;
    });
    expect(sim.findNearestEnemies(3, 20).map(m => m.id)).toEqual([199, 198, 197]);
    Object.assign(sim.projectiles[1]!, { x: -200, y: 0, vx: 12000, carry: { kind: 'drag', targets: new Map(), multiplier: 1 } });
    Object.assign(sim.projectiles[0]!, { x: 85, y: 0, radius: 25 });
    updateProjectiles.call(sim, 0.05, 50, 2, strategy);
    expect(hits).toEqual([199, 198, 197, 196, 198, 197, 196]);
    sim.projectiles.pop();
    sim.monsters[5]!.x = 85;
    sim.monsters[6]!.dead = true;
    updateProjectiles.call(sim, 0.05, 50, 2, strategy);
    expect(hits).toContain(195);
    expect(hits).not.toContain(194);
  }
});

// 核心不依賴瀏覽器或 Node 型別。只有選用量測模式才讀取測試宿主的計時器。
const benchmark = globalThis as typeof globalThis & {
  process?: { env: Record<string, string> };
  performance: { now: () => number };
  console: { log: (...values: unknown[]) => void };
};
if (benchmark.process?.env['MEASURE_F02']) {
  it('固定場景比較查詢耗時', { timeout: 60000 }, () => {
    for (const [n, count, width] of [[24, 8, 1600], [40, 10, 1600], [160, 64, 1600], [300, 100, 1600],
      [600, 200, 1600], [600, 200, 160], [600, 200, 800]]) {
      const { sim, hits } = scene(n!, count!, width!);
      const shots = sim.projectiles.slice();
      /** 每次先恢復所有投射物，排除樣本建置時間。 */
      function median(run: () => unknown) {
        const times = [];
        for (let batch = 0; batch < 15; batch++) {
          let total = 0;
          for (let repeat = 0; repeat < 20; repeat++) {
            sim.projectiles = shots.slice();
            hits.length = 0;
            for (const p of shots) {
              p.ttlMs = 5000;
              p.pierceLeft = 4;
              p.hitIds.clear();
            }
            const start = benchmark.performance.now();
            run();
            total += benchmark.performance.now() - start;
          }
          if (batch >= 4) times.push(total / 20);
        }
        return times.sort((a, b) => a - b)[5]!.toFixed(5);
      }
      const times = (['scan', 'grid', 'auto'] as const).map(strategy =>
        median(() => updateProjectiles.call(sim, 0.05, 50, count!, strategy)));
      benchmark.console.log(n, count, width, ...times, median(() => sorted(sim, 4)), median(() => sim.findNearestEnemies(4, 600)));
    }
  });
}
