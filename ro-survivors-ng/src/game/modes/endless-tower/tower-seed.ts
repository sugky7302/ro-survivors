const KNUTH_GOLDEN = 2654435761;

/** 原作 `(this.g.seed ^ Math.imul(t, 2654435761)) >>> 0`：樓層 t 的固定抽卡種子。 */
export function towerFloorCardSeed(baseSeed: number, floor: number): number {
  return (baseSeed ^ Math.imul(floor, KNUTH_GOLDEN)) >>> 0;
}
