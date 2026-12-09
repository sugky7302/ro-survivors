import { lineClear, nearestWalkableCell, pathTo, type WalkGrid } from '@shared/lib/walk-grid';
import type { PlazaPoint } from './town-engine';

const PATROL_MIN_DISTANCE = 60;
const PATROL_MAX_DISTANCE = 140;
const PATROL_SPEED = 110;
const CHASE_START_DISTANCE = 180;
const CHASE_STOP_DISTANCE = 100;
const CHASE_SPEED = 360;
const TELEPORT_DISTANCE = 600;
const STAND_DISTANCE = 80;
const IDLE_MIN_SECONDS = 1.5;
const IDLE_MAX_SECONDS = 4;
const PATROL_ATTEMPTS = 8;
const STAND_DIRECTIONS = [[1, 0], [0, 1], [-1, 0], [0, -1]] as const;

/** 廣場寵物的地面座標、移動狀態與最後一次移動方向。 */
export interface PlazaPetPose {
  readonly position: Readonly<PlazaPoint>;
  readonly facing: Readonly<PlazaPoint>;
  readonly moving: boolean;
}

/** 在角色附近找一個直線可達的停靠點，空間不足時使用角色所在格。 */
function nearbyPoint(player: PlazaPoint, grid: WalkGrid): PlazaPoint {
  const origin = nearestWalkableCell(grid, player.x, player.y);
  for (const [dx, dy] of STAND_DIRECTIONS) {
    const x = origin.x + dx * STAND_DISTANCE;
    const y = origin.y + dy * STAND_DISTANCE;
    if (lineClear(grid, origin.x, origin.y, x, y)) return { x, y };
  }
  return origin;
}

/** 獨立管理一隻廣場寵物的巡邏。亂數、路徑和位置只存在於廣場場景。 */
export class PlazaPetPatrol {
  private position?: PlazaPoint;
  private facing: PlazaPoint = { x: 0, y: 1 };
  private path: PlazaPoint[] = [];
  private waitSeconds = 0;
  private chaseTarget?: PlazaPoint;

  /** 建立廣場寵物狀態。測試可以注入獨立的亂數來源。 */
  constructor(private readonly rng = Math.random) {}

  /** 更換寵物素材後清除上一隻寵物的位置及動作。 */
  reset(): void {
    this.position = undefined;
    this.facing = { x: 0, y: 1 };
    this.rest(0);
  }

  /** 依角色位置及行走格推進寵物。角色朝向由角色貼圖單獨處理。 */
  advance(player: PlazaPoint, grid: WalkGrid, dtSec: number, reducedMotion: boolean): PlazaPetPose {
    const position = this.position;
    const distance = position ? Math.hypot(player.x - position.x, player.y - position.y) : Infinity;
    if (!position || distance > TELEPORT_DISTANCE || (reducedMotion && distance > PATROL_MAX_DISTANCE)) {
      const nearby = nearbyPoint(player, grid);
      this.position = nearby;
      this.rest(reducedMotion ? 0 : this.idleDuration());
      return { position: nearby, facing: this.facing, moving: false };
    }
    if (reducedMotion) {
      this.rest(0);
      return { position, facing: this.facing, moving: false };
    }

    if (this.chaseTarget && distance <= CHASE_STOP_DISTANCE) this.rest(this.idleDuration());
    if (distance > CHASE_START_DISTANCE || this.chaseTarget) {
      if (!this.chaseTarget ||
          Math.hypot(player.x - this.chaseTarget.x, player.y - this.chaseTarget.y) >= grid.cellSize) {
        this.chaseTarget = { ...player };
        const target = nearestWalkableCell(grid, player.x, player.y);
        this.path = [...(pathTo(grid, position.x, position.y, target.x, target.y) ?? [])];
      }
      return this.walk(position, grid, CHASE_SPEED * dtSec);
    }

    if (!this.path.length) {
      this.waitSeconds -= dtSec;
      if (this.waitSeconds <= 0 && !this.pickPatrolPath(player, position, grid)) this.rest(IDLE_MIN_SECONDS);
    }
    return this.walk(position, grid, PATROL_SPEED * dtSec);
  }

  /** 以獨立亂數取樣每次抵達後的閒置時間。 */
  private idleDuration(): number {
    return IDLE_MIN_SECONDS + (IDLE_MAX_SECONDS - IDLE_MIN_SECONDS) * this.rng();
  }

  /** 尋找角色附近的可達巡邏點。有限重試讓狹窄格子內的寵物也能休息。 */
  private pickPatrolPath(player: PlazaPoint, position: PlazaPoint, grid: WalkGrid): boolean {
    for (let attempt = 0; attempt < PATROL_ATTEMPTS; attempt++) {
      const angle = this.rng() * 2 * Math.PI;
      const radius = PATROL_MIN_DISTANCE + this.rng() * (PATROL_MAX_DISTANCE - PATROL_MIN_DISTANCE);
      const x = player.x + Math.cos(angle) * radius;
      const y = player.y + Math.sin(angle) * radius;
      if (Math.hypot(x - position.x, y - position.y) < grid.cellSize) continue;
      const path = pathTo(grid, position.x, position.y, x, y);
      if (!path?.length) continue;
      this.path = [...path];
      return true;
    }
    return false;
  }

  /** 沿路徑前進一幀，按實際位移更新朝向。抵達巡邏點後開始閒置。 */
  private walk(position: PlazaPoint, grid: WalkGrid, travel: number): PlazaPetPose {
    const waypoint = this.path[0];
    if (!waypoint || travel <= 0) return { position, facing: this.facing, moving: false };
    const dx = waypoint.x - position.x;
    const dy = waypoint.y - position.y;
    const distance = Math.hypot(dx, dy);
    const fraction = Math.min(1, travel / (distance || 1));
    const next = { x: position.x + dx * fraction, y: position.y + dy * fraction };
    if (!lineClear(grid, position.x, position.y, next.x, next.y)) {
      this.rest(IDLE_MIN_SECONDS);
      return { position, facing: this.facing, moving: false };
    }
    if (travel >= distance) {
      this.path.shift();
      if (!this.path.length && !this.chaseTarget) this.rest(this.idleDuration());
    }
    if (distance === 0) return { position, facing: this.facing, moving: false };
    this.position = next;
    this.facing = { x: dx / distance, y: dy / distance };
    return { position: next, facing: this.facing, moving: true };
  }

  /** 清除目標，並在下一次巡邏前保留閒置時間。 */
  private rest(seconds: number): void {
    this.path = [];
    this.chaseTarget = undefined;
    this.waitSeconds = seconds;
  }
}
