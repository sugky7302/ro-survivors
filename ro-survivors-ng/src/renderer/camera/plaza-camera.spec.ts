import { describe, expect, it } from 'vitest';
import {
  PLAZA_CAMERA,
  applyPlazaWheelZoom,
  computePlazaCameraPose,
  createPlazaCamera,
  plazaCameraDistance,
  plazaCameraFov,
  plazaCameraOrbit,
  plazaCameraPitch,
  stepPlazaCamera,
} from './plaza-camera';

describe('plaza-camera', () => {
  it('預設縮放為原作大廳 targetZoom 0.3，並符合距離／俯角／FOV 公式', () => {
    const cam = createPlazaCamera();
    expect(cam.zoom).toBe(0.3);
    expect(cam.targetZoom).toBe(0.3);
    expect(plazaCameraDistance(0)).toBeCloseTo(1250, 3);
    expect(plazaCameraDistance(1)).toBeCloseTo(300, 3);
    expect(plazaCameraDistance(0.3)).toBeCloseTo(1250 * Math.pow(300 / 1250, 0.3), 3);
    expect(plazaCameraPitch(0)).toBeCloseTo(PLAZA_CAMERA.farPitch, 4);
    expect(plazaCameraPitch(1)).toBeCloseTo(PLAZA_CAMERA.nearPitch, 4);
    expect(plazaCameraFov(0)).toBeCloseTo(10, 4);
    expect(plazaCameraFov(0.7)).toBeCloseTo(45, 4);
    expect(plazaCameraFov(1)).toBeCloseTo(45, 4);
  });

  it('滾輪往上放大、往下縮小並夾回 [0, 1]', () => {
    const zoomedIn = applyPlazaWheelZoom(0.3, -200);
    expect(zoomedIn).toBeGreaterThan(0.3);
    const zoomedOut = applyPlazaWheelZoom(0.3, 200);
    expect(zoomedOut).toBeLessThan(0.3);
    expect(applyPlazaWheelZoom(0.95, -2000)).toBe(1);
    expect(applyPlazaWheelZoom(0.05, 2000)).toBe(0);
  });

  it('直向行動版會套用原作比例拉遠鏡頭，並隨平滑函式收斂至目標值', () => {
    const desktopOrbit = plazaCameraOrbit(0.3, 1280, 800);
    const mobileOrbit = plazaCameraOrbit(0.3, 390, 844);
    expect(mobileOrbit).toBeGreaterThan(desktopOrbit * 1.4);

    const pose = computePlazaCameraPose(createPlazaCamera(0.3), 2048, 2378, 0, 1280, 800);
    expect(pose.aspect).toBeCloseTo(1280 / 800, 4);
    expect(pose.eye.y).toBeGreaterThan(pose.lookAt.y);
    expect(pose.eye.z).toBeGreaterThan(pose.lookAt.z);

    let state = { ...createPlazaCamera(0.3), targetZoom: 0.7, targetYaw: 0.5 };
    state = stepPlazaCamera(state, 0.1);
    expect(state.zoom).toBeGreaterThan(0.3);
    expect(state.zoom).toBeLessThan(0.7);
    expect(state.yaw).toBeGreaterThan(0);
  });
});

describe('plaza-camera 與原作量測一致（wave147）', () => {
  it('1280×800、zoom 0.3 的相機姿態等於原作量測值', () => {
    const pose = computePlazaCameraPose(createPlazaCamera(0.3), 2048, 2378, 0, 1280, 800);
    // 原作 `__qaLobby.world3d.activeCamera` 量測：fov 23.78、水平距離 1034、camY 1267。
    expect(pose.fov).toBeCloseTo(23.78, 2);
    expect(Math.abs(pose.eye.z - pose.lookAt.z)).toBeCloseTo(1034, 0);
    expect(pose.eye.y).toBeGreaterThan(1200);
    expect(pose.eye.y).toBeLessThan(1320);
  });

  it('390×844（直向）的相機姿態等於原作量測值', () => {
    const pose = computePlazaCameraPose(createPlazaCamera(0.3), 2048, 2378, 0, 390, 844);
    // 原作量測：fov 23.77、水平距離 1601、camY 1940。
    expect(pose.fov).toBeCloseTo(23.776, 2);
    expect(Math.abs(pose.eye.z - pose.lookAt.z)).toBeCloseTo(1601, 0);
    expect(pose.eye.y).toBeGreaterThan(1900);
    expect(pose.eye.y).toBeLessThan(1990);
  });

  it('縮放範圍 0..1，預設 0.3', () => {
    expect(PLAZA_CAMERA.minZoom).toBe(0);
    expect(PLAZA_CAMERA.maxZoom).toBe(1);
    expect(createPlazaCamera().zoom).toBe(0.3);
    expect(createPlazaCamera(-1).zoom).toBe(0);
    expect(createPlazaCamera(9).zoom).toBe(1);
  });
});
