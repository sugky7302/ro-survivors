import { Group, type Mesh, type ShaderMaterial } from 'three';
import { afterEach, expect, it, vi } from 'vitest';
import { GunpowderBashVisuals } from './gunpowder-bash-visuals';

afterEach(() => vi.unstubAllGlobals());

it('預兆於接觸換成完整效果，減少動態時保留低位火光和焦痕', () => {
  const motion = { matches: true };
  vi.stubGlobal('matchMedia', () => motion);
  const layer = new Group();
  const visual = new GunpowderBashVisuals(layer, () => 13, () => 'low');
  visual.ready(17, 42, 21, 54, 140);
  const cue = layer.children[0]!;
  visual.update(20, 0.55);
  expect(cue.visible).toBe(false);
  visual.add(21, 54, 80, 17, 42);
  expect(cue.parent).toBeNull();
  visual.update(30, 0.55);
  const trace = layer.getObjectByName('gunpowder-bash') as Mesh<never, ShaderMaterial>;
  expect(trace.material.uniforms['alpha']!.value).toBe(0.55);
  expect(trace.material.depthWrite).toBe(false);
  expect(trace.renderOrder).toBeLessThan(1);
  visual.dispose();
});

it('裂地貼合坡面，反覆施放不保留過期網格及批次', () => {
  const layer = new Group();
  const visual = new GunpowderBashVisuals(layer, (x, y) => x / 2 - y / 4, () => 'high');
  for (let cast = 0; cast < 8; cast++) {
    visual.add(0, 0, 100);
    visual.ignite(15, 18, 20);
    visual.update(140, 1);
    const trace = layer.getObjectByName('gunpowder-bash') as Mesh;
    const geometry = trace.geometry;
    expect(geometry.attributes['position']!.getY(0)).not.toBe(geometry.attributes['position']!.getY(168));
    const release = vi.spyOn(geometry, 'dispose');
    visual.update(1000, 1);
    visual.update(0, 1);
    expect(release).toHaveBeenCalledOnce();
    expect(layer.children).toHaveLength(0);
  }
  visual.dispose();
});

it('取消預兆並釋放尚未結束的實例緩衝', () => {
  const layer = new Group();
  const visual = new GunpowderBashVisuals(layer, () => 0, () => 'mid');
  visual.add(25, 50, 100);
  const batch = layer.children[0]!.children.find(object => 'instanceMatrix' in object)! as unknown as { dispose(): void };
  const releaseBatch = vi.spyOn(batch, 'dispose');
  visual.ready(20, 43, 21, 50, 120);
  visual.dispose();
  expect(layer.children).toHaveLength(0);
  expect(releaseBatch).toHaveBeenCalledOnce();
});
