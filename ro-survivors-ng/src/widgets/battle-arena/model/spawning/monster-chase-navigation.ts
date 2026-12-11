import { cellIndexOf, nearestWalkableCell, WalkFlowField, type Point, type WalkCellGeometry, type WalkGrid } from '@shared/lib/walk-grid';
import type { BattleMapBounds } from '../battle-state';
import { hasWalkableLine, NEAREST_WALKABLE_CELL } from '../nearest-walkable';

/** 存活怪物的視線快取。跨格或屆期後重查。 */
interface ChaseSight {
  readonly from: number;
  readonly target: number;
  readonly expiresAt: number;
  readonly clear: boolean;
}

/** 供單場戰鬥共用的怪物追擊查詢。視線可通時可直走，遇牆才使用流場。 */
export class MonsterChaseNavigation {
  private readonly sight = new WeakMap<Point, ChaseSight>();
  private readonly cellSize: number;
  private readonly geometry: WalkCellGeometry;
  private readonly columns: number;
  private grid?: WalkGrid;
  private flow?: WalkFlowField;

  /** 讀取戰鬥地形的可行走遮罩。只有回呼的地形會於首次需要繞行時取樣。 */
  constructor(private readonly bounds: BattleMapBounds) {
    this.grid = bounds.walkGrid;
    this.geometry = bounds.walkGrid ?? bounds.walkCells ?? { cellSize: NEAREST_WALKABLE_CELL };
    this.cellSize = this.geometry.cellSize;
    this.columns = this.grid?.width ?? Math.ceil((bounds.width - (this.geometry.originX ?? 0)) / this.cellSize);
  }

  /** 直線不通時回傳流場的下一格中心。沒有通路時保留直線與牆邊碰撞解算。 */
  nextPoint(monster: Point & { readonly id: number }, target: Point, nowMs: number): Point | undefined {
    const fromCell = this.cellKey(monster);
    const targetCell = this.cellKey(target);
    let sight = this.sight.get(monster);
    if (!sight || sight.from !== fromCell || sight.target !== targetCell || sight.expiresAt <= nowMs) {
      sight = {
        from: fromCell,
        target: targetCell,
        // 錯開重查時機。追擊不消耗戰鬥亂數。
        expiresAt: nowMs + 300 + (monster.id % 13) * 15,
        clear: hasWalkableLine(this.bounds.isWalkable, monster.x, monster.y, target.x, target.y, this.geometry),
      };
      this.sight.set(monster, sight);
    }
    if (sight.clear) return undefined;
    this.flow ??= new WalkFlowField(this.getGrid());
    return this.flow.nextPoint(monster, target);
  }

  /** 從無效座標回到最近的可走格，供舊存檔座標及其他位移恢復使用。 */
  recover(point: Point): Point {
    return nearestWalkableCell(this.getGrid(), point.x, point.y);
  }

  /** 取得視線快取所用的行走格索引。 */
  private cellKey(point: Point): number {
    if (this.grid) return cellIndexOf(this.grid, point.x, point.y);
    const col = Math.floor((point.x - (this.geometry.originX ?? 0)) / this.cellSize);
    const row = Math.floor((point.y - (this.geometry.originY ?? 0)) / this.cellSize);
    return row * this.columns + col;
  }

  /** 有遮罩時直接重用。只有連續座標查詢時，取各行走格中心建立遮罩。 */
  private getGrid(): WalkGrid {
    if (this.grid) return this.grid;
    const { width, height, isWalkable } = this.bounds;
    const { originX = 0, originY = 0, cellSize } = this.geometry;
    const cols = this.columns;
    const rows = Math.ceil((height - originY) / cellSize);
    const mask = new Uint8Array(cols * rows);
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        const x = Math.min(width - 1, originX + (col + 0.5) * cellSize);
        const y = Math.min(height - 1, originY + (row + 0.5) * cellSize);
        mask[row * cols + col] = !isWalkable || isWalkable(x, y) ? 1 : 0;
      }
    }
    this.grid = { width: cols, height: rows, originX, originY, cellSize, mask };
    return this.grid;
  }
}
