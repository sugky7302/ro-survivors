import { LIGHTNING_CHAIN_RADIUS_METERS, MAGE_DEITY } from './deity-values.constants';
import type { SkillHitFlags } from './skill-specs.schema';
import type { SkillExecutionHost, SkillTargetRef } from './skill-execution-host';

export { executeArrowShower, executeDoubleStrafe } from './casts/archer/projectiles';

/**
 * 原作 `chainBolt`：主雷命中後依序跳向最近的敵人，每次跳擊造成原雷擊的指定比例。
 * 跳擊沿用主雷的命中旗標但移除 `chain`，且標上 `part` 避免再觸發神祇命中效果。
 */
export function chainLightning(host: SkillExecutionHost, params: {
  readonly from: { readonly x: number; readonly y: number };
  readonly rawDamage: number;
  readonly element: string;
  readonly skillId: string;
  readonly hitFlags: SkillHitFlags;
  readonly fraction: number;
  readonly visited: Set<number>;
}): void {
  const radius = LIGHTNING_CHAIN_RADIUS_METERS * 60;
  const { chain: _chain, ...jumpFlags } = params.hitFlags;
  let origin = params.from;
  for (let jump = 0; jump < MAGE_DEITY.lightningJumps; jump++) {
    let next: SkillTargetRef | undefined;
    let best = Number.POSITIVE_INFINITY;
    for (const enemy of host.findEnemiesInRadius(origin.x, origin.y, radius)) {
      if (params.visited.has(enemy.id)) continue;
      const distance = Math.hypot(enemy.x - origin.x, enemy.y - origin.y);
      if (distance < best) {
        best = distance;
        next = enemy;
      }
    }
    if (!next) return;
    params.visited.add(next.id);
    host.emitFx(next.x, next.y, 30, 'fx_lightning', 220);
    host.dealDirectDamage({
      targetId: next.id,
      rawDamage: params.rawDamage * params.fraction,
      skillId: params.skillId,
      part: 'Chain Lightning',
      isBasic: false,
      element: params.element,
      hitFlags: jumpFlags,
      fromX: origin.x,
      fromY: origin.y,
    });
    origin = { x: next.x, y: next.y };
  }
}
