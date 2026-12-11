import type { SkillTargetRef } from './skill-atom-types';

/** 檢查目標是否在扇形內。近處目標沿用原作的角度容許值。 */
export function inSkillCone(
  x: number, y: number, targetX: number, targetY: number, angle: number, halfAngle: number,
): boolean {
  const dx = targetX - x;
  const dy = targetY - y;
  const delta = Math.atan2(dy, dx) - angle;
  const offset = Math.atan2(Math.sin(delta), Math.cos(delta));
  const distance = Math.hypot(dx, dy);
  return Math.abs(offset) <= halfAngle + Math.min(0.6, 22 / Math.max(1, distance));
}

/** 按原作從至多 16 個方向取樣。分數同分時保留最先取到的方向。 */
export function selectSkillConeAngle(
  enemies: readonly SkillTargetRef[], x: number, y: number, halfAngle: number, rng: () => number,
): number {
  const candidates = enemies.slice();
  const count = Math.min(16, candidates.length);
  if (candidates.length > count) {
    for (let i = 0; i < count; i++) {
      const j = i + Math.floor(rng() * (candidates.length - i));
      [candidates[i], candidates[j]] = [candidates[j]!, candidates[i]!];
    }
  }
  let angle = 0;
  let bestScore = -1;
  for (let index = 0; index < count; index++) {
    const candidate = candidates[index]!;
    const direction = Math.atan2(candidate.y - y, candidate.x - x);
    let score = 0;
    for (const enemy of enemies) {
      if (inSkillCone(x, y, enemy.x, enemy.y, direction, halfAngle)) score += enemy.isBoss ? 6 : enemy.isElite ? 3 : 1;
    }
    if (score > bestScore) {
      bestScore = score;
      angle = direction;
    }
  }
  return angle;
}
