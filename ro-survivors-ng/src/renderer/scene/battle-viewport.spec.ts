import * as THREE from 'three';
import { afterEach, expect, it, vi } from 'vitest';

import { BattleViewport, type ViewportFrame } from './battle-viewport';
import { PlazaViewport } from './plaza/plaza-viewport';
import { createPlazaCamera } from '../camera/plaza-camera';
import type { SpriteAsset } from '../resources/sprite.types';
import { SpriteBillboard } from '../sprites/sprite-billboard';

const frame: ViewportFrame = {
  scene: {
    player: { x: 16, y: 32, dead: false }, monsters: [],
    wave: { elapsedMs: 32 }, combo: { count: 0, tier: 0 },
  },
  events: [], alpha: 0.5, renderDeltaMs: 16, timestamp: 100,
  visualTimeMs: 100, visualDeltaMs: 16, reducedMotion: false, hidden: false,
};

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** 建立單格地圖。兩個模型共用一張貼圖，兩格水面動畫可換成另一主題。 */
function fixture() {
  const instance = { m: 0, pos: [0, 0, 0], rot: [0, 0, 0], scale: [1, 1, 1] };
  const assets = new Map<string, string | ArrayBuffer | Promise<Response>>([
    ['map.json', JSON.stringify({
      width: 1, height: 1, zoom: 64, cells: 'cells.bin', heights: 'heights.bin', walls: 'walls.bin',
      atlas: 'atlas.png', shadow: 'shadow.png', light: 'light.png', minimap: 'minimap.png',
      collision: { file: 'walk.bin', w: 1, h: 1 }, models: 'models.json',
      themes: [{ id: 'a', cells: 'cells.bin' }, { id: 'b', cells: 'b.bin' }],
    })],
    ['cells.bin', new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]).buffer],
    ['b.bin', new Float32Array(8).buffer],
    ['heights.bin', new Float32Array(4).buffer],
    ['walls.bin', new ArrayBuffer(0)],
    ['walk.bin', new Uint8Array([1]).buffer],
    ['models.json', JSON.stringify({
      textures: ['model.png'], models: [{ meshes: [{ tex: 0, offset: 0, count: 3 }] }],
      instances: [instance, instance], water: { level: 10, frames: 2 },
    })],
    ['models.bin', new Float32Array(15).buffer],
  ]);
  const request = vi.fn(async (path: string) => {
    const data = assets.get(path.slice(4));
    if (data === undefined) throw new Error(path);
    return data instanceof Promise ? data : new Response(data);
  });
  vi.stubGlobal('fetch', request);
  /** 模擬已解碼的圖集，讓測試使用實際的 Three.js 材質。 */
  class TestImage {
    readonly width = 1;
    readonly height = 1;
    /** 允許呼叫端等待貼圖可用。 */
    decode(): Promise<void> { return Promise.resolve(); }
  }
  vi.stubGlobal('Image', TestImage);
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  const canvas = document.createElement('canvas');
  /** 沿用畫布並為每次掛載建立可觀察的繪圖後端。 */
  function mount() {
    const backend = {
      setPixelRatio: vi.fn(), setClearColor: vi.fn(), setSize: vi.fn(),
      render: vi.fn(), dispose: vi.fn(), forceContextLoss: vi.fn(),
    };
    const viewport = new BattleViewport(canvas, { mapRoot: 'map/', worldWidth: 64, worldHeight: 64 }, {
      createRenderer: () => backend as unknown as THREE.WebGLRenderer,
    });
    return { viewport, backend };
  }
  return { mount, request, assets, canvas };
}

it('同畫布換場只回收本場資源，包含共用模型、著色器與未顯示的水面影格', async () => {
  const { mount } = fixture();
  const { viewport, backend } = mount();
  await viewport.ready;
  const scene = viewport.world.sceneRef;
  const other = new THREE.Mesh();
  scene.add(other);
  const external = vi.spyOn(other.geometry, 'dispose');
  const released = vi.spyOn(THREE.Texture.prototype, 'dispose');
  expect(await viewport.terrain.setTheme('b')).toBe(true);
  viewport.resize(640, 360);
  viewport.render(frame);
  expect(backend.render).toHaveBeenCalledWith(scene, viewport.world.cameraRef);
  viewport.dispose();
  viewport.dispose();
  viewport.render(frame);
  expect(backend.render).toHaveBeenCalledTimes(1);
  expect(backend.dispose).toHaveBeenCalledTimes(1);
  expect(backend.forceContextLoss).not.toHaveBeenCalled();
  expect(scene.children).toEqual([other]);
  expect(external).not.toHaveBeenCalled();
  // 地面三張、模型一張、原始水面兩張及主題水面一張。
  expect(released).toHaveBeenCalledTimes(7);
  expect(new Set(released.mock.contexts).size).toBe(7);
  const next = mount();
  await next.viewport.ready;
  next.viewport.dispose({ releaseContext: true });
  next.viewport.dispose({ releaseContext: true });
  expect(next.backend.forceContextLoss).toHaveBeenCalledTimes(1);
});

