/** 可平移的圓形物件。位置與半徑須為有限值，半徑不得為負。 */
export interface Disc {
  x: number;
  y: number;
  readonly radius: number;
}

/** 每個軸向格子記錄相距至多一格的物件索引。交集即為二維鄰域。 */
class AxisIndex {
  private readonly cells = new Map<number, Uint32Array>();

  /** 每個位元對應原始陣列的一個位置，避免查詢後重新排序。 */
  constructor(private readonly words: number) {}

  /** 登記新位置，讓相鄰格的查詢也能找到這個物件。 */
  add(cell: number, index: number): void {
    for (let offset = -1; offset <= 1; offset++) {
      const key = cell + offset;
      let bits = this.cells.get(key);
      if (!bits) {
        bits = new Uint32Array(this.words);
        this.cells.set(key, bits);
      }
      bits[index >>> 5] |= 1 << (index & 31);
    }
  }

  /** 跨格後立即更新索引，供本步尚未處理的配對使用。 */
  move(before: number, after: number, index: number): void {
    if (before === after) return;
    for (let offset = -1; offset <= 1; offset++) {
      this.cells.get(before + offset)![index >>> 5] &= ~(1 << (index & 31));
    }
    this.add(after, index);
  }

  /** 查詢可能接觸的索引。空格沒有候選物件。 */
  near(cell: number): Uint32Array | undefined {
    return this.cells.get(cell);
  }
}

/** 依原始索引順序就地分離相交圓。每對只計算一次，保留重合圓心的位置。 */
export function separateDiscs(discs: readonly Disc[], scale: number, speed: number, dt: number): void {
  const n = discs.length;
  if (n < 2) return;
  // 用雙精度保存每次寫入的結果。單精度會改變後續配對與重播。
  const data = new Float64Array(3 * n);
  const x = data.subarray(0, n);
  const y = data.subarray(n, 2 * n);
  const radius = data.subarray(2 * n);
  let maxRadius = 0;
  for (let i = 0; i < n; i++) {
    const disc = discs[i]!;
    x[i] = disc.x;
    y[i] = disc.y;
    radius[i] = disc.radius;
    maxRadius = Math.max(maxRadius, disc.radius);
  }
  // 格寬涵蓋最大的接觸距離，因此不相鄰的格子不可能接觸。
  const size = 2 * maxRadius * scale;
  if (!size) return;
  const words = Math.ceil(n / 32);
  const columns = new AxisIndex(words);
  const rows = new AxisIndex(words);
  for (let i = 0; i < n; i++) {
    columns.add(Math.floor(x[i]! / size), i);
    rows.add(Math.floor(y[i]! / size), i);
  }
  for (let i = 0; i < n - 1; i++) {
    let ax = x[i]!;
    let ay = y[i]!;
    const ar = radius[i]!;
    let col = Math.floor(ax / size);
    let row = Math.floor(ay / size);
    let xs = columns.near(col);
    let ys = rows.near(row);
    let cursor = i + 1;
    while (cursor < n && xs && ys) {
      const word = cursor >>> 5;
      const candidates = xs[word]! & ys[word]! & (-1 << (cursor & 31));
      if (!candidates) {
        cursor = (word + 1) * 32;
        continue;
      }
      // 取最低有效位，讓推擠順序與逐對迴圈完全相同。
      const j = word * 32 + 31 - Math.clz32(candidates & -candidates);
      cursor = j + 1;
      const bx = x[j]!;
      const by = y[j]!;
      const dx = ax - bx;
      const dy = ay - by;
      const minSep = (ar + radius[j]!) * scale;
      const dSq = dx * dx + dy * dy;
      if (dSq <= 0 || dSq >= minSep * minSep) continue;
      const d = Math.sqrt(dSq);
      const push = ((minSep - d) / minSep) * speed * dt;
      const offsetX = dx / d * push;
      const offsetY = dy / d * push;
      ax += offsetX;
      ay += offsetY;
      x[j] = bx - offsetX;
      y[j] = by - offsetY;
      columns.move(Math.floor(bx / size), Math.floor(x[j]! / size), j);
      rows.move(Math.floor(by / size), Math.floor(y[j]! / size), j);
      // a 此後只作為查詢中心，不再成為候選。跨格時從下一個索引繼續查詢。
      const nextCol = Math.floor(ax / size);
      const nextRow = Math.floor(ay / size);
      if (nextCol !== col) xs = columns.near(nextCol);
      if (nextRow !== row) ys = rows.near(nextRow);
      col = nextCol;
      row = nextRow;
    }
    discs[i]!.x = ax;
    discs[i]!.y = ay;
  }
  discs[n - 1]!.x = x[n - 1]!;
  discs[n - 1]!.y = y[n - 1]!;
}
