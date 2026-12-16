import type { BattleBossAttackTelegraph } from '../bosses/telegraph';
import type { BattleInput, BattleMapBounds } from '../runtime/battle-input';

export const BossMovement = { Orbit: 'orbit', Dodge: 'dodge' } as const;
/** 選擇近距離繞行或額外依地面預警避讓。 */
export type BossMovement = (typeof BossMovement)[keyof typeof BossMovement];

const directions = Array.from({ length: 16 }, (_, i) => ({
  moveX: Math.cos(i * Math.PI / 8), moveY: Math.sin(i * Math.PI / 8),
}));

/** 以普隆德拉可見的圓形與環形預警估算落地前還需移動的距離。 */
function danger(x: number, y: number, speed: number, warnings: readonly BattleBossAttackTelegraph[]) {
  let cost = 0;
  for (const w of warnings) {
    if (w.tint === 'safe' || w.remainingMs <= 0 || (w.kind !== 'circle' && w.kind !== 'ring')) continue;
    const distance = Math.hypot(x - w.x, y - w.y);
    const outside = w.radius - distance;
    const escape = w.kind === 'ring' && w.innerRadius > 0
      ? Math.min(outside, distance - w.innerRadius) : outside;
    // 下一次決策前可能已落地。保留一個反應週期與角色半徑的餘裕。
    const travel = Math.max(0, w.remainingMs - 400) * speed / 1000;
    cost += Math.max(0, escape + 14 - travel) * 1000 / Math.max(200, w.remainingMs);
  }
  return cost;
}

/** 每 200 毫秒選一次搖桿方向。只讀當下首領位置與畫面預警，不讀取招式排程。 */
export function bossMovementInput(x: number, y: number, boss: { x: number; y: number },
  bounds: BattleMapBounds, speed: number, warnings: readonly BattleBossAttackTelegraph[]): BattleInput {
  const dx = boss.x - x;
  const dy = boss.y - y;
  const distance = Math.hypot(dx, dy) || 1;
  let best: BattleInput = { moveX: 0, moveY: 0 };
  let lowest = Infinity;
  for (const direction of directions) {
    const { moveX, moveY } = direction;
    const nx = x + moveX * speed * 0.2;
    const ny = y + moveY * speed * 0.2;
    if (nx < 16 || ny < 16 || nx > bounds.width - 16 || ny > bounds.height - 16 ||
        (bounds.isWalkable && !bounds.isWalkable(nx, ny))) continue;
    const tangent = (moveY * dx - moveX * dy) / distance;
    const radius = Math.hypot(nx - boss.x, ny - boss.y);
    const score = Math.abs(radius - 72) - 9 * tangent + 12 * danger(nx, ny, speed, warnings);
    if (score < lowest) {
      lowest = score;
      best = direction;
    }
  }
  return best;
}
