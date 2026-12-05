import { describe, expect, it } from 'vitest';
import { GAMEPAD_BUTTON, gamepadMenuNav, gridNextIndex } from './grid-navigation';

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

  it('方格導航依 row-major 移動且越界時停留在原格', () => {
    // 3 欄 2 列（6 項）：0 1 2 / 3 4 5
    expect(gridNextIndex(0, 3, 6, { x: 0, y: 1 })).toBe(3);
    expect(gridNextIndex(4, 3, 6, { x: 0, y: -1 })).toBe(1);
    expect(gridNextIndex(0, 3, 6, { x: 0, y: -1 })).toBe(0); // 上界停留
    expect(gridNextIndex(5, 3, 6, { x: 0, y: 1 })).toBe(5); // 下界停留
    expect(gridNextIndex(1, 3, 6, { x: 1, y: 0 })).toBe(2);
    expect(gridNextIndex(2, 3, 6, { x: 1, y: 0 })).toBe(2); // 右界停留
    expect(gridNextIndex(4, 3, 6, { x: -1, y: 0 })).toBe(3);
  });

  it('方格導航不越出末列未滿的邊界', () => {
    // 3 欄 5 項（末列僅 2 項）：0 1 2 / 3 4
    expect(gridNextIndex(1, 3, 5, { x: 0, y: 1 })).toBe(4);
    expect(gridNextIndex(4, 3, 5, { x: 1, y: 0 })).toBe(4); // 末列無第 3 格
    expect(gridNextIndex(0, 3, 5, { x: 0, y: -1 })).toBe(0);
  });
});
