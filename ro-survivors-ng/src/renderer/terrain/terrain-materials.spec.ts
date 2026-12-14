import * as THREE from 'three';
import { afterEach, expect, it, vi } from 'vitest';
import { TerrainRenderer } from './terrain';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it.each([
  ['sunken', undefined, true, false],
  ['sunken', undefined, true, true],
  ['pyramid', undefined, true],
  ['prt_sewer', undefined, false],
  ['prt_throne', undefined, false],
  ['custom', true, true],
] as const)('%s 的牆面與水面保留深度測試，水面不遮擋角色', async (name, texturedWalls, usesAtlas, clipped = true) => {
  const map = {
    name, width: 3, height: 1, zoom: 10, cells: 'cells.bin', heights: 'heights.bin',
    walls: 'walls.bin', atlas: 'atlas.png', shadow: 'shadow.png', light: 'light.png',
    minimap: 'minimap.png', models: 'models.json', texturedWalls, clipWaterToTerrain: clipped,
  };
  const uv = [0, 0, 1, 0, 0, 1, 1, 1];
  const wallUvs = [0, 0.5, 1, 0.5, 0, 1, 1, 1];
  const assets = new Map<string, string | ArrayBuffer>([
    ['map.json', JSON.stringify(map)],
    ['cells.bin', new Float32Array([...uv, NaN, ...uv.slice(1), ...uv]).buffer],
    ['heights.bin', new Float32Array([0, 0, 0, 0, 12, 12, 12, 12, 12, 12, 12, 12]).buffer],
    ['walls.bin', new Float32Array([2, 0, 0, 2, 1, 0, 2, 0, 12, 2, 1, 12, ...wallUvs]).buffer],
    ['models.json', JSON.stringify({
      textures: [], models: [], instances: [], water: { level: 10, waveHeight: 0.1, frames: 1 },
    })],
    ['models.bin', new ArrayBuffer(0)],
  ]);
  vi.stubGlobal('fetch', async (url: string) => new Response(assets.get(url.split('/').at(-1)!), {
    status: assets.has(url.split('/').at(-1)!) ? 200 : 404,
  }));
  /** 提供固定大小的地圖影像，避免依賴瀏覽器解碼。 */
  class TestImage {
    readonly width = 1;
    readonly height = 1;
    /** 模擬影像已可供地形取樣。 */
    decode(): Promise<void> { return Promise.resolve(); }
  }
  vi.stubGlobal('Image', TestImage);
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  const scene = new THREE.Scene();
  const terrain = new TerrainRenderer(scene, { mapRoot: 'map/', worldWidth: 192, worldHeight: 64 });
  try {
    await terrain.ready;
    const [floor, wall, water] = scene.children as THREE.Mesh[];
    if (usesAtlas) {
      expect(wall.material).toBe(floor.material);
      expect(Array.from(wall.geometry.getAttribute('uv').array)).toEqual(wallUvs);
    } else {
      expect(wall.material).toBeInstanceOf(THREE.MeshLambertMaterial);
      expect(wall.geometry.getAttribute('uv')).toBeUndefined();
    }
    expect(water.material).toMatchObject({ transparent: true, depthTest: true, depthWrite: false });
    expect(water.geometry.getAttribute('position').count).toBe(4);
    water.geometry.computeBoundingBox();
    expect(water.geometry.boundingBox?.min.x).toBe(clipped ? 128 : -96);
    expect(water.geometry.boundingBox?.max.x).toBe(clipped ? 192 : 96);
    expect(water.position.y).toBe(-64);
  } finally {
    terrain.dispose();
  }
});

it.each([true, false])('依地圖原點取半格海拔，缺少海拔檔時使用舊地形高度 (%s)', async (hasAltitude) => {
  const map = {
    width: 1, height: 1, zoom: 64, cells: 'cells.bin', heights: 'heights.bin',
    walls: 'walls.bin', atlas: 'atlas.png', shadow: 'shadow.png', light: 'light.png',
    minimap: 'minimap.png', altitude: { file: 'altitude.bin', w: 2, h: 2 },
  };
  const assets = new Map<string, string | ArrayBuffer>([
    ['map.json', JSON.stringify(map)],
    ['cells.bin', new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]).buffer],
    ['heights.bin', new Float32Array([2, 2, 2, 2]).buffer],
    ['walls.bin', new ArrayBuffer(0)],
  ]);
  if (hasAltitude) {
    assets.set('altitude.bin', new Float32Array([0, 0, 0, 0, 4, 8, 12, 16, 0, 0, 0, 0, 0, 0, 0, 0]).buffer);
  }
  vi.stubGlobal('fetch', async (url: string) => {
    const key = url.split('/').at(-1)!;
    return new Response(assets.get(key), { status: assets.has(key) ? 200 : 404 });
  });
  /** 提供固定大小的地圖影像，避免依賴瀏覽器解碼。 */
  class TestImage {
    readonly width = 1;
    readonly height = 1;
    /** 模擬影像已可供地形取樣。 */
    decode(): Promise<void> { return Promise.resolve(); }
  }
  vi.stubGlobal('Image', TestImage);
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  const terrain = new TerrainRenderer(new THREE.Scene(), { mapRoot: 'map/', worldWidth: 128, worldHeight: 128 });
  try {
    await terrain.ready;
    expect(terrain.heightAt(80, 48)).toBeCloseTo(hasAltitude ? -10 : -2);
  } finally {
    terrain.dispose();
  }
});
