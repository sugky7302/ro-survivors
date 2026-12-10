import type { MoveIntent } from '@shared/lib/input';
import { nearestWalkableCell, type WalkGrid } from '@shared/lib/walk-grid';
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

/** 廣場地圖資料（來源：assets/maps/prontera_plaza/map.json 與 main-B5fPZH1M.js 的 `dt=64`）。 */
export const PLAZA_MAP_META = { width: 64, height: 64, zoom: 10, center: [0, 0] as const, dt: 64 } as const;

/**
 * RO 座標 → 世界座標（原作 main-B5fPZH1M.js：
 * `i=dt/zoom`，`center=((width*zoom/2+r)*i,(height*zoom/2-l)*i)`，`spot=center+(roX,roZ)`）。
 */
export function plazaRoToWorld(roX: number, roZ: number): PlazaPoint {
  const i = PLAZA_MAP_META.dt / PLAZA_MAP_META.zoom;
  const [r, l] = PLAZA_MAP_META.center;
  const cx = ((PLAZA_MAP_META.width * PLAZA_MAP_META.zoom) / 2 + r) * i;
  const cy = ((PLAZA_MAP_META.height * PLAZA_MAP_META.zoom) / 2 - l) * i;
  return { x: cx + roX, y: cy + roZ };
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

/** 依碰撞遮罩決定可走位置（原作 `walk.resolve(e,t,s,n)`：可直走／滑步分軸移動，而非卡住）。 */
export function resolveWalkable(
  pos: PlazaPoint,
  previous: PlazaPoint,
  isWalkable: (x: number, y: number) => boolean,
): PlazaPoint {
  if (isWalkable(pos.x, pos.y) || !isWalkable(previous.x, previous.y)) return pos;
  if (isWalkable(pos.x, previous.y)) return { x: pos.x, y: previous.y };
  if (isWalkable(previous.x, pos.y)) return { x: previous.x, y: pos.y };
  return previous;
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
  npcWorlds: Array<PlazaPoint & { id: string }>;

  /** 依據點的地圖尺寸與可移動區域建立碰撞及 NPC 座標。 */
  constructor(
    readonly worldWidth: number,
    readonly worldHeight: number,
    npcs: readonly PlazaNpc[],
    private readonly isWalkable: (x: number, y: number) => boolean,
    private readonly movement = { center: plazaCenter(worldWidth, worldHeight), radius: PLAZA_MOVE_RADIUS },
  ) {
    this.center = movement.center;
    this.npcWorlds = npcs.map((npc) => {
      const world = { x: worldWidth / 2 + npc.roX, y: worldHeight / 2 + npc.roZ };
      return { id: npc.id, x: world.x, y: world.y };
    });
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
    const clamped = clampToPlaza(moved, this.center, this.movement.radius);
    return resolveWalkable(clamped, pos, this.isWalkable);
  }

  /** 把玩家起始點與所有 NPC 位置套用 nearestWalkable（原作 spot 會做）。 */
  snapToWalkable(grid: WalkGrid): void {
    this.npcWorlds = this.npcWorlds.map((npc) => {
      const snapped = nearestWalkableCell(grid, npc.x, npc.y);
      return { ...npc, x: snapped.x, y: snapped.y };
    });
  }

  snapPoint(grid: WalkGrid, x: number, y: number): { x: number; y: number } {
    return nearestWalkableCell(grid, x, y);
  }

  /** 找最近 NPC（門檻內）。 */
  nearNpc(pos: PlazaPoint): (PlazaPoint & { id: string }) | undefined {
    return nearestNpc(pos, this.npcWorlds, NPC_INTERACTION_DISTANCE);
  }
}
