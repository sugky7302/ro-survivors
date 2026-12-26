import { Group, PerspectiveCamera } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { IronwallBashVisuals } from './ironwall-bash-visuals';

describe('鐵壁重槌呈現', () => {
  it('盾面避開角色中心且不受地形裁切，逾時釋放全部網格', () => {
    const group = new Group();
    const camera = new PerspectiveCamera();
    const effect = new IronwallBashVisuals(group, () => 100, camera);
    effect.add({ type: 'fx', fx: 'fx_ironwall_raise', x: 0, y: 0, targetX: 10, targetY: 0, radius: 32 });
    expect(group.children).toHaveLength(3);
    expect(group.children.every(piece => piece.position.x > 35 && piece.position.y > 100)).toBe(true);
    const piece = group.children[0] as { material?: { depthTest: boolean; dispose(): void } };
    expect(piece.material?.depthTest).toBe(false);
    const dispose = vi.spyOn(piece.material!, 'dispose');
    effect.update(401, 1);
    expect(group.children).toHaveLength(0);
    expect(dispose).toHaveBeenCalledOnce();
    effect.dispose();
  });

  it('鐵片命中尖光取樣實際被打中的目標座標', () => {
    const group = new Group();
    const effect = new IronwallBashVisuals(group, (x, y) => x + y);
    expect(effect.add({ type: 'fx', fx: 'fx_ironwall_shard', x: 5, y: 3, targetX: 85, targetY: 26, radius: 10 })).toBe(true);
    expect(group.children.at(-1)?.position.toArray()).toEqual([85, 135, 26]);
    effect.dispose();
    expect(group.children).toHaveLength(0);
  });
});
