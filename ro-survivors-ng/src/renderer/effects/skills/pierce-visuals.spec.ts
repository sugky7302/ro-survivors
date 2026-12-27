import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import type { BattleEvent } from '@game/presentation';
import { PierceVisuals, pierceThrustTiming } from './pierce-visuals';

/** 建立可量測畫面座標與繪製層的場景。 */
function fixture(aspect = 390 / 844) {
  const parent = new THREE.Group();
  const camera = new THREE.PerspectiveCamera(50, aspect);
  camera.position.set(0, 180, 240);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  const visuals = new PierceVisuals(parent, camera, () => 0);
  const mesh = parent.children[0] as THREE.Mesh<THREE.BufferGeometry, THREE.Material>;
  const height = 0.26;
  const pose = {
    pierceWeaponRevision: 1,
    readPierceHeight: () => height,
    readPierceWeaponTip: vi.fn((_dx: number, _dz: number, tip: THREE.Vector3) => {
      tip.set(55, 40, 0);
      return true;
    }),
  };
  const buffer = mesh.geometry.getAttribute('position');
  /** 讀取等比例畫面座標，讓直向與桌面投影可直接比較。 */
  const point = (index: number): THREE.Vector2 => {
    const projected = new THREE.Vector3().fromBufferAttribute(buffer, index).project(camera);
    return new THREE.Vector2(projected.x * aspect, projected.y);
  };
  /** 把目標的命中中心投影至同一組畫面座標。 */
  const target = (x: number, z: number): THREE.Vector2 => {
    const projected = new THREE.Vector3(x, 20, z).project(camera);
    return new THREE.Vector2(projected.x * aspect, projected.y);
  };
  return { parent, visuals, mesh, pose, buffer, point, target, height, camera };
}

/** 產生出手事件。可選的落點不會在本幀建立星芒。 */
function cast(contactDelayMs = 110, contactPoint?: { x: number; y: number }): Extract<BattleEvent, { type: 'skill_cast' }> {
  return { type: 'skill_cast', skillId: 'pierce', x: 0, y: 0, dirX: 1, dirY: 0,
    castAction: 'cast', contactDelayMs, contactPoint };
}

const hit = {
  type: 'damage', x: 135, y: 0, amount: 10, crit: false, isPlayerTarget: false, targetDefId: 'poring', skillId: 'pierce',
} as const satisfies BattleEvent;
const meleeFx = { type: 'fx', fx: 'fx_pierce', x: 120, y: 0, radius: 44, durationMs: 320 } as const satisfies BattleEvent;

/** 量測槍線與瞄準線之間的帶符號角度。 */
function aimAngle(from: THREE.Vector2, end: THREE.Vector2, target: THREE.Vector2): number {
  const axis = end.sub(from).normalize();
  const aim = target.sub(from).normalize();
  return Math.atan2(aim.cross(axis), aim.dot(axis));
}

