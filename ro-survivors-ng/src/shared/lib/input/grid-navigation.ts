/**
 * 手把十字鍵（D-pad）選單導航規則。對照原作 bundle 的按鈕索引：
 * `_y=0`(A)、`pp=1`(B)、`h2=12`(上)、`p2=13`(下)、`m2=14`(左)、`f2=15`(右)。
 * 純 TypeScript，不依賴 Angular。
 */

/** 標準手把按鈕索引（Gamepad API）。 */
export const GAMEPAD_BUTTON = {
  a: 0,
  b: 1,
  dpadUp: 12,
  dpadDown: 13,
  dpadLeft: 14,
  dpadRight: 15,
} as const;

/** 選單導航意圖（-1..1 的軸向）。 */
export interface MenuNav {
  x: number;
  y: number;
  confirm: boolean;
  back: boolean;
}

export interface Pressable {
  readonly pressed: boolean;
}

/**
 * 依手把按鈕狀態回傳選單導航意圖：十字鍵 → 軸向，A → 確認，B → 返回。
 */
export function gamepadMenuNav(buttons: readonly Pressable[]): MenuNav {
  const held = (index: number): boolean => buttons[index]?.pressed ?? false;
  const x = (held(GAMEPAD_BUTTON.dpadRight) ? 1 : 0) - (held(GAMEPAD_BUTTON.dpadLeft) ? 1 : 0);
  const y = (held(GAMEPAD_BUTTON.dpadDown) ? 1 : 0) - (held(GAMEPAD_BUTTON.dpadUp) ? 1 : 0);
  return { x, y, confirm: held(GAMEPAD_BUTTON.a), back: held(GAMEPAD_BUTTON.b) };
}

export interface GridPoint {
  x: number;
  y: number;
}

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
