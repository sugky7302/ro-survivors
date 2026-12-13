/** 依敵群選落點（原作 `clusterSpot`）。
 * 來源：main-B5fPZH1M.js
 * `clusterSpot(e,t=false){const s=enemies 過濾;...;const o=u=>t?u.def.boss?wM:u.elite?vM:1:1;
 *  for(const u of n){let h=0,m=0,f=0;for(const y of this.enemiesInRadius(u.x,u.y,e)){const p=o(y);
 *  h+=p,m+=y.x*p,f+=y.y*p}if(h<=0)continue;const g=h-ye(u.x-i.x,u.y-i.y)*1e-4;
 *  g>l&&(l=g,r={x:m/h,y:f/h,e:u})}return r}`。
 *
 * 常數：bM=150（候選上限）、vM=4（精英權重）、wM=12（首領權重）。
 * 原作 enemiesInRadius 的半徑為 `s+m.def.radius*.6`（半徑 + 0.6 倍怪半徑）。
 */

import type { SkillTargetRef } from '../skills/skill-execution-host';
import { compareTargetPriority } from './target-priority';

export const CLUSTER_MAX_CANDIDATES = 150;
export const CLUSTER_ELITE_WEIGHT = 4;
export const CLUSTER_BOSS_WEIGHT = 12;

/** 敵群的加權質心和用於選定敵群的中心目標。 */
export interface ClusterSpot {
  readonly x: number;
  readonly y: number;
  readonly target: SkillTargetRef;
}

/** 先依優先層級選中心候選，再依同層沿用的敵群評分決定質心。 */
export function findClusterSpot(params: {
  readonly enemies: readonly SkillTargetRef[];
  readonly playerX: number;
  readonly playerY: number;
  readonly radius: number;
  readonly bossFirst?: boolean;
  readonly maxCandidates?: number;
  readonly rng?: () => number;
}): ClusterSpot | null {
  const { enemies, playerX, playerY, radius, bossFirst = false, maxCandidates = CLUSTER_MAX_CANDIDATES, rng } = params;
  const alive = enemies.filter((enemy) => !enemy.dead);
  if (alive.length === 0) return null;

  const highest = alive.reduce((best, enemy) => compareTargetPriority(enemy, best) < 0 ? enemy : best);
  const candidates = alive.filter((enemy) => compareTargetPriority(enemy, highest) === 0);
  if (candidates.length > maxCandidates) {
    for (let i = 0; i < maxCandidates; i++) {
      const j = i + Math.floor((rng?.() ?? Math.random()) * (candidates.length - i));
      [candidates[i], candidates[j]] = [candidates[j]!, candidates[i]!];
    }
    candidates.length = maxCandidates;
  }

  /** 計算周圍敵人對質心的權重。優先層級只限制中心候選。 */
  const weightOf = (enemy: SkillTargetRef): number => {
    if (!bossFirst) return 1;
    if (enemy.isBoss) return CLUSTER_BOSS_WEIGHT;
    if (enemy.isElite) return CLUSTER_ELITE_WEIGHT;
    return 1;
  };

  let best: ClusterSpot | null = null;
  let bestRank = -1;
  for (const candidate of candidates) {
    let weightSum = 0;
    let sumX = 0;
    let sumY = 0;
    for (const enemy of alive) {
      const reach = radius + enemy.radius * 0.6;
      const dx = enemy.x - candidate.x;
      const dy = enemy.y - candidate.y;
      if (dx * dx + dy * dy >= reach * reach) continue;
      const weight = weightOf(enemy);
      weightSum += weight;
      sumX += enemy.x * weight;
      sumY += enemy.y * weight;
    }
    if (weightSum <= 0) continue;
    const rank = weightSum - Math.hypot(candidate.x - playerX, candidate.y - playerY) * 1e-4;
    if (rank > bestRank) {
      bestRank = rank;
      best = { x: sumX / weightSum, y: sumY / weightSum, target: candidate };
    }
  }
  return best;
}
