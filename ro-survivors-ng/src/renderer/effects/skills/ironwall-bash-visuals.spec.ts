import { Group, InstancedMesh, Mesh, MeshBasicMaterial, PerspectiveCamera, ShaderMaterial, Texture } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { IronwallBashVisuals } from './ironwall-bash-visuals';

const hero = { x: 0, y: 0, facingX: 1, facingY: 0, moving: false, dead: false, ironwallShield: 50 };
const raise = { type: 'fx', fx: 'fx_ironwall_raise', x: 0, y: 0, targetX: 10, targetY: 0, radius: 32 } as const;

describe('鐵壁重槌呈現', () => {
  it('金邊十字盾在角色前方從地面升起，直到盾值消失才隱藏', () => {
    const group = new Group();
    const effect = new IronwallBashVisuals(group, () => 100);
    effect.add(raise);
    effect.update(hero, 250, 1, false);
    const wall = group.getObjectByName('ironwall-held')!;
    expect(wall.visible).toBe(true);
    expect(wall.position.x).toBeCloseTo(59);
    expect(wall.position.y).toBe(101);
    expect(wall.scale.y).toBeLessThan(0.2);
    effect.update(hero, 2000, 1, false);
    expect(wall.scale.y).toBe(1);
    expect(wall.children).toHaveLength(3);
    effect.update({ ...hero, ironwallShield: undefined }, 16, 1, false);
    expect(wall.visible).toBe(false);
    const plate = wall.children[0]!.children[0] as Mesh;
    const destroy = vi.spyOn(plate.geometry, 'dispose');
    effect.dispose();
    expect(destroy).toHaveBeenCalledOnce();
    expect(group.children).toHaveLength(0);
  });

  it('舊盾從上方砸下，接觸時才立起下一面盾', () => {
    const group = new Group();
    const effect = new IronwallBashVisuals(group, () => 0);
    effect.add(raise);
    effect.update(hero, 250, 1, false);
    const held = group.getObjectByName('ironwall-held')!;
    const thrown = group.getObjectByName('ironwall-hurled')!;
    effect.add({ ...raise, fx: 'fx_ironwall_throw', targetX: 160, durationMs: 120 });
    effect.update(hero, 60, 1, false);
    expect(held.visible).toBe(false);
    expect(thrown.visible).toBe(true);
    const height = thrown.position.y;
    expect(height).toBeGreaterThan(190);
    expect(group.getObjectByName('ironwall-swing')?.visible).toBe(true);
    expect(group.getObjectByName('ironwall-impact')).toBeUndefined();
    effect.update(hero, 60, 1, false);
    expect(thrown.position.x).toBeGreaterThan(59);
    expect(thrown.position.y).toBeGreaterThan(12);
    expect(thrown.position.y).toBeLessThan(height);
    effect.add({ ...raise, fx: 'fx_ironwall_land', x: 160 });
    effect.add(raise);
    effect.update(hero, 16, 1, false);
    expect(thrown.visible).toBe(false);
    expect(group.getObjectByName('ironwall-swing')?.visible).toBe(false);
    expect(group.getObjectByName('ironwall-impact')?.visible).toBe(true);
    expect(held.visible).toBe(true);
    effect.dispose();
  });

  it('碎片在指定的反打接觸時間到達真實受擊座標', () => {
    const group = new Group();
    const effect = new IronwallBashVisuals(group, (x, y) => x + y);
    effect.add(raise);
    effect.update(hero, 16, 1, false);
    effect.add({ ...raise, fx: 'fx_ironwall_break' });
    effect.add({ ...raise, fx: 'fx_ironwall_shard', targetX: 85, targetY: 26 });
    const noShield = { ...hero, ironwallShield: undefined };
    effect.update(noShield, 120, 1, false);
    effect.update(noShield, 16, 1, false);
    const shots = group.children.filter(piece => piece.name === 'ironwall-fragment' && piece.visible);
    expect(shots).toHaveLength(8);
    expect(shots.at(-1)?.position.toArray()).toEqual([85, 129, 26]);
    effect.dispose();
  });

  it('落槌沿坡面留下短暫地裂，低畫質限制碎石和塵土，減少動態時保留白閃和裂紋', () => {
    const group = new Group();
    const stone = new Texture();
    const releaseStone = vi.spyOn(stone, 'dispose');
    const effect = new IronwallBashVisuals(group, (x, y) => x / 2 + y, () => 'low', undefined, () => stone);
    effect.add({ ...raise, fx: 'fx_ironwall_land', x: 160, y: 36, radius: 55 });
    effect.update(hero, 120, 1, false);
    const mark = group.getObjectByName('ironwall-impact') as Mesh;
    const rocks = group.getObjectByName('ironwall-rocks') as InstancedMesh;
    const dust = group.getObjectByName('ironwall-dust') as InstancedMesh;
    const points = mark.geometry.getAttribute('position');
    for (let i = 0; i < points.count; i++) {
      expect(points.getY(i)).toBeCloseTo((160 + points.getX(i)) / 2 + 36 + points.getZ(i) + 4);
    }
    expect(rocks.count).toBe(5);
    expect(dust.count).toBe(3);
    expect(rocks.visible && dust.visible).toBe(true);
    effect.update(hero, 800, .7, true);
    expect(rocks.visible || dust.visible).toBe(false);
    expect((mark.material as ShaderMaterial).uniforms['time']!.value).toBe(350);
    const release = vi.spyOn(mark.geometry, 'dispose');
    effect.update(hero, 16, 1, false);
    expect(release).toHaveBeenCalledOnce();
    expect(group.getObjectByName('ironwall-impact')).toBeUndefined();
    effect.dispose();
    expect(releaseStone).not.toHaveBeenCalled();
    stone.dispose();
  });

  it('直向低畫質與減少動態在接觸首幀保留白閃，落地盾停留後獨立淡出', () => {
    const group = new Group();
    const camera = new PerspectiveCamera(30, 390 / 844, 1, 5000);
    camera.position.set(0, 1200, 1600);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();
    const effect = new IronwallBashVisuals(group, () => 0, () => 'low', camera);
    effect.add({ ...raise, fx: 'fx_ironwall_land', radius: 55 });
    effect.add(raise);
    effect.update(hero, 130, 1, true);
    const flash = group.getObjectByName('ironwall-flash') as Mesh;
    const landed = group.getObjectByName('ironwall-landed')!;
    const held = group.getObjectByName('ironwall-held')!;
    const mark = group.getObjectByName('ironwall-impact') as Mesh;
    expect(flash.visible && landed.visible && held.visible).toBe(true);
    expect((flash.material as ShaderMaterial).uniforms['alpha']!.value).toBe(1);
    expect(flash.quaternion.equals(camera.quaternion)).toBe(true);
    const pxPerUnit = 844 * camera.projectionMatrix.elements[5]! / (2 * camera.position.length());
    expect(flash.scale.x * pxPerUnit).toBeGreaterThan(245);
    expect(flash.scale.y * pxPerUnit).toBeGreaterThan(230);
    mark.geometry.computeBoundingBox();
    expect(mark.geometry.boundingBox!.max.x).toBeLessThanOrEqual(240);
    const landedFace = (landed.children[1] as Mesh).material as MeshBasicMaterial[];
    const heldFace = (held.children[1] as Mesh).material as MeshBasicMaterial[];
    effect.update(hero, 100, 1, true);
    expect(landedFace[0]!.opacity).toBe(1);
    effect.update(hero, 160, 1, true);
    expect((flash.material as ShaderMaterial).uniforms['alpha']!.value).toBeLessThan(.2);
    expect(landedFace[0]!.opacity).toBeGreaterThan(0);
    expect(landedFace[0]!.opacity).toBeLessThan(1);
    expect(heldFace[0]!.opacity).toBe(1);
    effect.update(hero, 16, 1, true);
    expect(landed.visible || flash.visible).toBe(false);
    expect(held.visible && mark.visible).toBe(true);
    effect.dispose();
    expect(group.children).toHaveLength(0);
  });
});
