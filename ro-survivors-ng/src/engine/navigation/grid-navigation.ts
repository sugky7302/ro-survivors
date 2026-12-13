/** 以欄和列表示焦點移動方向。兩軸同時有值時先處理列。 */
export interface GridPoint {
  x: number;
  y: number;
}

/** 將移動後的欄或列限制在現有格網內。 */
const clamp = (value: number, min: number, max: number): number => Math.max(min, Math.min(max, value));

/**
 * 在二維方格（columns 欄、row-major）中依方向移動焦點，越界則停留在原格。
 * current 需為有效索引（0..total-1），否則回傳原值。
 */
export function gridNextIndex(
  current: number,
  columns: number,
  total: number,
  direction: GridPoint,
): number {
  if (total <= 0 || columns <= 0 || current < 0 || current >= total) return current;
  const rows = Math.ceil(total / columns);
  const col = current % columns;
  const row = Math.floor(current / columns);
  if (direction.y !== 0) {
    const nextRow = clamp(row + direction.y, 0, rows - 1);
    const next = nextRow * columns + col;
    return next < total ? next : current;
  }
  if (direction.x !== 0) {
    const nextCol = clamp(col + direction.x, 0, columns - 1);
    const next = row * columns + nextCol;
    return next < total ? next : current;
  }
  return current;
}
