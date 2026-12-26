import { Group, Mesh, PerspectiveCamera } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { AssassinTalentVisuals } from './assassin-talent-visuals';

describe('刺客接觸特效', () => {
  it('牙尖沿命中方向排開，逐枚使用地面高度。到期會移除並釋放資源', () => {
    const layer = new Group();
    const ground = (x: number) => x / 10;
    const view = new AssassinTalentVisuals(layer, ground, new PerspectiveCamera());
    expect(view.add({ type: 'fx', fx: 'fx_venom_fangs', x: 120, y: 16, angle: 0, radius: 140, durationMs: 520 })).toBe(true);
    expect(layer.children.map(root => root.position.toArray())).toEqual([
      [120, 14, 16], [155, 17.5, 16], [190, 21, 16], [225, 24.5, 16], [260, 28, 16],
    ]);
    const mesh = layer.children[0]!.children[0]! as Mesh;
    const dispose = vi.spyOn(mesh.geometry, 'dispose');
    view.update(330, 0.8);
    expect(layer.children).toHaveLength(5);
    view.update(191, 0.8);
    expect(layer.children).toHaveLength(0);
    expect(dispose).toHaveBeenCalledOnce();
  });

  it('八方音速的最後接觸交叉於同一落點，紅影出現在命中反方向', () => {
    const layer = new Group();
    const view = new AssassinTalentVisuals(layer, () => 0);
    view.add({ type: 'fx', fx: 'fx_cross_sonic', x: 10, y: 20, angle: 0, radius: 58, targetX: 10, targetY: 20 });
    expect(layer.children.map(root => root.position.toArray())).toEqual([[10, 10, 20], [10, 10, 20]]);
    view.add({ type: 'fx', fx: 'fx_red_shadow', x: 100, y: 20, angle: Math.PI, radius: 76 });
    expect(layer.children[2]?.position.x).toBeGreaterThan(100);
    expect(layer.children[3]?.position.x).toBe(100);
    expect(view.add({ type: 'fx', fx: 'fx_bash', x: 0, y: 0, radius: 50 })).toBe(false);
    view.dispose();
    expect(layer.children).toHaveLength(0);
  });
});
