import type { MoveIntent } from '@shared/lib/input';
import { NPC_INTERACTION_DISTANCE, type PlazaNpc } from './npc-registry';

/** 廣場可移動範圍半徑（世界單位）。來源：`y$=1024`。 */
export const PLAZA_MOVE_RADIUS = 1024;

export interface PlazaPoint {
  x: number;
  y: number;
}

export interface TownCameraState {
  angle: number;
  zoom: number;
  targetX: number;
  targetY: number;
}

/** 廣場中心（世界座標）。 */
export function plazaCenter(worldWidth: number, worldHeight: number): PlazaPoint {
  return { x: worldWidth / 2, y: worldHeight / 2 };
}

/** 把移動意圖套到位置：pos + move × speed × dt。 */
export function applyMovement(pos: PlazaPoint, move: MoveIntent, speed: number, dtSec: number): PlazaPoint {
  const length = Math.hypot(move.x, move.y);
  if (length <= 0) return { ...pos };
  const clamped = length > 1 ? { x: move.x / length, y: move.y / length } : move;
  return {
    x: pos.x + clamped.x * speed * dtSec,
    y: pos.y + clamped.y * speed * dtSec,
  };
}

/** 把位置夾回廣場可移動圓內。 */
export function clampToPlaza(pos: PlazaPoint, center: PlazaPoint, radius: number): PlazaPoint {
  const dx = pos.x - center.x;
  const dy = pos.y - center.y;
  const distance = Math.hypot(dx, dy);
  if (distance <= radius) return { ...pos };
  const scale = radius / distance;
  return { x: center.x + dx * scale, y: center.y + dy * scale };
}

/** 依碰撞遮罩決定可走位置：不可走時回傳原位置。 */
export function resolveWalkable(
  pos: PlazaPoint,
  previous: PlazaPoint,
  isWalkable: (x: number, y: number) => boolean,
): PlazaPoint {
  return isWalkable(pos.x, pos.y) ? pos : previous;
}

/** 找最近的 NPC（距離小於門檻）。 */
export function nearestNpc(
  pos: PlazaPoint,
  npcs: readonly (PlazaPoint & { id: string })[],
  threshold: number,
): (PlazaPoint & { id: string }) | undefined {
  let best: (PlazaPoint & { id: string }) | undefined;
  let bestDistance = threshold;
  for (const npc of npcs) {
    const distance = Math.hypot(npc.x - pos.x, npc.y - pos.y);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = npc;
    }
  }
  return best;
}

/** 廣場遊戲狀態（不含渲染）。 */
export class TownEngine {
  private center: PlazaPoint;
  readonly npcWorlds: Array<PlazaPoint & { id: string }>;

  constructor(
    readonly worldWidth: number,
    readonly worldHeight: number,
    npcs: readonly PlazaNpc[],
    private readonly isWalkable: (x: number, y: number) => boolean,
  ) {
    this.center = plazaCenter(worldWidth, worldHeight);
    this.npcWorlds = npcs.map((npc) => ({
      id: npc.id,
      x: this.center.x + npc.roX,
      y: this.center.y + npc.roZ,
    }));
  }

  get centerPoint(): PlazaPoint {
    return { ...this.center };
  }

  /** 依輸入推進玩家位置。 */
  step(
    pos: PlazaPoint,
    move: MoveIntent,
    speed: number,
    dtSec: number,
  ): PlazaPoint {
    const moved = applyMovement(pos, move, speed, dtSec);
    const clamped = clampToPlaza(moved, this.center, PLAZA_MOVE_RADIUS);
    return resolveWalkable(clamped, pos, this.isWalkable);
  }

  /** 找最近 NPC（門檻內）。 */
  nearNpc(pos: PlazaPoint): (PlazaPoint & { id: string }) | undefined {
    return nearestNpc(pos, this.npcWorlds, NPC_INTERACTION_DISTANCE);
  }
}
