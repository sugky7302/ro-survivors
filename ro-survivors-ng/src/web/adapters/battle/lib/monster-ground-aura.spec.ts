import { describe, expect, it } from 'vitest';
import { compositeMonsterTint, MonsterGroundAura } from './battle-visuals';
import * as THREE from '@renderer/testing';

describe('原作怪物著色', () => {
  it('RGB 依原作的兩次乘色，不改變白色', () => {
    expect(compositeMonsterTint(0xffe9a0)).toBe(0xffd564);
    expect(compositeMonsterTint(0xffffff)).toBe(0xffffff);
  });

  it('菁英腳下使用加色光暈，移除後不再顯示', () => {
    const scene = new THREE.Scene();
    const plane = new THREE.PlaneGeometry(2, 2);
    expect(MonsterGroundAura.attach(scene, plane, { defId: 'roda_frog', elite: false, radius: 16 })).toBeUndefined();
    const aura = MonsterGroundAura.attach(scene, plane, { defId: 'roda_frog', elite: true, radius: 21 })!;
    aura.update(10, 12, 0, 1, () => 5);
    const quad = scene.children[0] as THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
    expect(quad.visible).toBe(true);
    expect(quad.position.toArray()).toEqual([10, 6, 12]);
    expect(quad.material.blending).toBe(THREE.AdditiveBlending);
    expect(quad.material.uniforms['opacity'].value).toBeCloseTo(0.35);
    aura.hide();
    expect(quad.visible).toBe(false);
    aura.dispose();
    expect(scene.children).toHaveLength(0);
    plane.dispose();
  });
});
