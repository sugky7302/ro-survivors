/** 鍵盤按鍵與遊戲動作的對應。 */

export const KeyAction = {
  MoveUp: 'moveUp',
  MoveDown: 'moveDown',
  MoveLeft: 'moveLeft',
  MoveRight: 'moveRight',
  RotateLeft: 'rotateLeft',
  RotateRight: 'rotateRight',
  Pause: 'pause',
  Mute: 'mute',
  Confirm: 'confirm',
} as const;
/** 由 KeyAction 常數取得可用值。 */
export type KeyAction = (typeof KeyAction)[keyof typeof KeyAction];

/** 依原作控制提示：WASD／方向鍵移動，Q/E 轉鏡頭，Esc 暫停，M 靜音，Enter 確認。 */
export const KEY_BINDINGS: Readonly<Record<string, KeyAction>> = {
  KeyW: 'moveUp',
  ArrowUp: 'moveUp',
  KeyS: 'moveDown',
  ArrowDown: 'moveDown',
  KeyA: 'moveLeft',
  ArrowLeft: 'moveLeft',
  KeyD: 'moveRight',
  ArrowRight: 'moveRight',
  KeyQ: 'rotateLeft',
  KeyE: 'rotateRight',
  Escape: 'pause',
  KeyM: 'mute',
  Enter: 'confirm',
  Space: 'confirm',
};

/** 回傳按鍵對應的動作；未綁定回傳 undefined。 */
export function keyAction(code: string): KeyAction | undefined {
  return KEY_BINDINGS[code];
}
