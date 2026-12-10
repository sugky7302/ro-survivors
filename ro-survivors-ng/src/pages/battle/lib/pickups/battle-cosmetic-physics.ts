import * as THREE from 'three';
import type { Body, World } from 'cannon-es';
import type { BattlePickupState } from '../../model/battle-state';

/** 動態載入的物理模組型別。 */
type Cannon = typeof import('cannon-es');
/** 拾取物或其掉落來源的地圖座標。 */
type Point = { readonly x: number; readonly y: number };

const BODY_LIMIT = 64;
const STEP_SEC = 1 / 60;
const PICKUP_LIFETIME = 0.82;
const PICKUP_SETTLE_SEC = 0.1;
const DROP_SOURCE_DISTANCE_SQUARED = 75 ** 2;

/** 地面掉落物的視覺剛體。模擬仍使用拾取物原有的座標。 */
type PickupBody = {
  readonly id: number;
  readonly body: Body;
  age: number;
  bouncesLeft: number;
};

const PICKUP_BODY_RADIUS = 8;

/** 掉落座標可能有散布偏移。只將新圖示與同幀最近的死亡位置配對。 */
export function nearbyDropSource(pickup: Point, deaths: readonly Point[]): Point | undefined {
  let best: Point | undefined;
  let distance = DROP_SOURCE_DISTANCE_SQUARED;
  for (const death of deaths) {
    const squared = (pickup.x - death.x) ** 2 + (pickup.y - death.y) ** 2;
    if (squared > distance) continue;
    best = death;
    distance = squared;
    if (distance === 0) break;
  }
  return best;
}

/** 只模擬掉落物的彈跳。碰撞取樣顯示地形，且不改變戰鬥或拾取判定。 */
export class BattleCosmeticPhysics {
  /** 首次需要掉落物彈跳時載入物理模組。 */
  static async create(ground: (x: number, y: number) => number): Promise<BattleCosmeticPhysics> {
    return new BattleCosmeticPhysics(await import('cannon-es'), ground);
  }

  private readonly world: World;
  private readonly pickups = new Map<number, PickupBody>();

  /** 建立獨立的物理世界，讓畫面剛體接觸目前場景地形。 */
  private constructor(
    private readonly cannon: Cannon,
    private readonly ground: (x: number, y: number) => number,
  ) {
    this.world = new cannon.World({ gravity: new cannon.Vec3(0, -720, 0) });
    this.world.addEventListener('postStep', () => this.resolveGroundContacts());
  }

  /** 回傳仍需模擬的畫面剛體數量。 */
  get bodyCount(): number {
    return this.pickups.size;
  }

  /** 從掉落來源開始彈跳。達到容量上限時，讓最早的掉落物立即落地。 */
  bouncePickup(pickup: BattlePickupState, source: Point): void {
    if (this.pickups.has(pickup.id)) return;
    const oldestId = this.pickups.keys().next().value;
    if (this.pickups.size === BODY_LIMIT && oldestId !== undefined) this.forgetPickup(oldestId);

    const { Vec3, Body, Sphere } = this.cannon;
    const position = new Vec3(source.x, this.ground(source.x, source.y) + PICKUP_BODY_RADIUS + 4, source.y);
    const body = new Body({
      mass: 1, shape: new Sphere(PICKUP_BODY_RADIUS), position,
      linearDamping: 0.18, angularDamping: 0.25, collisionFilterMask: 0,
    });
    body.interpolatedPosition.copy(position);
    const angle = pickup.id * 2.39996323;
    body.applyImpulse(new Vec3(
      (pickup.x - source.x) * 1.6 + Math.cos(angle) * 26,
      184,
      (pickup.y - source.y) * 1.6 + Math.sin(angle) * 26,
    ));
    this.pickups.set(pickup.id, { id: pickup.id, body, age: 0, bouncesLeft: 2 });
    this.world.addBody(body);
  }

  /** 已被吸取的掉落物立即沿原有的拾取畫面路徑移動。 */
  forgetPickup(id: number): void {
    const effect = this.pickups.get(id);
    if (!effect) return;
    this.pickups.delete(id);
    this.world.removeBody(effect.body);
  }

  /** 將顯示位置寫入目標向量。彈跳結束前平滑接回模擬座標。 */
  placePickup(pickup: BattlePickupState, ground: number, position: THREE.Vector3): void {
    const effect = this.pickups.get(pickup.id);
    if (!effect) {
      position.set(pickup.x, ground + 8, pickup.y);
      return;
    }
    const { x, y, z } = effect.body.interpolatedPosition;
    const airY = Math.max(y, this.ground(x, z) + PICKUP_BODY_RADIUS);
    const settle = THREE.MathUtils.clamp((effect.age - (PICKUP_LIFETIME - PICKUP_SETTLE_SEC)) / PICKUP_SETTLE_SEC, 0, 1);
    const displayX = THREE.MathUtils.lerp(x, pickup.x, settle);
    const displayZ = THREE.MathUtils.lerp(z, pickup.y, settle);
    const displayY = THREE.MathUtils.lerp(airY, ground + 8, settle);
    position.set(displayX, Math.max(displayY, this.ground(displayX, displayZ) + 8), displayZ);
  }

  /** 經過可見畫面時間才推進剛體。減少動態效果時立即清除彈跳。 */
  step(dtSec: number, reducedMotion: boolean, paused: boolean): void {
    if (reducedMotion) this.clear();
    if (paused || dtSec <= 0 || this.pickups.size === 0) return;
    this.world.step(STEP_SEC, dtSec, 3);
    for (const pickup of this.pickups.values()) {
      pickup.age += dtSec;
      if (pickup.age >= PICKUP_LIFETIME) this.forgetPickup(pickup.id);
    }
  }

  /** 移除所有畫面剛體，供場景重設或結束時使用。 */
  clear(): void {
    for (const id of this.pickups.keys()) this.forgetPickup(id);
    this.world.accumulator = 0;
  }

  /** 避免掉落物穿過地面，並以有限次數的反彈耗散速度。 */
  private resolveGroundContacts(): void {
    for (const pickup of this.pickups.values()) {
      const { body } = pickup;
      const surface = this.ground(body.position.x, body.position.z) + PICKUP_BODY_RADIUS;
      if (body.position.y >= surface) continue;
      body.position.y = surface;
      if (body.velocity.y < -28 && pickup.bouncesLeft > 0) {
        body.velocity.y *= -0.6;
        pickup.bouncesLeft -= 1;
      } else {
        body.velocity.y = Math.max(0, body.velocity.y);
      }
      body.velocity.x *= 0.79;
      body.velocity.z *= 0.79;
    }
  }
}
