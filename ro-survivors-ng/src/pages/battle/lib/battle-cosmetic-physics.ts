import * as THREE from 'three';
import type { Body, World } from 'cannon-es';
import type { SpriteBillboard } from '@shared/lib/world-renderer';
import type { BattleEvent, BattlePickupState } from '../model/battle-state';
import { isDirectMonsterHit } from './battle-hit-feedback';

type Cannon = typeof import('cannon-es');
type Point = { readonly x: number; readonly y: number };
type Death = Extract<BattleEvent, { type: 'monster_die' }>;
export type CosmeticDeath = Death & { readonly critical: boolean };

const BODY_LIMIT = 64;
const STEP_SEC = 1 / 60;
const CORPSE_LIFETIME = 0.8;
const SHARD_LIFETIME = 0.87;
const PICKUP_LIFETIME = 0.82;
const PICKUP_SETTLE_SEC = 0.1;
const DROP_SOURCE_DISTANCE_SQUARED = 75 ** 2;

type BodyEffect = {
  readonly body: Body;
  readonly radius: number;
  readonly restitution: number;
  readonly lifetime: number;
  age: number;
  bouncesLeft: number;
};

type Corpse = BodyEffect & {
  readonly kind: 'corpse';
  readonly billboard: SpriteBillboard;
  readonly left: number;
  readonly right: number;
  readonly bottom: number;
  readonly top: number;
};
type Debris = BodyEffect & { readonly kind: 'debris'; readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> };
type Pickup = BodyEffect & { readonly kind: 'pickup'; readonly id: number };
type Effect = Corpse | Debris | Pickup;

/** 依事件順序配對同座標的傷害與死亡，不要求模擬提供額外資料。 */
export function cosmeticDeaths(events: readonly BattleEvent[]): readonly CosmeticDeath[] {
  const hits = new Map<string, boolean>();
  const deaths: CosmeticDeath[] = [];
  for (const event of events) {
    if (isDirectMonsterHit(event)) {
      hits.set(`${event.x},${event.y}`, event.crit);
    } else if (event.type === 'monster_die') {
      const key = `${event.x},${event.y}`;
      deaths.push({ ...event, critical: hits.get(key) ?? false });
      hits.delete(key);
    }
  }
  return deaths;
}

