
/** 跨影格保留同一累計浮字的格座標、層級與上移距離。 */
export interface DamageTotalPlacement {
  column: number;
  row: number;
  layer: number;
  offsetY: number;
}

const CELL_WIDTH = 90;
const CELL_HEIGHT = 45;
const CELL_MARGIN = 5;
const LAYERS = 4;
// 一般鏡頭下約一個字高。畫布繪製還會以實際字形高度避免同格互蓋。
const LAYER_STEP = 26;
const FILL_PIXELS_PER_MS = 0.24;

/** 在螢幕格邊界保留一小段空間，免得輕微鏡頭位移讓浮字重排。 */
function stableCell(pixel: number, size: number, previous: number): number {
  return pixel >= previous * size - CELL_MARGIN && pixel < (previous + 1) * size + CELL_MARGIN
    ? previous : Math.floor(pixel / size);
}

/** 選出各螢幕格中傷害最高的浮字，並沿用仍入選浮字的相對層級。 */
export class DamageTotalGrid {
  private readonly bucketMask: number;
  private readonly counts: Uint8Array;
  private readonly columns: Int32Array;
  private readonly rows: Int32Array;
  private readonly buckets: Uint16Array;
  private readonly leaders: Uint16Array;
  private readonly previous = new Int8Array(LAYERS);
  private readonly oldLayers: Int8Array;
  private readonly amounts: Float64Array;
  private readonly entries: (DamageTotalPlacement | undefined)[];
  /** 入選浮字的原索引。每格由下往上排列，有效項目數由 settle 回傳。 */
  readonly order: Uint16Array;
  private bucketCount = 0;

  /** 在建立繪製層時依同時存在的浮字上限配置緩衝區。 */
  constructor(capacity: number) {
    const bucketCapacity = 2 ** Math.ceil(Math.log2(capacity * 2));
    this.bucketMask = bucketCapacity - 1;
    this.counts = new Uint8Array(bucketCapacity);
    this.columns = new Int32Array(bucketCapacity);
    this.rows = new Int32Array(bucketCapacity);
    this.buckets = new Uint16Array(capacity);
    this.leaders = new Uint16Array(bucketCapacity * LAYERS);
    this.oldLayers = new Int8Array(capacity);
    this.amounts = new Float64Array(capacity);
    this.entries = new Array(capacity);
    this.order = new Uint16Array(capacity);
  }

  /** 清空上一影格使用的格，保留所有緩衝區與個別浮字的層位。 */
  begin(): void {
    for (let i = 0; i < this.bucketCount; i++) this.counts[this.buckets[i]!] = 0;
    this.bucketCount = 0;
    this.entries.fill(undefined);
  }

  /** 記錄一筆畫面上的累計浮字。落選時只標記隱藏，保留累計狀態。 */
  offer(index: number, entry: DamageTotalPlacement, x: number, y: number, amount: number): void {
    const column = stableCell(x, CELL_WIDTH, entry.column);
    const row = stableCell(y, CELL_HEIGHT, entry.row);
    this.oldLayers[index] = column === entry.column && row === entry.row ? entry.layer : -1;
    entry.column = column;
    entry.row = row;
    entry.layer = -1;
    this.entries[index] = entry;
    this.amounts[index] = amount;

    let bucket = (Math.imul(column, 73856093) ^ Math.imul(row, 19349663)) & this.bucketMask;
    while (this.counts[bucket] && (this.columns[bucket] !== column || this.rows[bucket] !== row)) {
      bucket = (bucket + 1) & this.bucketMask;
    }
    const count = this.counts[bucket]!;
    if (count === 0) {
      this.buckets[this.bucketCount++] = bucket;
      this.columns[bucket] = column;
      this.rows[bucket] = row;
    }

    // 每格只需保留前四名。平手以已有層位優先，避免相等傷害來回換位。
    const start = bucket * LAYERS;
    let rank = Math.min(count, LAYERS - 1);
    if (count === LAYERS && !this.ranksBefore(index, this.leaders[start + rank]!)) return;
    while (rank > 0 && this.ranksBefore(index, this.leaders[start + rank - 1]!)) {
      this.leaders[start + rank] = this.leaders[start + rank - 1]!;
      rank--;
    }
    this.leaders[start + rank] = index;
    if (count < LAYERS) this.counts[bucket] = count + 1;
  }

  /** 先比較累計值。同分時保留已顯示的浮字及首次看到的順序。 */
  private ranksBefore(index: number, other: number): boolean {
    const difference = this.amounts[index]! - this.amounts[other]!;
    return difference > 0 || (difference === 0 && this.oldLayers[index]! >= 0 && this.oldLayers[other]! < 0);
  }

  /** 只在層位空出時向下補位。新入選浮字位於現有浮字上方。 */
  settle(deltaMs: number, reducedMotion: boolean): number {
    let written = 0;
    for (let i = 0; i < this.bucketCount; i++) {
      const bucket = this.buckets[i]!;
      const count = this.counts[bucket]!;
      const start = bucket * LAYERS;
      this.previous.fill(-1);
      for (let rank = 0; rank < count; rank++) {
        const position = this.oldLayers[this.leaders[start + rank]!]!;
        if (position >= 0) this.previous[position] = rank;
      }

      let layer = 0;
      let minimum = 0;
      for (let previous = 0; previous < LAYERS; previous++) {
        const rank = this.previous[previous]!;
        if (rank < 0) continue;
        const index = this.leaders[start + rank]!;
        const entry = this.entries[index]!;
        entry.layer = layer++;
        entry.offsetY = reducedMotion ? minimum : Math.max(minimum, entry.offsetY - deltaMs * FILL_PIXELS_PER_MS);
        minimum = entry.offsetY + LAYER_STEP;
        this.order[written++] = index;
      }
      for (let rank = 0; rank < count; rank++) {
        const index = this.leaders[start + rank]!;
        const entry = this.entries[index]!;
        if (entry.layer >= 0) continue;
        entry.layer = layer++;
        entry.offsetY = minimum;
        minimum += LAYER_STEP;
        this.order[written++] = index;
      }
    }
    return written;
  }
}
