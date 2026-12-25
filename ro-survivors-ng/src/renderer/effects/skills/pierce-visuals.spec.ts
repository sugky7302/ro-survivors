import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import type { BattleEvent } from '@game/presentation';
import { PierceVisuals, pierceThrustTiming } from './pierce-visuals';

/** 建立可觀察實際繪製緩衝區的場景，武器掛點由測試提供。 */
function fixture() {
  const parent = new THREE.Group();
  const camera = new THREE.PerspectiveCamera();
  camera.position.set(0, 110, 130);
  camera.lookAt(0, 0, 0);
  const visuals = new PierceVisuals(parent, camera, () => 0);
  const mesh = parent.children[0] as THREE.Mesh<THREE.BufferGeometry, THREE.Material>;
  const pose = {
    pierceWeaponRevision: 1,
    readPierceWeaponTip: vi.fn((dx: number, dz: number, tip: THREE.Vector3) => {
      tip.set(dx * 18, 24, dz * 18);
      return true;
    }),
  };
  return { parent, visuals, mesh, pose, points: mesh.geometry.getAttribute('position') };
}

/** 產生測試用的施放與可見的接觸時點，兩者不代表實際傷害。 */
function cast(dirX = 1, dirY = 0, contactDelayMs = 110) {
  return { type: 'skill_cast' as const, skillId: 'pierce', x: 0, y: 0, dirX, dirY,
    castAction: 'cast' as const, contactDelayMs };
}

const hit: BattleEvent = {
  type: 'damage', x: 120, y: 0, amount: 10, crit: false, isPlayerTarget: false, targetDefId: 'poring', skillId: 'pierce',
};

const misses: BattleEvent = {
  type: 'fx', fx: 'fx_pierce', x: 120, y: 0, radius: 44, durationMs: 320,
};

const warningReducedCase = [
  [1, 0], [-1, 0], [0, 1], [0, -1],
] as const;