/** 掉落座標可能有散布偏移。只將新圖示與同幀最近的死亡位置配對。 */
export function nearbyDropSource(pickup: Point, deaths: readonly CosmeticDeath[]): CosmeticDeath | undefined {
  let best: CosmeticDeath | undefined;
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

/** 衝量朝玩家到怪物方向。在兩者重疊時使用怪物 ID 選取方向。 */
export function corpseImpulse(player: Point, death: Point, id: number): { x: number; y: number; z: number } {
  const dx = death.x - player.x;
  const dz = death.y - player.y;
  const distance = Math.hypot(dx, dz);
  const angle = id * 2.39996323;
  return {
    x: 132 * (distance > 0.001 ? dx / distance : Math.cos(angle)),
    y: 175,
    z: 132 * (distance > 0.001 ? dz / distance : Math.sin(angle)),
  };
}

/** 此世界只擁有短暫的畫面物件，碰撞只取樣顯示地形。 */
export class BattleCosmeticPhysics {
  static async create(layer: THREE.Object3D, ground: (x: number, y: number) => number): Promise<BattleCosmeticPhysics> {
    return new BattleCosmeticPhysics(await import('cannon-es'), layer, ground);
  }

  private readonly world: World;
  private readonly effects = new Map<Body, Effect>();
  private readonly pickups = new Map<number, Pickup>();
  private readonly shardGeometry = new THREE.TetrahedronGeometry(1);
  private readonly angles = new THREE.Euler();
  private readonly rotation = new THREE.Quaternion();
  private readonly axis = new THREE.Vector3();

  private constructor(
    private readonly cannon: Cannon,
    private readonly layer: THREE.Object3D,
    private readonly ground: (x: number, y: number) => number,
  ) {
    this.world = new cannon.World({ gravity: new cannon.Vec3(0, -720, 0) });
    this.world.addEventListener('postStep', () => this.resolveGroundContacts());
  }

  get bodyCount(): number {
    return this.effects.size;
  }

  launchCorpse(death: CosmeticDeath, player: Point, billboard: SpriteBillboard): void {
    const radius = 12;
    const body = this.makeBody(death, radius, 2, CORPSE_LIFETIME, 0.3, 1);
    const { x, y, z } = corpseImpulse(player, death, death.monsterId);
    body.body.applyImpulse(new this.cannon.Vec3(x, y, z));
    body.body.angularVelocity.z = death.monsterId % 2 ? 4.8 : -4.8;
    const mesh = billboard.object3d;
    const corners = mesh.geometry.getAttribute('position');
    this.layer.add(mesh);
    this.add({
      ...body, kind: 'corpse', billboard,
      left: corners.getX(0) * mesh.scale.x, right: corners.getX(3) * mesh.scale.x,
      bottom: corners.getY(3) * mesh.scale.y, top: corners.getY(0) * mesh.scale.y,
    });
  }

  scatter(death: CosmeticDeath): void {
    const count = death.tier === 'normal' ? 8 : 12;
    for (let index = 0; index < count; index++) {
      const angle = death.monsterId * 0.618 + index * 2 * Math.PI / count;
      const speed = 80 + (index % 4) * 27;
      const radius = 3.2 + index % 3;
      const body = this.makeBody(death, radius, 23, SHARD_LIFETIME, 0.45, 2);
      body.body.applyImpulse(new this.cannon.Vec3(
        Math.cos(angle) * speed, 145 + (index % 3) * 35, Math.sin(angle) * speed,
      ));
      body.body.angularVelocity.set(4, 5 + index % 3, -4);
      const color = index % 3 === 0 ? 0xfff1b0 : death.critical ? 0xffbe50 : 0xccc3ba;
      const mesh = new THREE.Mesh(this.shardGeometry, new THREE.MeshBasicMaterial({
        color, transparent: true, depthWrite: false,
      }));
      mesh.scale.set(radius, radius * 0.85, radius * 0.6);
      this.layer.add(mesh);
      this.add({ ...body, kind: 'debris', mesh });
    }
  }

  bouncePickup(pickup: BattlePickupState, source: Point): void {
    if (this.pickups.has(pickup.id)) return;
    const body = this.makeBody(source, 8, 4, PICKUP_LIFETIME, 0.60, 2);
    const angle = pickup.id * 2.39996323;
    body.body.applyImpulse(new this.cannon.Vec3(
      (pickup.x - source.x) * 1.6 + Math.cos(angle) * 26,
      184,
      (pickup.y - source.y) * 1.6 + Math.sin(angle) * 26,
    ));
    const effect: Pickup = { ...body, kind: 'pickup', id: pickup.id };
    this.pickups.set(pickup.id, effect);
    this.add(effect);
  }

  /** 已被吸取的掉落物立即沿原有的拾取畫面路徑移動。 */
  forgetPickup(id: number): void {
    const effect = this.pickups.get(id);
    if (effect) this.remove(effect);
  }

  placePickup(pickup: BattlePickupState, ground: number, position: THREE.Vector3): void {
    const effect = this.pickups.get(pickup.id);
    if (!effect) {
      position.set(pickup.x, ground + 8, pickup.y);
      return;
    }
    const { x, y, z } = effect.body.interpolatedPosition;
    const airY = Math.max(y, this.ground(x, z) + effect.radius);
    const settle = THREE.MathUtils.clamp((effect.age - (effect.lifetime - PICKUP_SETTLE_SEC)) / PICKUP_SETTLE_SEC, 0, 1);
    const displayX = THREE.MathUtils.lerp(x, pickup.x, settle);
    const displayZ = THREE.MathUtils.lerp(z, pickup.y, settle);
    const displayY = THREE.MathUtils.lerp(airY, ground + 8, settle);
    position.set(displayX, Math.max(displayY, this.ground(displayX, displayZ) + 8), displayZ);
  }

  step(dtSec: number, reducedMotion: boolean, paused: boolean): void {
    if (reducedMotion) this.clear();
    if (paused || dtSec <= 0 || this.effects.size === 0) return;
    this.world.step(STEP_SEC, dtSec, 3);
    for (const effect of this.effects.values()) {
      effect.age += dtSec;
      if (effect.age >= effect.lifetime) this.remove(effect);
    }
  }

  paint(camera: THREE.Camera, fxOpacity: number): void {
    for (const effect of this.effects.values()) {
      if (effect.kind === 'pickup') continue;
      const { x, y, z } = effect.body.interpolatedPosition;
      const ground = this.ground(x, z);
      const rise = Math.max(y, ground + effect.radius);
      const { x: qx, y: qy, z: qz, w } = effect.body.interpolatedQuaternion;
      this.rotation.set(qx, qy, qz, w);
      const fade = Math.min(1, (effect.lifetime - effect.age) / 0.22);
      if (effect.kind === 'corpse') {
        const mesh = effect.billboard.object3d;
        effect.billboard.faceCamera(camera);
        mesh.rotateZ(this.angles.setFromQuaternion(this.rotation).z);
        // 旋轉時，以精靈平面最低的角落限制貼地位置。
        const horizontalY = this.axis.set(1, 0, 0).applyQuaternion(mesh.quaternion).y;
        const verticalY = this.axis.set(0, 1, 0).applyQuaternion(mesh.quaternion).y;
        const bottom = Math.min(effect.left * horizontalY, effect.right * horizontalY)
          + Math.min(effect.bottom * verticalY, effect.top * verticalY);
        mesh.position.set(x, Math.max(rise - effect.radius + 2, ground + 1 - bottom), z);
        (mesh.material as THREE.MeshBasicMaterial).opacity = fade;
      } else {
        effect.mesh.position.set(x, rise, z);
        effect.mesh.quaternion.copy(this.rotation);
        effect.mesh.material.opacity = fade * fxOpacity;
      }
    }
  }

  clear(): void {
    for (const effect of this.effects.values()) this.remove(effect);
    this.world.accumulator = 0;
  }

  dispose(): void {
    this.clear();
    this.shardGeometry.dispose();
  }

  private makeBody(origin: Point, radius: number, lift: number, lifetime: number, restitution: number, bounces: number): BodyEffect {
    const position = new this.cannon.Vec3(origin.x, this.ground(origin.x, origin.y) + radius + lift, origin.y);
    const body = new this.cannon.Body({
      mass: 1, shape: new this.cannon.Sphere(radius), position,
      linearDamping: 0.18, angularDamping: 0.25, collisionFilterMask: 0,
    });
    body.interpolatedPosition.copy(position);
    body.interpolatedQuaternion.copy(body.quaternion);
    return { body, radius, lifetime, restitution, age: 0, bouncesLeft: bounces };
  }

  private add(effect: Effect): void {
    if (this.effects.size === BODY_LIMIT) {
      const oldest = this.effects.values().next().value;
      if (oldest) this.remove(oldest);
    }
    this.effects.set(effect.body, effect);
    this.world.addBody(effect.body);
  }

  private resolveGroundContacts(): void {
    for (const effect of this.effects.values()) {
      const { body, radius, restitution } = effect;
      const surface = this.ground(body.position.x, body.position.z) + radius;
      if (body.position.y >= surface) continue;
      body.position.y = surface;
      if (body.velocity.y < -28 && effect.bouncesLeft > 0) {
        body.velocity.y *= -restitution;
        effect.bouncesLeft -= 1;
      } else {
        body.velocity.y = Math.max(0, body.velocity.y);
      }
      body.velocity.x *= 0.79;
      body.velocity.z *= 0.79;
      body.angularVelocity.scale(0.76, body.angularVelocity);
    }
  }

  private remove(effect: Effect): void {
    this.effects.delete(effect.body);
    this.world.removeBody(effect.body);
    switch (effect.kind) {
      case 'pickup':
        this.pickups.delete(effect.id);
        break;
      case 'corpse':
        effect.billboard.object3d.removeFromParent();
        effect.billboard.dispose();
        break;
      case 'debris':
        effect.mesh.removeFromParent();
        effect.mesh.material.dispose();
        break;
    }
  }
}