it('離場後才取得行走遮罩時不重建地圖', async () => {
  const { mount, request, assets } = fixture();
  let finish!: (response: Response) => void;
  assets.set('walk.bin', new Promise<Response>(resolve => { finish = resolve; }));
  const { viewport } = mount();
  await vi.waitFor(() => expect(request).toHaveBeenCalledWith('map/walk.bin'));
  viewport.dispose();
  finish(new Response(new Uint8Array([1])));
  await viewport.ready;
  expect(viewport.world.sceneRef.children).toHaveLength(0);
  expect(viewport.terrain.walkGrid()).toBeNull();
  expect(request).not.toHaveBeenCalledWith('map/models.json');
});

it('切回目前主題後，較早請求的地面不能蓋過最新選擇', async () => {
  const { mount, request, assets } = fixture();
  let finish!: (response: Response) => void;
  assets.set('b.bin', new Promise<Response>(resolve => { finish = resolve; }));
  const { viewport } = mount();
  await viewport.ready;
  const old = viewport.terrain.setTheme('b');
  await vi.waitFor(() => expect(request).toHaveBeenCalledWith('map/b.bin'));
  expect(await viewport.terrain.setTheme('a')).toBe(true);
  finish(new Response(new Float32Array(8).buffer));
  expect(await old).toBe(false);
  expect(viewport.terrain.currentThemeId).toBe('a');
  viewport.dispose();
});

it('模型損壞時先回收已掛載的地面，再交付載入錯誤', async () => {
  const { mount, assets } = fixture();
  assets.set('models.bin', new Float32Array(1).buffer);
  const released = vi.spyOn(THREE.Texture.prototype, 'dispose');
  const { viewport } = mount();
  await expect(viewport.ready).rejects.toThrow('地圖模型二進位資料長度不正確');
  expect(viewport.world.sceneRef.children.some(child => child instanceof THREE.Mesh)).toBe(false);
  viewport.dispose();
  expect(released).toHaveBeenCalledTimes(3);
});

it('更換精靈圖集時只釋放自有貼圖，晚到的貼圖不能重新掛載', () => {
  const image = document.createElement('canvas');
  const sprite = new SpriteBillboard(image);
  const atlas = new THREE.Texture();
  const released = vi.spyOn(THREE.Texture.prototype, 'dispose');
  sprite.setTexture(image);
  sprite.setTexture(image, atlas);
  sprite.dispose();
  sprite.dispose();
  sprite.setTexture(image);
  expect(released).toHaveBeenCalledTimes(1);
  expect(released.mock.contexts).not.toContain(atlas);
  expect((sprite.object3d.material as THREE.MeshBasicMaterial).map).toBeNull();
});

