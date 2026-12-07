import * as THREE from 'three';
import { afterEach, expect, it, vi } from 'vitest';
import { TerrainRenderer } from './terrain';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('使用地面圖集畫牆，水面只覆蓋有效且低於水位的地格', async () => {
  const map = {
    width: 3, height: 1, zoom: 10, cells: 'cells.bin', heights: 'heights.bin',
    walls: 'walls.bin', atlas: 'atlas.png', shadow: 'shadow.png', light: 'light.png',
    minimap: 'minimap.png', models: 'models.json', texturedWalls: true, clipWaterToTerrain: true,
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
  class TestImage {
    readonly width = 1;
    readonly height = 1;
    decode(): Promise<void> { return Promise.resolve(); }
  }
  vi.stubGlobal('Image', TestImage);
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  const scene = new THREE.Scene();
  const terrain = new TerrainRenderer(scene, { mapRoot: 'map/', worldWidth: 192, worldHeight: 64 });
  try {
    await terrain.ready;
    const [floor, wall, water] = scene.children as THREE.Mesh[];
    expect(wall.material).toBe(floor.material);
    expect(Array.from(wall.geometry.getAttribute('uv').array)).toEqual(wallUvs);
    expect(water.geometry.getAttribute('position').count).toBe(4);
    water.geometry.computeBoundingBox();
    expect(water.geometry.boundingBox?.min.x).toBe(128);
    expect(water.geometry.boundingBox?.max.x).toBe(192);
    expect(water.position.y).toBe(-64);
  } finally {
    terrain.dispose();
  }
});
