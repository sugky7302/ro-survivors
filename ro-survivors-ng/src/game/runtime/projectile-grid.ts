import type { RuntimeMonster } from '../spawning/wave-spawner';
import type { RuntimeProjectile } from './battle-runtime-state';

const CELL = 64;

/** 只供單次投射物更新共用。拖曳改變座標後必須丟棄，查詢結果不得跨次保留。 */
export class ProjectileGrid {
  private readonly cells = new Map<number, number[]>();
  private readonly indices: number[] = [];
  private readonly candidates: RuntimeMonster[] = [];
  private padding = 0;
  private readonly stride: number;
  private readonly left: number;
  private readonly top: number;
  private readonly bottom: number;
  readonly size: number;

  /** 每隻怪物只登記中心一次，查詢時補入全場最大碰撞半徑。 */
  constructor(private readonly monsters: readonly RuntimeMonster[]) {
    this.size = monsters.length;
    let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
    for (const m of monsters) {
      left = Math.min(left, m.x);
      top = Math.min(top, m.y);
      right = Math.max(right, m.x);
      bottom = Math.max(bottom, m.y);
      this.padding = Math.max(this.padding, m.radius);
    }
    this.left = Math.floor(left / CELL);
    this.top = Math.floor(top / CELL);
    this.bottom = Math.floor(bottom / CELL);
    this.stride = Math.floor(right / CELL) - this.left + 1;
    for (let i = 0; i < monsters.length; i++) {
      const m = monsters[i]!;
      const key = Math.floor(m.y / CELL) * this.stride + Math.floor(m.x / CELL) - this.left;
      const cell = this.cells.get(key);
      if (cell) cell.push(i);
      else this.cells.set(key, [i]);
    }
  }

  /** 一般投射物查終點，拖曳查整段。大範圍或過密時直接回傳原陣列。 */
  query(p: RuntimeProjectile, oldX: number, oldY: number): readonly RuntimeMonster[] {
    const pad = this.padding + p.radius;
    const x = p.carry ? oldX : p.x;
    const y = p.carry ? oldY : p.y;
    const left = Math.max(0, Math.floor((Math.min(x, p.x) - pad) / CELL) - this.left);
    const right = Math.min(this.stride - 1, Math.floor((Math.max(x, p.x) + pad) / CELL) - this.left);
    const top = Math.max(this.top, Math.floor((Math.min(y, p.y) - pad) / CELL));
    const bottom = Math.min(this.bottom, Math.floor((Math.max(y, p.y) + pad) / CELL));
    if ((right - left + 1) * (bottom - top + 1) > 32) return this.monsters;
    this.indices.length = 0;
    this.candidates.length = 0;
    for (let row = top; row <= bottom; row++) {
      for (let col = left; col <= right; col++) {
        const cell = this.cells.get(row * this.stride + col);
        if (!cell) continue;
        if (this.indices.length + cell.length > this.size / 12) return this.monsters;
        for (const i of cell) this.indices.push(i);
      }
    }
    // 以場上索引還原順序，避免穿透與命中觸發改變亂數消耗。
    this.indices.sort((a, b) => a - b);
    for (const i of this.indices) this.candidates.push(this.monsters[i]!);
    return this.candidates;
  }
}

/** 排除少量查詢、敵方彈幕與怪群集中場景，避免建表及排序成本。 */
export function useProjectileGrid(monsters: RuntimeMonster[], shots: RuntimeProjectile[], firstNew: number): boolean {
  if (monsters.length < 160 || shots.length < 64) return false;
  let count = 0;
  for (const p of shots) {
    if (p.owner === 'player' && p.id < firstNew && ++count >= 64) break;
  }
  if (count < 64) return false;
  const origin = monsters[0]!;
  let spread = 0;
  for (let i = 1; i < monsters.length; i += 4) {
    const m = monsters[i]!;
    if (Math.abs(m.x - origin.x) > 320 || Math.abs(m.y - origin.y) > 320) spread++;
    if (spread >= monsters.length / 16) return true;
  }
  return false;
}
