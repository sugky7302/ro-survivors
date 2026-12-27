import { Group, type Mesh, type ShaderMaterial } from 'three';
import { afterEach, expect, it, vi } from 'vitest';
import { GunpowderBashVisuals } from './gunpowder-bash-visuals';

afterEach(() => vi.unstubAllGlobals());

it('減少動態保留貼地範圍，透明度與品質即時套用', () => {
  const motion = { matches: true };
  vi.stubGlobal('matchMedia', () => motion);
  let quality: 'low' | 'high' = 'low';
  const layer = new Group();
  const visual = new GunpowderBashVisuals(layer, () => 13, () => quality);
  visual.add(20, 50, 100);
  visual.update(100, 0.25);
  const mesh = layer.children[0] as Mesh<never, ShaderMaterial>;
  expect(mesh.position.toArray()).toEqual([20, 19, 50]);
  expect(mesh.material.uniforms).toMatchObject({
    reduced: { value: true }, detail: { value: 0 }, strength: { value: 0.25 },
  });
  motion.matches = false;
  quality = 'high';
  visual.update(0, 0.8);
  expect(mesh.material.uniforms).toMatchObject({
    ageMs: { value: 100 }, reduced: { value: false }, detail: { value: 1 }, strength: { value: 0.8 },
  });
  visual.dispose();
});

it('火圈和火牆依坡面取樣，透明排序低於頭目預警', () => {
  const layer = new Group();
  const visual = new GunpowderBashVisuals(layer, (x, y) => x / 2 - y / 4, () => 'high');
  visual.add(0, 0, 100);
  visual.update(100, 1);
  visual.update(0, 1);
  const [plane, wall] = layer.children as Mesh[];
  expect(plane!.geometry.attributes['position']!.getY(0)).toBeLessThan(-20);
  expect(plane!.geometry.attributes['position']!.getY(288)).toBeGreaterThan(20);
  for (const mesh of [plane!, wall!]) {
    expect(mesh.material).toMatchObject({ depthTest: false, depthWrite: false });
    expect(mesh.renderOrder).toBeLessThan(1);
  }
  expect(wall?.visible).toBe(true);
  visual.dispose();
});

it('回收過期火圈及受擊火舌，卸載時釋放使用中與閒置資源', () => {
  const layer = new Group();
  const visual = new GunpowderBashVisuals(layer, () => 0, () => 'mid');
  visual.add(0, 0, 100);
  visual.update(600, 1);
  visual.add(25, 50, 100);
  const [first, wall, second] = layer.children as Mesh[];
  visual.update(300, 1);
  visual.update(0, 1);
  expect(first?.visible).toBe(false);
  expect(second?.visible).toBe(true);
  visual.add(50, 75, 100);
  expect(layer.children).toHaveLength(4);
  expect(first?.position.toArray()).toEqual([50, 6, 75]);
  visual.ignite(15, 18, 20);
  const ignition = layer.children.at(-1) as Mesh;
  visual.update(350, 1);
  visual.update(0, 1);
  visual.ignite(30, 40, 15);
  expect(layer.children.at(-1)).toBe(ignition);
  const releaseGeometry = vi.spyOn(first!.geometry, 'dispose');
  const releaseWall = vi.spyOn(wall!.geometry, 'dispose');
  const releaseIgnition = vi.spyOn(ignition.geometry, 'dispose');
  const releaseFirst = vi.spyOn(first!.material as ShaderMaterial, 'dispose');
  const releaseSecond = vi.spyOn(second!.material as ShaderMaterial, 'dispose');
  visual.dispose();
  expect(layer.children).toHaveLength(0);
  expect(releaseGeometry).toHaveBeenCalledOnce();
  expect(releaseWall).toHaveBeenCalledOnce();
  expect(releaseIgnition).toHaveBeenCalledOnce();
  expect(releaseFirst).toHaveBeenCalledOnce();
  expect(releaseSecond).toHaveBeenCalledOnce();
});
