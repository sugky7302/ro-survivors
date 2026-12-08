import { describe, expect, it, vi } from 'vitest';
import { Group, PerspectiveCamera, Vector3 } from 'three';
import { SpriteBillboard } from '@shared/lib/world-renderer';
import { pickupIconKey } from './battle-scene';
import type { BattleEvent, BattlePickupState } from '../model/battle-state';
import { BattleCosmeticPhysics, corpseImpulse, cosmeticDeaths, nearbyDropSource, type CosmeticDeath } from './battle-cosmetic-physics';

const death: CosmeticDeath = {
  type: 'monster_die', defId: 'poring', monsterId: 4, tier: 'normal', x: 50, y: 30, critical: true,
};
const pickup: BattlePickupState = { id: 10, kind: 'gem', x: 74, y: 40, value: 30, magnetizing: false };
const stepSec = 1 / 60;

describe('戰鬥畫面的物理效果', () => {
  it('從玩家到怪物方向施加水平及向上衝量', () => {
    expect(corpseImpulse({ x: 20, y: 30 }, death, 4)).toEqual({ x: 132, y: 175, z: 0 });
    expect(corpseImpulse({ x: 50, y: 100 }, death, 4)).toEqual({ x: 0, y: 175, z: -132 });
    const overlap = corpseImpulse(death, death, 4);
    expect(Math.hypot(overlap.x, overlap.z)).toBeCloseTo(132);
  });

  it('以最後一個同座標的直接傷害辨識爆擊擊殺，將新掉落配對至最近的死亡位置', () => {
    const hit: BattleEvent = { type: 'damage', x: 50, y: 30, amount: 42, crit: true, isPlayerTarget: false, skillId: 'bash' };
    const another = { ...death, monsterId: 5, x: 83 };
    const deaths = cosmeticDeaths([hit, death, another]);
    expect(deaths.map((item) => item.critical)).toEqual([true, false]);
    expect(nearbyDropSource(pickup, deaths)?.monsterId).toBe(5);
    expect(nearbyDropSource({ x: 400, y: 400 }, deaths)).toBeUndefined();
    expect(cosmeticDeaths([hit, { ...hit, crit: false }, death])[0]?.critical).toBe(false);
  });

  it('經驗寶石與金錢使用 manifest 內的圖示鍵', () => {
    expect(pickupIconKey({ kind: 'gem', value: 2 })).toBe('gem_blue');
    expect(pickupIconKey({ kind: 'gem', value: 3 })).toBe('gem_yellow');
    expect(pickupIconKey({ kind: 'gem', value: 10 })).toBe('gem_yellow');
    expect(pickupIconKey({ kind: 'gem', value: 11 })).toBe('gem_red');
    expect(pickupIconKey({ kind: 'zeny', value: 1 })).toBe('zeny');
  });

  it('剛體最多 64 個。優先淘汰最早的剛體及其精靈', async () => {
    const layer = new Group();
    const world = await BattleCosmeticPhysics.create(layer, () => 0);
    const sprite = new SpriteBillboard(document.createElement('canvas'));
    const dispose = vi.spyOn(sprite, 'dispose');
    world.launchCorpse(death, { x: 0, y: 0 }, sprite);
    for (let index = 0; index < 8; index++) world.scatter({ ...death, monsterId: index });
    expect(world.bodyCount).toBe(64);
    expect(layer.children).toHaveLength(64);
    expect(layer.children).not.toContain(sprite.object3d);
    expect(dispose).toHaveBeenCalledOnce();
    world.dispose();
    expect(layer.children).toHaveLength(0);
  });

  it('死亡精靈隨剛體移動、旋轉、淡出並釋放', async () => {
    const layer = new Group();
    const camera = new PerspectiveCamera();
    camera.rotation.x = -0.7;
    const world = await BattleCosmeticPhysics.create(layer, () => 0);
    const sprite = new SpriteBillboard(document.createElement('canvas'));
    sprite.setFrame({ x: 0, y: 0, w: 42, h: 28, originX: 21, originY: 18 });
    world.launchCorpse(death, { x: 0, y: 30 }, sprite);
    for (let step = 0; step < 16; step++) world.step(stepSec, false, false);
    world.paint(camera, 1);
    expect(sprite.object3d.position.x).toBeGreaterThan(death.x + 20);
    expect(sprite.object3d.position.y).toBeGreaterThan(15);
    expect(sprite.object3d.quaternion.z).not.toBe(0);
    for (let step = 16; step < 42; step++) world.step(stepSec, false, false);
    world.paint(camera, 1);
    const material = sprite.object3d.material as { opacity: number };
    expect(material.opacity).toBeLessThan(1);
    const corners = sprite.object3d.geometry.getAttribute('position');
    for (let index = 0; index < 4; index++) {
      const corner = new Vector3().fromBufferAttribute(corners, index);
      expect(sprite.object3d.localToWorld(corner).y).toBeGreaterThanOrEqual(0.99);
    }
    for (let step = 42; step < 50; step++) world.step(stepSec, false, false);
    expect(layer.children).toHaveLength(0);
    world.dispose();
  });

  it('掉落跳起後至少反彈一次，落地到邏輯座標並遵守地形高度', async () => {
    const height = (x: number) => x >= 65 ? 12 : 0;
    const world = await BattleCosmeticPhysics.create(new Group(), height);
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
    world.dispose();
  });

  it('暫停不步進。減少動態效果時移除碎片，圖示立即回到邏輯座標', async () => {
    const layer = new Group();
    const world = await BattleCosmeticPhysics.create(layer, () => 0);
    const display = new Vector3();
    world.scatter(death);
    world.bouncePickup(pickup, death);
    world.step(stepSec, false, false);
    world.placePickup(pickup, 0, display);
    const before = display.clone();
    world.step(12, false, true);
    world.placePickup(pickup, 0, display);
    expect(display.toArray()).toEqual(before.toArray());
    expect(world.bodyCount).toBe(9);

    world.step(0, true, true);
    world.placePickup(pickup, 0, display);
    expect(display.toArray()).toEqual([pickup.x, 8, pickup.y]);
    expect(world.bodyCount).toBe(0);
    expect(layer.children).toHaveLength(0);
    world.dispose();
  });
});
