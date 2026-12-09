import { describe, expect, it } from 'vitest';
import { CircleGeometry, MeshBasicMaterial, NearestFilter, PerspectiveCamera, Scene, Vector3 } from 'three';
import { createSpriteAtlasTexture } from '@shared/lib/world-renderer';
import { BattleScene, pickupIconKey } from './battle-scene';
import type { BattlePickupState } from '../model/battle-state';
import { BattleCosmeticPhysics, nearbyDropSource } from './battle-cosmetic-physics';

const death = { x: 50, y: 30 };
const pickup: BattlePickupState = { id: 10, kind: 'gem', x: 74, y: 40, value: 30, magnetizing: false };
const stepSec = 1 / 60;

describe('戰鬥掉落物的物理效果', () => {
  it('將新掉落物配對至同幀最近的死亡位置', () => {
    const another = { x: 83, y: 30 };
    expect(nearbyDropSource(pickup, [death, another])).toBe(another);
    expect(nearbyDropSource({ x: 400, y: 400 }, [death, another])).toBeUndefined();
  });

  it('依經驗值使用對應的結晶圖示鍵', () => {
    expect(pickupIconKey({ kind: 'gem', value: 2 })).toBe('gem_blue');
    expect(pickupIconKey({ kind: 'gem', value: 3 })).toBe('gem_yellow');
    expect(pickupIconKey({ kind: 'gem', value: 10 })).toBe('gem_yellow');
    expect(pickupIconKey({ kind: 'gem', value: 11 })).toBe('gem_red');
  });

  it('三色結晶共用 0.75 倍顯示尺寸，寶箱和掉落物影子沿用原倍率', () => {
    const image = document.createElement('canvas');
    image.width = 24;
    image.height = 24;
    const asset = { image, frame: { x: 0, y: 0, w: 24, h: 24, originX: 12, originY: 20 } };
    const world = { sceneRef: new Scene(), cameraRef: new PerspectiveCamera() };
    const disc = new CircleGeometry();
    const scene: BattleScene = Object.assign(Object.create(BattleScene.prototype), {
      world, pickupViews: new Map(), pickupBeams: new Map(), pickupDisc: disc, pickupShadow: new MeshBasicMaterial(),
      pickupTextures: new Map(['gem_blue', 'gem_yellow', 'gem_red', 'chest_wood'].map((key) => [key, asset])),
    });
    scene['renderPickups']({
      pickups: [
        { ...pickup, id: 1, value: 2 },
        { ...pickup, id: 2, value: 3 },
        { ...pickup, id: 3, value: 11 },
        { ...pickup, id: 4, kind: 'chest' },
      ],
    }, [], 1000, false);

    for (const id of [1, 2, 3, 4]) {
      const { billboard, shadow } = scene['pickupViews'].get(id)!;
      const scale = id === 4 ? 1.6 : 0.75;
      expect(billboard.object3d.scale.toArray()).toEqual([scale, scale, scale]);
      expect(shadow?.scale.toArray()).toEqual([9, 3.5, 1]);
    }
    scene['renderPickups']({ pickups: [] }, [], 1000, false);
    scene['pickupShadow'].dispose();
    disc.dispose();
  });

  it('地上金幣共用最近鄰貼圖，循環六格並在減少動態效果時回到第一格', () => {
    const image = document.createElement('canvas');
    image.width = 40;
    image.height = 9;
    const frames = [9, 7, 5, 2, 5, 7].map((width, index) => [index * 6, 0, width, 9, 0, 5]);
    const data = { frames, actions: { a0: { delay: 100, dirs: [[0, 1, 2, 3, 4, 5]] } } };
    const texture = createSpriteAtlasTexture(image);
    const world = { sceneRef: new Scene(), cameraRef: new PerspectiveCamera() };
    const scene: BattleScene = Object.assign(Object.create(BattleScene.prototype), {
      world, pickupViews: new Map(), pickupBeams: new Map(),
    });
    const coins = [{ ...pickup, kind: 'zeny' }, { ...pickup, id: 11, kind: 'zeny' }] as const;
    const state = { pickups: coins };
    scene['renderPickups'](state, [], 1000, false);
    const coin = scene['pickupViews'].get(10)!;
    expect(coin.billboard.object3d.visible).toBe(false);
    Object.assign(scene, { pickupCoinAtlas: { asset: { data, image }, texture } });
    const mesh = coin.billboard.object3d;
    const material = mesh.material as MeshBasicMaterial;
    for (const elapsed of [0, 99, 100, 200, 300, 400, 500, 600]) {
      scene['renderPickups'](state, [], 1000 + elapsed, false);
      expect(coin.coin?.frame).toBe(Math.floor(elapsed / 100) % 6);
      expect(mesh.scale.toArray()).toEqual([1.25, 1.25, 1.25]);
    }
    expect(mesh.visible).toBe(true);
    expect(material.map).toBe(texture);
    expect(material.map?.minFilter).toBe(NearestFilter);
    expect(material.map?.magFilter).toBe(NearestFilter);
    const sibling = scene['pickupViews'].get(11)!.billboard.object3d;
    expect((sibling.material as MeshBasicMaterial).map).toBe(texture);
    scene['renderPickups'](state, [], 1700, false);
    expect(coin.coin?.frame).toBe(1);
    scene['renderPickups'](state, [], 1800, true);
    expect(coin.coin?.frame).toBe(0);
    scene['renderPickups'](state, [], 1900, true);
    expect(coin.coin?.frame).toBe(0);
    expect(mesh.scale.toArray()).toEqual([1.25, 1.25, 1.25]);
    expect(mesh.visible).toBe(true);
    scene['renderPickups']({ pickups: [] }, [], 2000, false);
    expect(world.sceneRef.children).toHaveLength(0);
    texture.dispose();
  });

  it('保留最多 64 個掉落剛體，讓最早的掉落物優先落地', async () => {
    const world = await BattleCosmeticPhysics.create(() => 0);
    for (let id = 0; id < 65; id++) world.bouncePickup({ ...pickup, id }, death);
    expect(world.bodyCount).toBe(64);
    const display = new Vector3();
    world.placePickup({ ...pickup, id: 0 }, 0, display);
    expect(display.toArray()).toEqual([pickup.x, 8, pickup.y]);
    world.placePickup({ ...pickup, id: 64 }, 0, display);
    expect(display.x).toBe(death.x);
    world.clear();
    expect(world.bodyCount).toBe(0);
  });

  it('掉落跳起後至少反彈一次，落地到邏輯座標並遵守地形高度', async () => {
    const height = (x: number) => x >= 65 ? 12 : 0;
    const world = await BattleCosmeticPhysics.create(height);
    const display = new Vector3();
    world.bouncePickup(pickup, death);
    world.placePickup(pickup, height(pickup.x), display);
    expect(display.x).toBe(death.x);
    const heights: number[] = [];
    for (let index = 0; index < 51; index++) {
      world.step(stepSec, false, false);
      world.placePickup(pickup, height(pickup.x), display);
      expect(display.y).toBeGreaterThanOrEqual(height(display.x) + 8);
      heights.push(display.y);
    }
    const firstApex = heights.indexOf(Math.max(...heights));
    const landing = heights.findIndex((value, index) => index > firstApex && value <= 21);
    expect(landing).toBeGreaterThan(firstApex);
    expect(Math.max(...heights.slice(landing + 1))).toBeGreaterThan(23);
    expect(display.toArray()).toEqual([pickup.x, 20, pickup.y]);
    expect(world.bodyCount).toBe(0);
    world.clear();
  });

  it('暫停不步進。減少動態效果時掉落物立即回到邏輯座標', async () => {
    const world = await BattleCosmeticPhysics.create(() => 0);
    const display = new Vector3();
    world.bouncePickup(pickup, death);
    world.step(stepSec, false, false);
    world.placePickup(pickup, 0, display);
    const before = display.clone();
    world.step(12, false, true);
    world.placePickup(pickup, 0, display);
    expect(display.toArray()).toEqual(before.toArray());
    expect(world.bodyCount).toBe(1);

    world.step(0, true, true);
    world.placePickup(pickup, 0, display);
    expect(display.toArray()).toEqual([pickup.x, 8, pickup.y]);
    expect(world.bodyCount).toBe(0);
    world.clear();
  });
});
