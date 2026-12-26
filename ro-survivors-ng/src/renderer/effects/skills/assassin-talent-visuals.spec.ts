import { Group, Mesh, type MeshBasicMaterial, PerspectiveCamera } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { AssassinTalentVisuals } from './assassin-talent-visuals';

describe('刺客接觸特效', () => {
  it('牙尖沿命中方向排開，逐枚使用地面高度。到期會移除並釋放資源', () => {
    const layer = new Group();
    const ground = (x: number) => x / 10;
    const view = new AssassinTalentVisuals(layer, ground, new PerspectiveCamera());
    expect(view.add({ type: 'fx', fx: 'fx_venom_fangs', x: 120, y: 16, angle: 0, radius: 140, durationMs: 520 })).toBe(true);
    expect(layer.children.slice(0, 5).map(root => root.position.toArray())).toEqual([
      [120, 14, 16], [155, 17.5, 16], [190, 21, 16], [225, 24.5, 16], [260, 28, 16],
    ]);
    const mesh = layer.children[0]!.children[0]! as Mesh;
    const dispose = vi.spyOn(mesh.geometry, 'dispose');
    view.update(60, 0.8);
    expect(layer.children.slice(0, 5).map(root => root.visible)).toEqual([true, true, true, false, false]);
    view.update(270, 0.8);
    expect(layer.children.slice(0, 5).every(root => root.visible)).toBe(true);
    view.update(191, 0.8);
    expect(layer.children.some(root => root.name === 'venom-trail')).toBe(true);
    view.update(540, 0.8);
    expect(layer.children.some(root => root.name === 'venom-trail')).toBe(true);
    view.update(45, 0.8);
    expect(layer.children).toHaveLength(0);
    expect(dispose).toHaveBeenCalledOnce();
  });

  it('八方音速末刀交叉於同一落點。紅影沿本體至背側產生軌跡', () => {
    const layer = new Group();
    const view = new AssassinTalentVisuals(layer, () => 0);
    view.add({ type: 'fx', fx: 'fx_cross_sonic', x: 10, y: 20, angle: 0, radius: 96,
      assassinEcho: { lane: 'right', x: 10, y: 92, fromX: 0, fromY: 0, finale: true } });
    expect(layer.children.slice(0, 5).map(root => root.position.toArray())).toEqual([
      [10, 22, 20], [10, 22, 20], [10, 25, 20], [10, 22, 20], [10, 22, 20],
    ]);
    const start = layer.children.length;
    expect(view.add({ type: 'fx', fx: 'fx_red_shadow_dash', x: 100, y: 20, angle: Math.PI, radius: 108,
      assassinEcho: { lane: 'red', x: 190, y: 20, fromX: 10, fromY: 20, windingMs: 185 } })).toBe(true);
    expect(layer.children.slice(start).map(root => Math.round(root.position.x))).toEqual([10, 50, 96, 149]);
    expect(view.add({ type: 'fx', fx: 'fx_bash', x: 0, y: 0, radius: 50 })).toBe(false);
    view.dispose();
    expect(layer.children).toHaveLength(0);
  });

  it('八方音速保留已命中的刀光，末刀收勢後才顯示交叉刃和衝擊環', () => {
    const layer = new Group();
    const view = new AssassinTalentVisuals(layer, () => 0);
    const event = { type: 'fx', fx: 'fx_cross_sonic', x: 10, y: 20, radius: 96 } as const;
    view.add(event);
    const first = layer.children[0]!;
    const blade = first.children[0]! as Mesh;
    blade.geometry.computeBoundingBox();
    expect(blade.geometry.boundingBox!.max.x).toBeGreaterThan(150);
    view.update(270, 1);
    expect((blade.material as MeshBasicMaterial).opacity).toBeCloseTo(0.94);
    view.update(304, 1);
    expect(first.parent).toBe(layer);
    view.add({ ...event, assassinEcho: {
      lane: 'right', strikeIndex: 7, x: 10, y: 92, fromX: 0, fromY: 0, finale: true,
    } });
    const [a, b, ring] = layer.children.slice(-3);
    view.update(20, 1);
    expect([a!.visible, b!.visible, ring!.visible]).toEqual([false, false, false]);
    view.update(100, 1);
    expect([a!.visible, b!.visible, ring!.visible]).toEqual([true, true, false]);
    view.update(20, 1);
    expect(ring!.visible).toBe(true);
    view.update(330, 1);
    expect(a!.parent).toBe(layer);
    view.update(350, 1);
    expect(layer.children).toHaveLength(0);
  });

  it('減少動態時，第一幀顯示整排毒牙且不拔起', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    try {
      const layer = new Group();
      const view = new AssassinTalentVisuals(layer, () => 0);
      view.add({ type: 'fx', fx: 'fx_venom_fangs', x: 0, y: 0, angle: 0, radius: 205 });
      view.update(10, 1);
      expect(layer.children.slice(0, 5).every(root => root.visible && root.position.y === 2)).toBe(true);
      view.update(600, 1);
      expect(layer.children.some(root => root.name === 'venom-trail')).toBe(true);
      view.update(500, 1);
      expect(layer.children).toHaveLength(0);
      view.dispose();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
