import { describe, expect, it } from 'vitest';
import { isTowerFloorMode, pauseQuitAction, pauseQuitLabel } from './pause-quit.rules';

describe('pause-quit 樓層模式讀取', () => {
  it('第 1 層樓層模式與一般無盡模式的暫停按鈕文字不同（原作 btn-quit）', () => {
    // 樓層模式第 1 層：floorsNext = 1
    expect(pauseQuitLabel(true, isTowerFloorMode(1), false, true)).toBe('battle.pause.exitFloor');
    // 一般無盡（波次）模式：floorsNext = null
    expect(pauseQuitLabel(true, isTowerFloorMode(null), false, true)).toBe('battle.pause.saveAndExitOnce');
    // 已用過暫存：Terminar y salir
    expect(pauseQuitLabel(true, isTowerFloorMode(null), true, true)).toBe('battle.pause.endAndExit');
    // 非無盡：Salir al menú
    expect(pauseQuitLabel(false, false, false, true)).toBe('battle.pause.suspendAndExit');
    expect(pauseQuitLabel(false, false, false, false)).toBe('battle.pause.endAndExit');
    expect(pauseQuitLabel(true, false, false, false)).toBe('battle.pause.endAndExit');
  });

  it('退出動作：樓層模式直接 abort，無盡波次可暫存時 suspend', () => {
    expect(pauseQuitAction(true, true, false, true)).toBe('abort');
    expect(pauseQuitAction(true, false, true, true)).toBe('abort');
    expect(pauseQuitAction(true, false, false, true)).toBe('suspend');
    expect(pauseQuitAction(true, false, false, false)).toBe('abort');
  });
});