describe('連刺呈現', () => {
  it.each([390 / 844, 1440 / 900])('前刺指向命中點兩側，三道槍光在接觸格可辨（比例 %s）', aspect => {
    const { visuals, mesh, pose, point, target } = fixture(aspect);
    visuals.render([cast(110, hit)], 0, 6, pose, 1, 'high', false);
    expect(mesh.geometry.drawRange.count).toBe(24);
    expect(aimAngle(point(12), point(17), target(hit.x, hit.y))).toBeCloseTo(0, 4);
    visuals.render([], 55, 6, pose, 1, 'high', false);
    expect(mesh.geometry.drawRange.count).toBe(48);
    expect(aimAngle(point(36), point(41), target(hit.x, hit.y))).toBeCloseTo(0, 4);
    expect(point(17).sub(point(12)).normalize().dot(point(41).sub(point(36)).normalize())).toBeLessThan(0.999);
    const launched = pose.readPierceWeaponTip.mock.calls.length;
    visuals.render([hit], 110, 6, pose, 1, 'high', false);
    expect(mesh.geometry.drawRange.count).toBe(192);
    expect(pose.readPierceWeaponTip.mock.calls.length).toBe(launched + 1);
    expect(aimAngle(point(60), point(65), target(hit.x, hit.y))).toBeCloseTo(0, 4);
    expect(point(65).x).toBeGreaterThan(target(hit.x, hit.y).x);
    visuals.render([], 286, 6, pose, 1, 'high', false);
    expect(mesh.visible).toBe(false);
  });

  it.each(Array.from({ length: 8 }, (_, index) => index))('夾住第 %s 個方向的抬槍角度，三道槍線仍穿過命中點', index => {
    const { visuals, pose, point, target, camera, height } = fixture();
    const angle = index * Math.PI / 4;
    const x = Math.cos(angle) * 135;
    const y = Math.sin(angle) * 135;
    const destination = target(x, y);
    const reference = destination.clone().sub(target(0, 0)).normalize();
    const exaggerated = reference.clone().rotateAround(new THREE.Vector2(), Math.PI / 2);
    const requestedDistance = height * 0.82;
    const tip = destination.clone().addScaledVector(exaggerated, -requestedDistance);
    const depth = new THREE.Vector3(x, 20, y).project(camera).z;
    pose.readPierceWeaponTip.mockImplementation((_dx, _dz, output) => {
      output.set(tip.x / camera.aspect, tip.y, depth).unproject(camera);
      return true;
    });
    visuals.render([{ ...cast(110, { x, y }), dirX: Math.cos(angle), dirY: Math.sin(angle) }], 0, 0, pose, 1, 'high', false);
    visuals.render([], 55, 0, pose, 1, 'high', false);
    visuals.render([{ ...hit, x, y }], 110, 0, pose, 1, 'high', false);
    for (const [vertex, limit] of [[12, 25], [36, 13], [60, 25]] as const) {
      const start = point(vertex);
      const end = point(vertex + 5);
      const thrust = end.clone().sub(start).normalize();
      expect(THREE.MathUtils.radToDeg(Math.acos(THREE.MathUtils.clamp(thrust.dot(reference), -1, 1)))).toBeCloseTo(limit, 3);
      expect(aimAngle(start, end.clone(), destination.clone())).toBeCloseTo(0, 4);
      expect(end.clone().sub(destination).dot(thrust)).toBeGreaterThan(0);
      expect(tip.clone().sub(start).dot(reference)).toBeGreaterThan(0);
    }
    expect(point(60).distanceTo(point(65))).toBeCloseTo(1.3 * height, 4);
  });

  it('接近目標時向後延伸，主刺仍保有角色比例及實線核心', () => {
    const { visuals, mesh, pose, point, target, height } = fixture();
    pose.readPierceWeaponTip.mockImplementation((_dx, _dz, tip) => {
      tip.set(130, 20, 0);
      return true;
    });
    visuals.render([cast(), hit], 110, 6, pose, 1, 'high', true);
    expect(mesh.geometry.drawRange.count).toBe(54);
    expect(point(6).x).toBeLessThan(target(130, 0).x);
    expect(point(6).distanceTo(point(11))).toBeCloseTo(1.3 * height, 4);
    expect(point(7).distanceTo(point(8))).toBeCloseTo(0.2 * height, 4);
    expect(mesh.geometry.getAttribute('color').getW(13)).toBe(1);
  });

  it('落空保留槍光，減少動態效果省略殘影且保留實際命中星芒', () => {
    const { visuals, mesh, pose } = fixture();
    visuals.render([cast()], 0, 0, pose, 0.5, 'high', true);
    expect(mesh.visible).toBe(false);
    visuals.render([meleeFx], 110, 0, pose, 0.5, 'high', true);
    expect(mesh.geometry.drawRange.count).toBe(18);
    expect(mesh.geometry.getAttribute('color').getW(13)).toBe(0.5);
    const contact = fixture();
    contact.visuals.render([cast()], 0, 0, contact.pose, 1, 'high', true);
    contact.visuals.render([hit], 110, 0, contact.pose, 1, 'high', true);
    expect(contact.mesh.geometry.drawRange.count).toBe(54);
    expect(contact.mesh.geometry.getAttribute('color').getW(13)).toBe(1);
    contact.visuals.render([], 150, 0, contact.pose, 1, 'high', true);
    expect(contact.mesh.geometry.getAttribute('color').getW(13)).toBe(1);
  });

  it('高攻速壓縮時序，換裝或轉向時結束槍線', () => {
    expect(pierceThrustTiming(55)).toEqual({ first: 0, second: 27.5, tempo: 0.5 });
    const { visuals, mesh, pose } = fixture();
    visuals.render([cast(55)], 0, 0, pose, 1, 'low', false);
    visuals.render([], 27.5, 0, pose, 1, 'low', false);
    expect(mesh.geometry.drawRange.count).toBe(48);
    visuals.render([], 87, 0, pose, 1, 'low', false);
    expect(mesh.visible).toBe(false);
    visuals.render([cast()], 120, 0, pose, 1, 'high', false);
    visuals.render([], 130, 2, pose, 1, 'high', false);
    expect(mesh.visible).toBe(false);
    visuals.render([cast()], 150, 2, pose, 1, 'high', false);
    pose.pierceWeaponRevision++;
    visuals.render([], 160, 2, pose, 1, 'high', false);
    expect(mesh.visible).toBe(false);
  });

  it.each([false, true])('三道槍線在同一槍口相隔 35 毫秒啟動，接觸先交付火花。減少動態為 %s', reduced => {
    const { visuals, mesh, pose, point, camera } = fixture();
    const paths = [{ x: 88, y: 0 }, { x: 89, y: -38 }, { x: 101, y: 44 }];
    const effects = paths.map((end, index) => ({
      type: 'fx', fx: 'fx_trident_lance', x: 0, y: 0, targetX: end.x, targetY: end.y, radius: 14,
      angle: index === 0 ? 0 : index === 1 ? -1 : 1,
    } as const));
    visuals.render([cast(110, paths[0])], 0, 6, pose, 1, 'high', reduced);
    pose.readPierceWeaponTip.mockClear();
    const sparkVertices = reduced ? 36 : 90;
    visuals.render([{ ...hit, ...paths[0] }, ...effects], 110, 6, pose, 1, 'high', reduced);
    expect(pose.readPierceWeaponTip).toHaveBeenCalledOnce();
    expect(mesh.geometry.drawRange.count).toBe(24 + sparkVertices);
    visuals.render([], 144, 6, pose, 1, 'high', reduced);
    expect(mesh.geometry.drawRange.count).toBe(24 + sparkVertices);
    visuals.render([], 145, 6, pose, 1, 'high', reduced);
    expect(mesh.geometry.drawRange.count).toBe(48 + sparkVertices);
    visuals.render([], 180, 6, pose, 1, 'high', reduced);
    expect(mesh.geometry.drawRange.count).toBe(72 + sparkVertices);
    visuals.render([], 330, 6, pose, 1, 'high', reduced);
    expect(mesh.geometry.drawRange.count).toBe(72);
    const projectedTip = new THREE.Vector3(55, 40, 0).project(camera);
    const origin = new THREE.Vector2(projectedTip.x * camera.aspect, projectedTip.y);
    const [middle, left, right] = [0, 24, 48].map(index => {
      expect(point(index).distanceTo(origin)).toBeLessThan(0.00001);
      return point(index + 5).sub(origin);
    });
    expect(left!.cross(middle!) * right!.cross(middle!)).toBeLessThan(0);
    expect(middle!.length()).toBeGreaterThan(Math.max(left!.length(), right!.length()));
    visuals.render([], 545, 6, pose, 1, 'high', reduced);
    expect(mesh.visible).toBe(true);
    visuals.render([], 560, 6, pose, 1, 'high', reduced);
    expect(mesh.visible).toBe(false);
  });

  it('暫停保留影格，恢復時只補實際接觸，離場釋放幾何及材質', () => {
    const { visuals, mesh, pose, parent, buffer } = fixture();
    const geometry = vi.spyOn(mesh.geometry, 'dispose');
    const material = vi.spyOn(mesh.material, 'dispose');
    visuals.render([cast()], 0, 0, pose, 1, 'high', false);
    visuals.render([], 55, 0, pose, 1, 'high', false);
    const visible = buffer.array.slice();
    visuals.pause([hit]);
    expect(buffer.array).toEqual(visible);
    visuals.render([], 55, 0, pose, 1, 'high', false);
    expect(mesh.geometry.drawRange.count).toBe(168);
    visuals.render([], 60, 0, pose, 1, 'high', false);
    expect(mesh.geometry.drawRange.count).toBe(168);
    visuals.clear();
    expect(mesh.visible).toBe(false);
    visuals.dispose();
    expect(geometry).toHaveBeenCalledOnce();
    expect(material).toHaveBeenCalledOnce();
    expect(parent.children).toHaveLength(0);
  });
});
