import { describe, expect, it } from 'vitest';
import { deadzone, joystickVector, keyboardMove, normalizeMove, pinchIntent } from './math';

describe('input math', () => {
  it('normalizeMove 把長度大於 1 的向量夾到單位圓', () => {
    const v = normalizeMove(3, 4);
    expect(Math.hypot(v.x, v.y)).toBeCloseTo(1);
    expect(v.x / v.y).toBeCloseTo(3 / 4);
  });

  it('normalizeMove 保留單位圓內向量', () => {
    expect(normalizeMove(0.5, 0.5)).toEqual({ x: 0.5, y: 0.5 });
  });

  it('deadzone 抑制小於門檻的軸值', () => {
    expect(deadzone(0.1)).toBe(0);
    expect(deadzone(-0.1)).toBe(0);
  });

  it('deadzone 把超過門檻的軸值重新映射到 0..1', () => {
    expect(deadzone(0.6, 0.2)).toBeCloseTo(0.5);
    expect(deadzone(-0.6, 0.2)).toBeCloseTo(-0.5);
  });

  it('joystickVector 依起點與拖曳點計算方向', () => {
    expect(joystickVector(0, 0, 30, 0, 60)).toEqual({ x: 0.5, y: 0 });
  });

  it('keyboardMove 合併四方向', () => {
    expect(keyboardMove({ up: false, down: false, left: false, right: true })).toEqual({ x: 1, y: 0 });
    expect(keyboardMove({ up: true, down: true, left: false, right: false })).toEqual({ x: 0, y: 0 });
  });

  it('pinchIntent 計算縮放與旋轉增量', () => {
    const intent = pinchIntent({ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 0, y: 0 }, { x: 20, y: 0 });
    expect(intent.zoom).toBeCloseTo(2);
    expect(intent.rotate).toBeCloseTo(0);
  });
});