describe('連刺呈現', () => {
  it('前兩刺依序錯開，第三刺對齊實際命中並延伸到目標', () => {
    const { visuals, mesh, pose, points } = fixture();
    visuals.render([cast()], 0, 6, pose, 1, 'high', false);
    expect(mesh.geometry.drawRange.count).toBe(12);
    expect(points.getX(0)).toBe(18);
    expect(points.getZ(5)).toBeLessThan(0);
    visuals.render([], 55, 6, pose, 1, 'high', false);
    expect(mesh.geometry.drawRange.count).toBe(24);
    expect(points.getZ(17)).toBeGreaterThan(0);
    visuals.render([hit], 109, 6, pose, 1, 'high', false);
    expect(mesh.geometry.drawRange.count).toBe(78);
    expect(points.getX(71)).toBeGreaterThan(hit.x);
    expect(points.getZ(71)).toBeCloseTo(0);
    visuals.render([], 285, 6, pose, 1, 'high', false);
    expect(mesh.visible).toBe(false);
  });

  it.each(warningReducedCase)('自武器掛點沿 %s、%s 延伸且尊重透明度', (dx, dz) => {
    const { visuals, mesh, pose, points } = fixture();
    visuals.render([cast(dx, dz)], 0, 0, pose, 0.5, 'high', true);
    expect(mesh.visible).toBe(false);
    visuals.render([], 110, 0, pose, 0.5, 'high', true);
    expect(mesh.geometry.drawRange.count).toBe(12);
    expect(points.getX(0)).toBeCloseTo(dx * 18);
    expect(points.getZ(0)).toBeCloseTo(dz * 18);
    expect(points.getX(5)).toBeCloseTo(dx * 104);
    expect(points.getZ(5)).toBeCloseTo(dz * 104);
    expect(mesh.geometry.getAttribute('color').getW(1)).toBeLessThan(0.5);
  });

  it('南北向的矛尖偏離角色中線時，主刺仍穿向實際命中點', () => {
    const { visuals, pose, points } = fixture();
    pose.readPierceWeaponTip.mockImplementation((_dx, _dz, tip) => {
      tip.set(75, 55, 18);
      return true;
    });
    visuals.render([cast(0, -1)], 0, 0, pose, 1, 'high', true);
    visuals.render([{ ...hit, x: 0, y: -110 }], 110, 0, pose, 1, 'high', true);
    expect(points.getX(24)).toBe(75);
    expect(points.getZ(24)).toBe(18);
    expect(points.getX(29)).toBe(0);
    expect(points.getZ(29)).toBe(-118);
  });

  it('矛尖靠近矮怪時維持槍線方向', () => {
    const { visuals, mesh, pose, points } = fixture();
    pose.readPierceWeaponTip.mockImplementation((_dx, _dz, tip) => {
      tip.set(115, 100, 0);
      return true;
    });
    visuals.render([cast()], 0, 0, pose, 1, 'high', true);
    visuals.render([hit], 110, 0, pose, 1, 'high', true);
    expect(mesh.geometry.drawRange.count).toBe(36);
    expect(points.getX(29) - points.getX(24)).toBe(20);
    expect(points.getY(29) - points.getY(24)).toBe(-9);
  });

  it('落空仍繪製槍線。減少動態效果只保留第三刺與靜態星芒', () => {
    const { visuals, mesh, pose } = fixture();
    visuals.render([cast()], 0, 0, pose, 1, 'high', true);
    expect(mesh.visible).toBe(false);
    visuals.render([misses], 110, 0, pose, 1, 'high', true);
    expect(mesh.geometry.drawRange.count).toBe(12);
    const hitScene = fixture();
    hitScene.visuals.render([cast()], 0, 0, hitScene.pose, 1, 'high', true);
    hitScene.visuals.render([hit], 110, 0, hitScene.pose, 1, 'high', true);
    expect(hitScene.mesh.geometry.drawRange.count).toBe(36);
    const alpha = hitScene.mesh.geometry.getAttribute('color').getW(1);
    hitScene.visuals.render([], 150, 0, hitScene.pose, 1, 'high', true);
    expect(hitScene.mesh.geometry.getAttribute('color').getW(1)).toBe(alpha);
  });

  it('高攻速壓縮前刺與尾部。換裝或轉向時立即隱藏槍線', () => {
    expect(pierceThrustTiming(55)).toEqual({ first: 0, second: 27.5, tempo: 0.5 });
    const { visuals, mesh, pose } = fixture();
    visuals.render([cast(1, 0, 55)], 0, 0, pose, 1, 'low', false);
    visuals.render([], 27.5, 0, pose, 1, 'low', false);
    expect(mesh.geometry.drawRange.count).toBe(24);
    visuals.render([], 87, 0, pose, 1, 'low', false);
    expect(mesh.visible).toBe(false);
    visuals.render([cast()], 120, 0, pose, 1, 'high', false);
    visuals.render([], 130, 2, pose, 1, 'high', false);
    expect(mesh.visible).toBe(false);
    visuals.render([cast()], 150, 2, pose, 1, 'high', false);
    pose.pierceWeaponRevision += 1;
    visuals.render([], 160, 2, pose, 1, 'high', false);
    expect(mesh.visible).toBe(false);
  });

  it('暫停保留影格。離場時釋放幾何及材質', () => {
    const { visuals, mesh, pose, parent, points } = fixture();
    const geometry = vi.spyOn(mesh.geometry, 'dispose');
    const material = vi.spyOn(mesh.material, 'dispose');
    visuals.render([cast()], 0, 0, pose, 1, 'high', false);
    visuals.render([], 55, 0, pose, 1, 'high', false);
    const visible = [...points.array];
    visuals.pause([hit]);
    expect(points.array).toEqual(new Float32Array(visible));
    visuals.render([], 55, 0, pose, 1, 'high', false);
    expect(mesh.geometry.drawRange.count).toBe(78);
    visuals.render([], 60, 0, pose, 1, 'high', false);
    expect(mesh.geometry.drawRange.count).toBe(78);
    visuals.clear();
    expect(mesh.visible).toBe(false);
    visuals.dispose();
    expect(geometry).toHaveBeenCalledOnce();
    expect(material).toHaveBeenCalledOnce();
    expect(parent.children).toHaveLength(0);
  });
});
