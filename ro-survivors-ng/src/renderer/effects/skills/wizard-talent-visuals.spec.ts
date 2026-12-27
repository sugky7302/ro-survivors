import { CanvasTexture, Group, InstancedMesh, Matrix4, Mesh, type MeshBasicMaterial, type ShaderMaterial } from 'three';
import { afterEach, expect, it, vi } from 'vitest';
import { iceRootSupport } from './ice-prison-visuals';
import { NeedleStrAtlas } from './thunder-needle-str';
import { WizardTalentVisuals } from './wizard-talent-visuals';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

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

it('雙頁書採用完整的地表高度，翻頁與火箭分開送出音效', () => {
  const layer = new Group();
  const visual = new WizardTalentVisuals(layer, () => 0);
  const ceiling = vi.fn((left: number, _top: number, right: number) => right > left ? 96 : 0);
  visual.preloadDoublePage(ceiling);
  visual.add({ fx: 'fx_trial_double_page_chant', x: 0, y: 0, points: [{ x: 130, y: 80 }, { x: 42, y: 110 }],
    radius: 25, durationMs: 730 });
  const book = layer.getObjectByName('wizard-double-page-book')!;
  expect(book.position.x).toBe(118);
  expect(book.position.y).toBeGreaterThan(96);
  expect(ceiling.mock.calls[0]![2] - ceiling.mock.calls[0]![0]).toBeGreaterThan(140);
  const arrow = layer.getObjectByName('wizard-page-arrow') as Mesh<never, MeshBasicMaterial>;
  visual.update(40, 1);
  expect(visual.drainCues()).toEqual(['battle/talent-page-flip.wav']);
  expect(arrow.visible).toBe(false);
  visual.update(110, 1);
  expect(visual.drainCues()).toEqual(['battle/talent-page-cast.wav']);
  expect(arrow.visible).toBe(true);
  const material = vi.spyOn(arrow.material, 'dispose');
  visual.update(530, 1);
  expect(book.scale.x).toBeLessThan(51);
  expect(book.children[0]!.rotation.z).toBeLessThan(-1);
  visual.update(180, 1);
  expect(layer.children).toHaveLength(0);
  expect(material).toHaveBeenCalledOnce();
  expect(visual.drainCues()).toHaveLength(0);
  visual.dispose();
});

it('原作電光與冰針同格亮起，沿線切換貼圖，兩個聲部只交付一次', () => {
  const motion = { matches: false };
  vi.stubGlobal('matchMedia', () => motion);
  const frames = Array.from({ length: 4 }, (_, i) => ({
    u: i / 4, v: 0, du: .25, dv: 1, width: 95, height: 256,
  }));
  const texture = new CanvasTexture(document.createElement('canvas'));
  vi.spyOn(NeedleStrAtlas.prototype, 'prepare').mockReturnValue({
    texture, trunk: frames, field: frames, links: frames, bursts: frames,
  });
  const layer = new Group();
  const visual = new WizardTalentVisuals(layer, () => 0);
  visual.add({ fx: 'fx_trial_thunder_ice_needle', x: 10, y: 20, radius: 56, durationMs: 710,
    points: [{ x: 10, y: 20 }, { x: 120, y: 70 }, { x: 180, y: 84 }] });
  const bolt = layer.getObjectByName('thunder-needle-trunk') as Mesh;
  const uv = bolt.geometry.getAttribute('uv');
  expect(layer.getObjectByName('thunder-bridge-needle')).toBeDefined();
  expect(bolt.visible).toBe(true);
  expect(uv.getX(0)).toBe(0);
  visual.update(17, 1);
  expect(visual.drainCues()).toEqual(['battle/talent-needle-ice.wav', 'battle/talent-needle-thunder.wav']);
  visual.update(105, 1);
  expect(uv.getX(0)).toBe(.5);
  motion.matches = true;
  visual.update(60, 1);
  expect(uv.getX(0)).toBe(.25);
  visual.update(100, 1);
  expect(uv.getX(0)).toBe(.25);
  visual.update(153, 1);
  expect(bolt.visible).toBe(false);
  expect(visual.drainCues()).toEqual([]);
  expect(visual.add({ fx: 'fx_coldbolt', x: 10, y: 20, radius: 40 })).toBe(false);
  visual.dispose();
  texture.dispose();
  expect(layer.children).toHaveLength(0);
});

it('雙頁法術彈在接觸當格抵達模擬最後解析的兩個落點', () => {
  const layer = new Group();
  const visual = new WizardTalentVisuals(layer, () => 0);
  visual.add({ fx: 'fx_trial_double_page_chant', x: 0, y: 0, radius: 60, durationMs: 730,
    points: [{ x: 100, y: 100 }, { x: 200, y: 100 }] });
  visual.update(16, 1);
  visual.update(280, 1);

  visual.add({ fx: 'fx_trial_page_contact', x: 130, y: 145, radius: 60, durationMs: 580,
    points: [{ x: 130, y: 145 }, { x: 170, y: 183 }] });
  visual.update(24, 1);
  const spells = layer.getObjectByName('wizard-page-magic') as InstancedMesh;
  const transform = new Matrix4();
  spells.getMatrixAt(5, transform);
  expect(transform.elements.slice(12, 15)).toEqual([130, 30, 145]);
  spells.getMatrixAt(6, transform);
  expect(transform.elements.slice(12, 15)).toEqual([170, 30, 183]);
  expect(layer.getObjectByName('wizard-page-contact')!.visible).toBe(true);
  visual.update(16, 1);
  expect(layer.getObjectByName('wizard-page-arrow')!.visible).toBe(false);
  visual.dispose();
});
