import { describe, expect, it } from 'vitest';
import { GAMEPAD_BUTTON, gamepadMenuNav } from './grid-navigation';

/** 將測試指定的按鈕索引轉成手把狀態。 */
const buttons = (pressed: number[]): { pressed: boolean }[] =>
  Array.from({ length: 16 }, (_, index) => ({ pressed: pressed.includes(index) }));

describe('gamepad 十字鍵選單導航', () => {
  it('十字鍵對應四個方向，A 為確認、B 為返回', () => {
    expect(gamepadMenuNav(buttons([GAMEPAD_BUTTON.dpadUp]))).toMatchObject({ x: 0, y: -1, confirm: false, back: false });
    expect(gamepadMenuNav(buttons([GAMEPAD_BUTTON.dpadDown]))).toMatchObject({ x: 0, y: 1 });
    expect(gamepadMenuNav(buttons([GAMEPAD_BUTTON.dpadLeft]))).toMatchObject({ x: -1, y: 0 });
    expect(gamepadMenuNav(buttons([GAMEPAD_BUTTON.dpadRight]))).toMatchObject({ x: 1, y: 0 });
    expect(gamepadMenuNav(buttons([GAMEPAD_BUTTON.a]))).toMatchObject({ confirm: true });
    expect(gamepadMenuNav(buttons([GAMEPAD_BUTTON.b]))).toMatchObject({ back: true });
    expect(gamepadMenuNav(buttons([]))).toEqual({ x: 0, y: 0, confirm: false, back: false });
  });
});
