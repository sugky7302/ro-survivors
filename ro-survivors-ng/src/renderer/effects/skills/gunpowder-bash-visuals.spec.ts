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
  expect(mesh.position.toArray()).toEqual([20, 17, 50]);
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

it('回收過期火圈，並在卸載時釋放使用中與閒置的材質及共用幾何', () => {
  const layer = new Group();
  const visual = new GunpowderBashVisuals(layer, () => 0, () => 'mid');
  visual.add(0, 0, 100);
  visual.update(300, 1);
  visual.add(25, 50, 100);
  const [first, second] = layer.children as Mesh[];
  visual.update(250, 1);
  visual.update(0, 1);
  expect(first?.visible).toBe(false);
  expect(second?.visible).toBe(true);
  visual.add(50, 75, 100);
  expect(layer.children).toEqual([first, second]);
  expect(first?.position.toArray()).toEqual([50, 4, 75]);
  expect(first?.geometry).toBe(second?.geometry);
  const releaseGeometry = vi.spyOn(first!.geometry, 'dispose');
  const releaseFirst = vi.spyOn(first!.material as ShaderMaterial, 'dispose');
  const releaseSecond = vi.spyOn(second!.material as ShaderMaterial, 'dispose');
  visual.dispose();
  expect(layer.children).toHaveLength(0);
  expect(releaseGeometry).toHaveBeenCalledOnce();
  expect(releaseFirst).toHaveBeenCalledOnce();
  expect(releaseSecond).toHaveBeenCalledOnce();
});
