import { Group, InstancedMesh, Matrix4, Mesh, type MeshBasicMaterial, type ShaderMaterial } from 'three';
import { afterEach, expect, it, vi } from 'vitest';
import { iceRootSupport } from './ice-prison-visuals';
import { WizardTalentVisuals } from './wizard-talent-visuals';

afterEach(() => vi.unstubAllGlobals());

it('六根冰柱各自取樣坡面，合攏後停頓，再由碎冰接續', () => {
  const scene = new Group();
  const visual = new WizardTalentVisuals(scene, (x, y) => x / 3 - y / 4);
  visual.add({ fx: 'fx_trial_ice_prison_close', x: 30, y: 30, radius: 90, durationMs: 140 });
  const closing = scene.children[0]!;
  const spire = closing.getObjectByName('ice-prison-pillar') as InstancedMesh;
  const matrix = new Matrix4();
  spire.getMatrixAt(0, matrix);
  const openingX = matrix.elements[12]!;
  visual.update(150, 0.8);
  spire.getMatrixAt(0, matrix);
  expect(matrix.elements[12]).toBeLessThan(openingX);
  visual.add({ fx: 'fx_trial_ice_prison', x: 34, y: 30, radius: 148, durationMs: 770 });
  expect(scene.children).toHaveLength(1);
  const impact = scene.children[0]!;
  const pillars = impact.getObjectByName('ice-prison-pillar') as InstancedMesh<never, ShaderMaterial>;
  expect(pillars.count).toBe(6);
  const roots = Array.from({ length: pillars.count }, (_, index) => {
    pillars.getMatrixAt(index, matrix);
    return matrix.elements[13];
  });
  expect(new Set(roots).size).toBe(6);
  const shards = impact.getObjectByName('ice-prison-chip') as InstancedMesh;
  visual.update(140, 1);
  expect(pillars.material.uniforms['flash']!.value).toBeCloseTo(.68);
  expect(shards.visible).toBe(false);
  visual.update(290, 1);
  expect(shards.visible).toBe(false);
  visual.update(32, 1);
  expect(shards.visible).toBe(true);
  expect(pillars.material.uniforms['crack']!.value).toBeGreaterThan(0.7);
  expect(pillars.material.uniforms['flash']!.value).toBeGreaterThan(0.7);
  expect(shards.count).toBe(32);
  expect(shards.geometry.getAttribute('normal').count).toBe(24);
  shards.getMatrixAt(0, matrix);
  const firstWidth = Math.hypot(...matrix.elements.slice(0, 3));
  shards.getMatrixAt(23, matrix);
  expect(Math.hypot(...matrix.elements.slice(0, 3))).toBeLessThan(firstWidth / 3);
  visual.update(242, 1);
  expect(pillars.visible).toBe(false);
  expect(shards.visible).toBe(true);
  shards.getMatrixAt(23, matrix);
  expect(matrix.elements[7]).toBe(0);
  expect(pillars.material).toMatchObject({ depthTest: true, depthWrite: false });
  expect(pillars.renderOrder).toBeLessThan(1);
  const disposeGeometry = vi.spyOn(pillars.geometry, 'dispose');
  visual.update(750, 1);
  expect(scene.children).toHaveLength(0);
  expect(disposeGeometry).toHaveBeenCalledOnce();
});

it('冰柱根部順著坡面，遇到階差時冰腳延伸至低側', () => {
  expect(iceRootSupport((x, y) => x / 2 - y / 4, 10, 4, 20))
    .toEqual({ y: 6, slopeX: .5, slopeY: -.25, skirt: 9 });
  const ledge = iceRootSupport(x => x < 0 ? -28 : 0, 0, 0, 20);
  expect(ledge.y).toBe(2);
  expect(ledge.skirt).toBe(23);
});

it('減少動態保留書頁和火箭。過期與卸載釋放網格幾何與材質', () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  const layer = new Group();
  const visual = new WizardTalentVisuals(layer, () => 0);
  visual.add({ fx: 'fx_trial_double_page_chant', x: 0, y: 0, points: [{ x: 130, y: 80 }, { x: 42, y: 110 }],
    radius: 25, durationMs: 730 });
  const books: Group[] = [];
  layer.traverse(object => {
    if (object instanceof Group && object.name === 'wizard-double-page-book') books.push(object);
  });
  expect(books.map(book => book.position.x)).toEqual([-101, 101]);
  visual.add({ fx: 'fx_trial_page_contact', x: 130, y: 80, points: [{ x: 130, y: 80 }, { x: 42, y: 110 }],
    radius: 25, durationMs: 540 });
  const arrow = layer.getObjectByName('wizard-page-arrow') as Mesh<never, MeshBasicMaterial>;
  const start = arrow.position.clone();
  const material = vi.spyOn(arrow.material, 'dispose');
  const geometry = vi.spyOn(arrow.geometry, 'dispose');
  visual.update(100, 0.5);
  expect(arrow.position.toArray()).toEqual(start.toArray());
  expect(arrow.material.opacity).toBeCloseTo(0.5);
  visual.update(700, 1);
  expect(layer.children).toHaveLength(0);
  expect(material).toHaveBeenCalledOnce();
  expect(geometry).toHaveBeenCalledOnce();

  visual.add({ fx: 'fx_trial_thunder_ice_needle', x: 10, y: 20, radius: 56,
    points: [{ x: 10, y: 20 }, { x: 120, y: 70 }, { x: 180, y: 84 }] });
  expect(layer.children[0]!.children.filter(child => child.name === 'thunder-needle-hit')).toHaveLength(3);
  expect(layer.getObjectByName('thunder-bridge-needle')).toBeDefined();
  expect(visual.add({ fx: 'fx_coldbolt', x: 10, y: 20, radius: 40 })).toBe(false);
  visual.dispose();
  expect(layer.children).toHaveLength(0);
});
