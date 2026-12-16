import { AdditiveBlending, Group, type CylinderGeometry, type Mesh, type ShaderMaterial } from 'three';
import { describe, expect, it, vi } from 'vitest';

import { BattlePickupBeam } from './battle-pickup-beam';

describe('地面掉落物的品質光柱', () => {
  it('以品質色繪製外柱、內柱與亮芯，完成後最高 480，並蓋在寶箱上方', () => {
    const scene = new Group();
    const beam = new BattlePickupBeam(scene, 0x1697ff, 10);
    const group = scene.children[0]!;
    const layers = group.children as Mesh<CylinderGeometry, ShaderMaterial>[];

    beam.render(20, 12, 30, 185, false);
    expect(group.scale.y).toBe(0.5);
    beam.render(22, 13, 31, 360, false);
    expect(group.position.toArray()).toEqual([22, 13, 31]);
    expect(group.scale.toArray()).toEqual([1, 1, 1]);
    expect(layers.map(({ geometry }) => geometry.parameters.height)).toEqual([320, 420, 480]);
    for (const layer of layers) {
      expect(layer.renderOrder).toBeGreaterThan(2);
      expect(layer.material).toMatchObject({ blending: AdditiveBlending, depthWrite: false, depthTest: true });
      expect(layer.material.uniforms['beamColor']!.value.getHex()).toBe(0x1697ff);
    }

    beam.render(22, 13, 31, 10, true);
    expect(group.scale.y).toBe(1);
    expect(layers[0]?.material.uniforms['beamTime']?.value).toBe(0);
    const released = layers.map(({ material }) => vi.spyOn(material, 'dispose'));
    beam.dispose();
    expect(scene.children).toHaveLength(0);
    for (const dispose of released) expect(dispose).toHaveBeenCalledOnce();
  });
});
