import { Group, Mesh } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { IronwallBashVisuals } from './ironwall-bash-visuals';

const hero = { x: 0, y: 0, facingX: 1, facingY: 0, moving: false, dead: false, ironwallShield: 50 };
const raise = { type: 'fx', fx: 'fx_ironwall_raise', x: 0, y: 0, targetX: 10, targetY: 0, radius: 32 } as const;

describe('鐵壁重槌呈現', () => {
  it('厚實鋼板在角色前方從地面升起，直到盾值消失才隱藏', () => {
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

  it('整面牆於接觸前砸出，接觸時才立起下一面牆', () => {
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
    effect.update(hero, 60, 1, false);
    expect(thrown.position.x).toBeGreaterThan(59);
    expect(thrown.position.y).toBeGreaterThan(12);
    effect.add({ ...raise, fx: 'fx_ironwall_land', x: 160 });
    effect.add(raise);
    effect.update(hero, 16, 1, false);
    expect(thrown.visible).toBe(false);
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
});
