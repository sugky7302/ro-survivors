import * as THREE from 'three';
import { afterEach, expect, it, vi } from 'vitest';

import type { AssetManifest } from '@shared/lib/assets';
import { createRuntimeSkillSlot, toPublicSkillSlot } from '../../model/skills/skill-executor';
import { BattleCastVisuals } from './battle-cast-visuals';

const manifest = {
  fxTextures: { tex_magic_target: 'fxtex/tex_magic_target.png', tex_magic_red: 'fxtex/tex_magic_red.png' },
  maps: {}, sprites: {}, icons: {}, items: {},
} as unknown as AssetManifest;

afterEach(() => vi.restoreAllMocks());

it('魔法陣在二百毫秒內長到判定直徑，詠唱結束後淡出', () => {
  vi.spyOn(THREE.TextureLoader.prototype, 'load').mockImplementation(() => new THREE.Texture());
  const scene = new THREE.Group();
  const visual = new BattleCastVisuals(scene, manifest, (x) => x * 0.2);
  const slot = createRuntimeSkillSlot('fire_wall', false);
  slot.castingTotalMs = 1000;
  slot.castingMs = 900;
  slot.groundCast = { origin: { x: 10, y: 20 }, area: { x: 120, y: 80, radius: 100 } };
  try {
    visual.render([toPublicSkillSlot(slot)], 10, 20, 0, 1);
    const circle = scene.getObjectByName('cast-ground-circle') as THREE.Mesh;
    const pillar = scene.getObjectByName('cast-element-pillar') as THREE.Mesh;
    const material = circle.material as THREE.MeshBasicMaterial;
    expect(circle.position.toArray()).toEqual([120, 41.5, 80]);
    expect(circle.scale.x).toBeCloseTo(160);
    expect(circle.rotation.y).toBeCloseTo(-0.12);
    expect(material.opacity).toBeCloseTo(0.3875);
    expect(material.depthTest).toBe(false);
    expect(pillar.position.toArray()).toEqual([10, 2, 20]);
    expect((pillar.material as THREE.MeshBasicMaterial).map).toMatchObject({
      colorSpace: THREE.NoColorSpace, flipY: false, generateMipmaps: false,
      minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
    });
    slot.castingMs = 800;
    visual.render([toPublicSkillSlot(slot)], 13, 25, 0, 1);
    expect(circle.scale.x).toBe(200);
    expect(circle.position).toMatchObject({ x: 120, z: 80 });
    expect(pillar.position.toArray()).toEqual([13, 2.6, 25]);
    visual.render([], 13, 25, 30, 1);
    const fading = material.opacity;
    expect(pillar.parent).toBeNull();
    visual.render([], 13, 25, 0, 1);
    expect(material.opacity).toBe(fading);
    visual.render([], 13, 25, 150, 1);
    expect(circle.parent).toBeNull();
  } finally {
    visual.dispose();
  }
});

it('箭雨的持續魔法陣在最後二百五十毫秒淡出', () => {
  vi.spyOn(THREE.TextureLoader.prototype, 'load').mockImplementation(() => new THREE.Texture());
  const scene = new THREE.Group();
  const visual = new BattleCastVisuals(scene, manifest, () => 0);
  try {
    visual.addPersistent(100, 100, 100, 1950);
    const mesh = scene.children[0] as THREE.Mesh;
    visual.render([], 0, 0, 1825, 1);
    expect(mesh.scale.x).toBe(200);
    expect((mesh.material as THREE.MeshBasicMaterial).opacity).toBeCloseTo(0.45);
    visual.render([], 0, 0, 125, 1);
    expect(mesh.parent).toBeNull();
  } finally {
    visual.dispose();
  }
});
