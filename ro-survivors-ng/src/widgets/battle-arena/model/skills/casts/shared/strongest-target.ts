import { compareTargetPriority } from '../../../combat/target-priority';
import type { SkillExecutionHost, SkillTargetRef } from '../../skill-execution-host';

/** 在有效攻擊範圍內依優先層級鎖定。同層先選目前生命值較高者。 */
export function findStrongestTarget(
  host: SkillExecutionHost,
  reach: number,
): SkillTargetRef | undefined {
  return host
    .findEnemiesInRadius(host.playerX, host.playerY, reach)
    .filter(
      (enemy) => !enemy.dead && Math.hypot(enemy.x - host.playerX, enemy.y - host.playerY) <= reach,
    )
    .sort((a, b) => compareTargetPriority(a, b) || b.hp - a.hp)[0];
}
