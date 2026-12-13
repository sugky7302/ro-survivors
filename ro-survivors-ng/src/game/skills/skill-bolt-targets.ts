import { compareTargetPriority } from '../combat/target-priority';
import type { SkillExecutionHost, SkillTargetRef } from './skill-execution-host';

// 兩套執行器共用目標選取及元素箭的決定性偏移。
/** 依施放序號、目標 ID 和首發順序錯開不同目標。每個目標的多發共用偏移，維持 100 ms 間距。 */
export function elementBoltTargetDelay(castIndex: number, targetId: number, index: number, targetCount: number): number {
  if (index === 0) return 0;
  const maxDelay = 200;
  const spacing = Math.min(50, maxDelay / (targetCount - 1));
  const base = index * spacing;
  const jitter = Math.min(15, Math.max(0, spacing - 1000 / 60), maxDelay - base);
  // 整數雜湊讓相同施放可重現，且不推進戰鬥亂數。
  const seed = Math.imul(castIndex + 1, 0x9e3779b1) ^ Math.imul(index, 0x85ebca6b) ^ targetId;
  const hash = Math.imul(seed ^ (seed >>> 16), 0x45d9f3b);
  return base + jitter * ((hash ^ (hash >>> 16)) >>> 0) / 0x100000000;
}

/** 備援目標須在原落點的搜尋範圍及施放射程內。同層選離原落點最近者。 */
export function findBoltFallback(
  host: Pick<SkillExecutionHost, 'findEnemiesInRadius'>, point: SkillTargetRef, radius: number, reach: number,
  playerX: number, playerY: number,
): SkillTargetRef | undefined {
  let best: SkillTargetRef | undefined;
  let bestDistance = Infinity;
  for (const enemy of host.findEnemiesInRadius(point.x, point.y, radius)) {
    if (enemy.dead || Math.hypot(enemy.x - playerX, enemy.y - playerY) > reach) continue;
    const distance = (point.x - enemy.x) ** 2 + (point.y - enemy.y) ** 2;
    if (distance > radius ** 2 || (best && (compareTargetPriority(enemy, best) || distance - bestDistance) >= 0)) continue;
    best = enemy;
    bestDistance = distance;
  }
  return best;
}

/** 元素箭以落點為中心選最近的活敵。預留傷害只影響發射時的選擇。 */
export function findNearestBoltReplacement(
  host: Pick<SkillExecutionHost, 'findEnemiesInRadius'>, point: SkillTargetRef, radius: number, needsOpenHp: boolean,
): SkillTargetRef | undefined {
  let closest: SkillTargetRef | undefined;
  let closestDistSq = radius ** 2;
  for (const enemy of host.findEnemiesInRadius(point.x, point.y, radius)) {
    if (enemy.dead || enemy.id === point.id || (needsOpenHp && (enemy.incomingBoltDamage ?? 0) >= enemy.hp)) continue;
    const distanceSq = (point.x - enemy.x) ** 2 + (point.y - enemy.y) ** 2;
    if (distanceSq < closestDistSq) {
      closest = enemy;
      closestDistSq = distanceSq;
    }
  }
  return closest;
}
