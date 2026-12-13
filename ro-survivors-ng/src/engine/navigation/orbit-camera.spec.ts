import { describe, expect, it } from 'vitest';
import {
  applyOrbitWheelZoom,
  applyOrbitZoomFactor,
  clampOrbitZoom,
  orbitQeYawDelta,
  orbitYawDrag,
  stepOrbitCamera,
} from './orbit-camera';
import { orbitMoveByYaw } from './pointer';

describe('orbit-camera 共用規則', () => {
  it('zoomBy 用 log*1.1 並夾在 0..1', () => {
    expect(applyOrbitZoomFactor(0.2, Math.exp(0.5))).toBeCloseTo(0.2 + 0.5 * 1.1, 5);
    expect(applyOrbitZoomFactor(0.999, Math.exp(1))).toBe(1);
    expect(applyOrbitZoomFactor(0.001, Math.exp(-1))).toBe(0);
  });

  it('滾輪單位：-deltaY*0.001', () => {
    expect(applyOrbitWheelZoom(0.5, -100)).toBeCloseTo(0.5 + 0.1 * 1.1, 5);
    expect(applyOrbitWheelZoom(0.5, 100)).toBeCloseTo(0.5 - 0.1 * 1.1, 5);
  });

  it('指數平滑一幀的值', () => {
    const state = { yaw: 0, targetYaw: 1, zoom: 0, targetZoom: 1 };
    const next = stepOrbitCamera(state, 1 / 60);
    expect(next.yaw).toBeCloseTo(1 - Math.exp(-6 / 60), 5);
    expect(next.zoom).toBeCloseTo(1 - Math.exp(-6 / 60), 5);
  });

  it('yaw 接近時直接設成目標值', () => {
    const state = { yaw: 0.99995, targetYaw: 1, zoom: 0, targetZoom: 0 };
    expect(stepOrbitCamera(state, 1 / 60).yaw).toBe(1);
  });

  it('右鍵拖曳：targetYaw -= dx*0.005', () => {
    expect(orbitYawDrag(1, 10)).toBeCloseTo(1 - 10 * 0.005, 5);
  });

  it('Q/E＋手把右搖桿：s*dt*1.3', () => {
    expect(orbitQeYawDelta(true, false, 0, 1)).toBeCloseTo(1.3);
    expect(orbitQeYawDelta(false, false, 0.5, 1)).toBeCloseTo(-0.65);
  });

  it('clampOrbitZoom 夾 0..1', () => {
    expect(clampOrbitZoom(-0.1)).toBe(0);
    expect(clampOrbitZoom(1.5)).toBe(1);
  });
});

describe('orbitMoveByYaw 移動方向跟著鏡頭旋轉（原作 eN）', () => {
  it('方位角為 0 時不改變方向', () => {
    const m = orbitMoveByYaw(0, -1, 0);
    expect(m.x).toBeCloseTo(0);
    expect(m.y).toBeCloseTo(-1);
  });

  it('方位角為 π/2 時，畫面上方對應到世界的 -x 方向', () => {
    const m = orbitMoveByYaw(0, -1, Math.PI / 2);
    expect(m.x).toBeCloseTo(-1);
    expect(m.y).toBeCloseTo(0);
  });
});
