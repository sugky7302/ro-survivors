import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { SpriteBillboard } from './sprite-billboard';
import { BattleSpriteBatches } from './battle-sprite-batches';

/** 建立確定面向 Z 軸的測試相機，讓深度排序可以直接比對。 */
function testCamera(): THREE.PerspectiveCamera {
  const camera = new THREE.PerspectiveCamera();
  camera.position.z = 10;
  camera.lookAt(0, 0, 0);
  return camera;
}

/** 建立與戰鬥相同的平面及圖集，以及其色調和閃白狀態。 */
function testMonster(z: number, image: HTMLCanvasElement, texture: THREE.Texture, color: number) {
  const billboard = new SpriteBillboard(image);
  billboard.setTexture(image, texture);
  billboard.setFrame({ x: 0, y: 0, w: 4, h: 4, originX: 2, originY: 2, mirrorX: true });
  const mesh = billboard.object3d as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  mesh.position.z = z;
  mesh.material.color.setHex(color);
  return { billboard, mesh };
}

/** 從場景讀取目前可見的實例批次。 */
function draws(scene: THREE.Scene) {
  return scene.children.filter((child) => child.visible && child.name.endsWith('-batch')) as
    THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>[];
}

describe('戰鬥透明精靈批次', () => {
  it('合併交錯圖集，保留遠到近、反向 UV、透明度與化光強度', () => {
    const scene = new THREE.Scene();
    const batch = new BattleSpriteBatches(scene);
    const image = document.createElement('canvas');
    image.width = image.height = 8;
    const t1 = new THREE.Texture(image);
    const t2 = new THREE.Texture(image);
    const near = testMonster(1, image, t1, 0xff0000);
    const far = testMonster(-1, image, t2, 0x0000ff);
    const mid = testMonster(0, image, t1, 0xff0000);
    far.mesh.material.opacity = 0.5;
    batch.addMonster(near.mesh, { value: 0 });
    batch.addMonster(far.mesh, { value: 1.1 });
    batch.addMonster(mid.mesh, { value: -1 });
    batch.prepare(testCamera());

    expect(draws(scene)).toHaveLength(1);
    const { geometry, material } = draws(scene)[0]!;
    expect(geometry.instanceCount).toBe(3);
    const origin = geometry.getAttribute('spriteOrigin');
    expect([origin.getZ(0), origin.getZ(1), origin.getZ(2)]).toEqual([-1, 0, 1]);
    expect(geometry.getAttribute('spriteUv').getX(0)).toBe(0.5);
    expect(geometry.getAttribute('spriteUv').getZ(0)).toBe(0);
    expect(geometry.getAttribute('spriteTint').getW(0)).toBe(0.5);
    expect(geometry.getAttribute('spriteEffect').getY(0)).toBeCloseTo(1.1);
    expect(geometry.getAttribute('spriteEffect').getY(1)).toBe(-1);
    expect(material.uniforms['atlases']?.value.slice(0, 2)).toEqual([t2, t1]);
    expect(material.depthTest).toBe(true);
    expect(material.depthWrite).toBe(false);

    batch.dispose();
    expect(scene.children).toEqual([]);
    for (const { billboard } of [near, mid, far]) billboard.dispose();
    t1.dispose();
    t2.dispose();
  });

  it('穩定的精靈不重送實例資料，變動只標記對應的區段', () => {
    const scene = new THREE.Scene();
    const batch = new BattleSpriteBatches(scene);
    const image = document.createElement('canvas');
    const texture = new THREE.Texture(image);
    const far = testMonster(-1, image, texture, 0xffffff);
    const near = testMonster(1, image, texture, 0xffffff);
    const flash = { value: 0 };
    near.mesh.position.x = 0.1;
    batch.addMonster(far.mesh, { value: 0 });
    batch.addMonster(near.mesh, flash);
    const camera = testCamera();
    batch.prepare(camera);
    const attribute = draws(scene)[0]!.geometry.getAttribute('spriteOrigin') as THREE.InterleavedBufferAttribute;
    const { data } = attribute;
    data.onUploadCallback();
    const version = data.version;
    batch.prepare(camera);
    expect(data.version).toBe(version);
    expect(data.updateRanges).toEqual([]);

    flash.value = 1.1;
    batch.prepare(camera);
    expect(data.version).toBe(version + 1);
    expect(data.updateRanges).toEqual([{ start: data.stride, count: data.stride }]);
    far.mesh.position.x = 0.3;
    batch.prepare(camera);
    expect(data.updateRanges).toEqual([
      { start: data.stride, count: data.stride }, { start: 0, count: data.stride },
    ]);
    expect(attribute.getX(0)).toBeCloseTo(0.3);

    data.onUploadCallback();
    camera.position.z = -10;
    camera.lookAt(0, 0, 0);
    batch.prepare(camera);
    expect([attribute.getZ(0), attribute.getZ(1)]).toEqual([1, -1]);
    expect(data.updateRanges).toEqual([{ start: 0, count: data.stride * 2 }]);
    batch.dispose();
    near.billboard.dispose();
    far.billboard.dispose();
    texture.dispose();
  });

  it('保留同層透明物件的分隔位置，並重用移除後的批次', () => {
    const scene = new THREE.Scene();
    const batch = new BattleSpriteBatches(scene);
    const image = document.createElement('canvas');
    const texture = new THREE.Texture(image);
    const near = testMonster(1, image, texture, 0xffffff);
    const far = testMonster(-1, image, texture, 0xffffff);
    const barrier = new THREE.Sprite(new THREE.SpriteMaterial());
    barrier.renderOrder = 2;
    scene.add(barrier);
    batch.addMonster(near.mesh, { value: 0 });
    batch.addMonster(far.mesh, { value: 0 });
    const camera = testCamera();
    batch.prepare(camera);
    const [before, after] = draws(scene);
    expect(before?.geometry.instanceCount).toBe(1);
    expect(after?.geometry.instanceCount).toBe(1);
    const z = new THREE.Vector4(0, 0, 0, 1).applyMatrix4(camera.matrixWorldInverse).applyMatrix4(camera.projectionMatrix).z;
    const barrierKey = { object: barrier, id: barrier.id, groupOrder: 0, renderOrder: 2, z };
    expect(batch.sortTransparent({ ...barrierKey, object: before! }, barrierKey)).toBeLessThan(0);
    expect(batch.sortTransparent({ ...barrierKey, object: after! }, barrierKey)).toBeGreaterThan(0);

    batch.remove(far.mesh);
    scene.remove(barrier);
    batch.prepare(camera);
    expect(draws(scene)).toEqual([before]);
    expect(after!.material.uniforms['atlases']!.value).toEqual([]);
    batch.dispose();
    near.billboard.dispose();
    far.billboard.dispose();
    texture.dispose();
    barrier.material.dispose();
  });

  it('一般浮字以無地形深度測試的單一相機圖層繪製', () => {
    const scene = new THREE.Scene();
    const batch = new BattleSpriteBatches(scene);
    const texture = new THREE.Texture();
    const first = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture }));
    const second = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, opacity: 0.25 }));
    first.renderOrder = second.renderOrder = 20;
    second.position.z = -2;
    second.scale.set(8, 4, 1);
    batch.addNumber(first);
    batch.addNumber(second);
    batch.prepare(testCamera());

    const [draw] = draws(scene);
    expect(draws(scene)).toHaveLength(1);
    expect(draw?.renderOrder).toBe(20);
    expect(draw?.geometry.instanceCount).toBe(2);
    expect(draw?.material.depthTest).toBe(false);
    expect(draw?.geometry.getAttribute('spriteBounds').getX(0)).toBe(-4);
    expect(draw?.geometry.getAttribute('spriteTint').getW(0)).toBe(0.25);
    batch.dispose();
    first.material.dispose();
    second.material.dispose();
    texture.dispose();
  });
});
