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

/** 只讀取按下狀態，允許裝置缺少部分按鈕。 */
export interface Pressable {
  readonly pressed: boolean;
}

/**
 * 依手把按鈕狀態回傳選單導航意圖：十字鍵 → 軸向，A → 確認，B → 返回。
 */
export function gamepadMenuNav(buttons: readonly Pressable[]): MenuNav {
  /** 未連接的按鈕一律視為放開。 */
  const held = (index: number): boolean => buttons[index]?.pressed ?? false;
  const x = (held(GAMEPAD_BUTTON.dpadRight) ? 1 : 0) - (held(GAMEPAD_BUTTON.dpadLeft) ? 1 : 0);
  const y = (held(GAMEPAD_BUTTON.dpadDown) ? 1 : 0) - (held(GAMEPAD_BUTTON.dpadUp) ? 1 : 0);
  return { x, y, confirm: held(GAMEPAD_BUTTON.a), back: held(GAMEPAD_BUTTON.b) };
}

export { gridNextIndex, type GridPoint } from '@engine';
