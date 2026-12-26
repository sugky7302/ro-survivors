import { Group, Mesh, type MeshBasicMaterial } from 'three';
import { afterEach, expect, it, vi } from 'vitest';
import { WizardTalentVisuals } from './wizard-talent-visuals';

afterEach(() => vi.unstubAllGlobals());

it('四座柱子各自取樣坡面，接觸後保留完整輪廓與前景排序', () => {
  const scene = new Group();
  const visual = new WizardTalentVisuals(scene, (x, y) => x / 3 - y / 4);
  visual.add({ fx: 'fx_trial_ice_prison_close', x: 30, y: 30, radius: 90, durationMs: 140 });
  const closing = scene.children[0]!;
  const openingX = closing.children[0]!.position.x;
  visual.update(100, 0.8);
  expect(closing.children[0]!.position.x).toBeLessThan(openingX);
  visual.add({ fx: 'fx_trial_ice_prison', x: 34, y: 30, radius: 90 });
  expect(scene.children).toHaveLength(1);
  const impact = scene.children[0]!;
  const pillars = impact.children.filter(child => child.name === 'ice-prison-pillar');
  expect(pillars).toHaveLength(4);
  expect(new Set(pillars.map(pillar => pillar.position.y)).size).toBe(4);
  impact.traverse(object => {
    if (object instanceof Mesh) {
      expect(object.material).toMatchObject({ depthTest: false, depthWrite: false });
      expect(object.renderOrder).toBeLessThan(1);
    }
  });
});

it('減少動態保留書頁和火箭。過期與卸載釋放網格幾何與材質', () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  const layer = new Group();
  const visual = new WizardTalentVisuals(layer, () => 0);
  visual.add({ fx: 'fx_trial_double_page_chant', x: 0, y: 0, targetX: 130, targetY: 80,
    radius: 25, durationMs: 490 });
  const book = layer.getObjectByName('wizard-double-page-book')!;
  expect(book.position.toArray()).toEqual([56, 59, 0]);
  visual.add({ fx: 'fx_trial_page_contact', x: 130, y: 80, targetX: 0, targetY: 0, radius: 25, durationMs: 540 });
  const arrow = layer.getObjectByName('wizard-page-arrow') as Mesh<never, MeshBasicMaterial>;
  const start = arrow.position.clone();
  const material = vi.spyOn(arrow.material, 'dispose');
  const geometry = vi.spyOn(arrow.geometry, 'dispose');
  visual.update(100, 0.5);
  expect(arrow.position.toArray()).toEqual(start.toArray());
  expect(arrow.position.toArray()).toEqual([130, 34, 80]);
  expect(arrow.material.opacity).toBeCloseTo(0.48);
  visual.update(500, 1);
  expect(layer.children).toHaveLength(0);
  expect(material).toHaveBeenCalledOnce();
  expect(geometry).toHaveBeenCalledOnce();

  visual.add({ fx: 'fx_trial_thunder_ice_needle', x: 10, y: 20, radius: 36, targetX: 120, targetY: 70 });
  expect(layer.children[0]!.children.filter(child => child.name === 'thunder-needle-trunk')).toHaveLength(5);
  expect(visual.add({ fx: 'fx_coldbolt', x: 10, y: 20, radius: 40 })).toBe(false);
  visual.dispose();
  expect(layer.children).toHaveLength(0);
});
