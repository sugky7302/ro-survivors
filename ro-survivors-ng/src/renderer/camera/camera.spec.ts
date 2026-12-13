import { describe, expect, it } from 'vitest';
import { CAMERA_LIMITS, clampPitch, clampZoom, rotateBy, wrapAngle, zoomBy } from './camera';

describe('camera 純規則', () => {
  it('clampZoom 夾在 1..3', () => {
    expect(clampZoom(0)).toBe(CAMERA_LIMITS.minZoom);
    expect(clampZoom(5)).toBe(CAMERA_LIMITS.maxZoom);
    expect(clampZoom(2)).toBe(2);
  });

  it('clampPitch 夾在合法範圍', () => {
    expect(clampPitch(-1)).toBe(CAMERA_LIMITS.minPitch);
    expect(clampPitch(9)).toBe(CAMERA_LIMITS.maxPitch);
  });

  it('wrapAngle 包回 [0, 2π)', () => {
    expect(wrapAngle(-0.1)).toBeCloseTo(Math.PI * 2 - 0.1);
    expect(wrapAngle(Math.PI * 3)).toBeCloseTo(Math.PI);
  });

  it('zoomBy 套用增量並夾鉗', () => {
    const state = { angle: 0, zoom: 2, targetX: 0, targetY: 0 };
    expect(zoomBy(state, 0.5).zoom).toBe(2.5);
    expect(zoomBy(state, -10).zoom).toBe(CAMERA_LIMITS.minZoom);
  });

  it('rotateBy 套用增量並包回', () => {
    const state = { angle: 0, zoom: 1, targetX: 0, targetY: 0 };
    expect(rotateBy(state, 0.5).angle).toBeCloseTo(0.5);
    expect(rotateBy(state, -0.1).angle).toBeCloseTo(Math.PI * 2 - 0.1);
  });
});