it('據點換裝、離場及晚到的 NPC 素材只回收各自的資源', async () => {
  const { canvas } = fixture();
  const backend = {
    setPixelRatio: vi.fn(), setClearColor: vi.fn(), setSize: vi.fn(),
    render: vi.fn(), dispose: vi.fn(), forceContextLoss: vi.fn(),
  };
  const sprite: SpriteAsset = {
    image: document.createElement('canvas'),
    data: { frames: [[0, 0, 16, 32, 8, 30]], actions: { idle: { delay: 100, dirs: [[0]] } } },
  };
  const patrol = { reset: vi.fn(), advance: vi.fn(() => ({
    position: { x: 16, y: 16 }, facing: { x: 0, y: 1 }, moving: false,
  })) };
  /** 模擬同一畫布在兩個據點各自等待 NPC 圖集。 */
  function mount(loadSprite: () => Promise<SpriteAsset>) {
    return new PlazaViewport(canvas, { mapRoot: 'map/', worldWidth: 64, worldHeight: 64 },
      [{ id: 'captain', roX: 0, roZ: 0, direction: 0, loadSprite }], patrol,
      { createRenderer: () => backend as unknown as THREE.WebGLRenderer });
  }
  let finish!: (sprite: SpriteAsset) => void;
  const late = mount(() => new Promise(resolve => { finish = resolve; }));
  late.dispose();
  const install = vi.spyOn(SpriteBillboard.prototype, 'setTexture');
  finish(sprite);
  await late.ready;
  expect(install).not.toHaveBeenCalled();
  expect(backend.forceContextLoss).not.toHaveBeenCalled();

  const viewport = mount(async () => sprite);
  await viewport.ready;
  viewport.resize(640, 360);
  const player = { x: 32, y: 32 };
  viewport.syncNpcPositions([{ id: 'captain', ...player }]);
  viewport.setAppearance({ body: sprite, head: sprite, pet: sprite });
  viewport.render(player, createPlazaCamera(), { moving: false, direction: 0 }, viewport.walkGrid());
  expect(patrol.advance).toHaveBeenCalledOnce();
  expect(viewport.projectLabels(player).npcs[0].id).toBe('captain');
  const rendered: THREE.Scene = backend.render.mock.calls[0][0];
  const sprites = rendered.children.filter((obj): obj is THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> =>
    obj instanceof THREE.Mesh && obj.material instanceof THREE.MeshBasicMaterial &&
    obj.material.map?.image === sprite.image);
  expect(sprites).toHaveLength(4);
  const resources = sprites.flatMap(mesh => [
    vi.spyOn(mesh.geometry, 'dispose'), vi.spyOn(mesh.material, 'dispose'), vi.spyOn(mesh.material.map!, 'dispose'),
  ]);
  viewport.setAppearance({ body: sprite });
  expect(sprites.filter(mesh => mesh.parent === rendered)).toHaveLength(1);
  viewport.dispose({ releaseContext: true });
  viewport.dispose({ releaseContext: true });
  viewport.render(player, createPlazaCamera(), { moving: false, direction: 0 }, null);
  for (const release of resources) expect(release).toHaveBeenCalledOnce();
  expect(rendered.children).toHaveLength(0);
  expect(backend.render).toHaveBeenCalledOnce();
  expect(backend.dispose).toHaveBeenCalledTimes(2);
  expect(backend.forceContextLoss).toHaveBeenCalledOnce();
});

it('只在房間監看畫布，下一幀依新尺寸取景並隨退場解除監看', async () => {
  const observe = vi.fn();
  const disconnect = vi.fn();
  let notify!: ResizeObserverCallback;
  /** 允許測試在兩次繪製之間送出畫布旋轉通知。 */
  class CanvasObserver {
    readonly observe = observe;
    readonly disconnect = disconnect;
    /** 記錄這個場景的尺寸通知接收者。 */
    constructor(callback: ResizeObserverCallback) { notify = callback; }
  }
  vi.stubGlobal('ResizeObserver', CanvasObserver);
  const { mount, canvas, assets } = fixture();
  assets.set('heights.bin', new Float32Array(4).fill(32).buffer);
  const { viewport } = mount();
  await viewport.ready;
  const originalFloor = viewport.terrain.heightAt(32, 32);
  expect(originalFloor).not.toBe(0);
  viewport.resize(820, 1180);
  viewport.render(frame);
  expect(observe).not.toHaveBeenCalled();
  const roomCombat = {
    kind: 'fight', index: 0, centerX: 32, centerY: 32, radius: 30, remaining: 1, cleared: false,
    layout: { theme: 'field', tileSize: 64, rows: ['##D##', '#.P.#', '#.P.#', '#.P.#', '##E##'] },
  } as const;
  const roomFrame = { ...frame, scene: { ...frame.scene, roomCombat } };
  const props = viewport.world.sceneRef.children.filter(child =>
    child instanceof THREE.Mesh && child.material instanceof THREE.MeshLambertMaterial);
  expect(props).toHaveLength(2);
  viewport.render(roomFrame);
  expect(props.every(prop => !prop.visible)).toBe(true);
  expect(viewport.terrain.heightAt(32, 32)).toBe(0);
  expect(viewport.terrain.surfaceCeiling(0, 0, 64, 64)).toBe(0);
  expect(observe).toHaveBeenCalledWith(canvas);
  notify([{ contentRect: { width: 1180, height: 820 } } as ResizeObserverEntry], {} as ResizeObserver);
  expect(viewport.camera.width).toBe(820);
  viewport.render(roomFrame);
  expect(viewport.camera.width).toBe(1180);
  expect(viewport.camera.height).toBe(820);
  expect(observe).toHaveBeenCalledTimes(1);
  viewport.render(frame);
  expect(props.every(prop => prop.visible)).toBe(true);
  expect(viewport.terrain.heightAt(32, 32)).toBe(originalFloor);
  expect(viewport.world.sceneRef.background).toBeNull();
  expect(disconnect).toHaveBeenCalledTimes(1);
  viewport.render(roomFrame);
  viewport.dispose();
  expect(disconnect).toHaveBeenCalledTimes(2);
});
