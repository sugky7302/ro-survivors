import { EMPTY_PET_TRAINING, petFetchStats, petFollowPosition, petSignature } from './pet-training.rules';
import { petDefinition } from './pet.rules';
import type { PetCollection } from './pet.types';
import type { PetId } from './pet-catalog.schema';

import { BattlePickupKind } from '../events/loot';
import type { BattleMapBounds } from '../runtime/battle-input';
import type { BattlePetState } from './pet-state';
import type { RuntimePickup } from '../loot/loot-system';
import { hasWalkableLine, sweepGroundMotion } from '@engine';

/** 由帳號已學等級計算的搬運設定。 */
type PetOptions = ReturnType<typeof petFetchStats>;
/** 出戰寵物的專屬技能與目前等級。 */
type PetSignature = ReturnType<typeof petSignature>;

/** 一場戰鬥中唯一隨行寵物的移動及冷卻狀態。 */
export interface RuntimeBattlePet {
  readonly id: PetId;
  readonly options: PetOptions;
  readonly signature: PetSignature;
  x: number;
  y: number;
  facingX: number;
  facingY: number;
  moving: boolean;
  target?: RuntimePickup;
  cargo?: RuntimePickup;
  nextSearchMs: number;
  nextSkillMs: number;
}

/** 提供寵物行動當下的角色位置、地形與拾取規則。 */
export interface BattlePetHost {
  readonly x: number;
  readonly y: number;
  readonly facingX: number;
  readonly facingY: number;
  readonly dtSec: number;
  readonly now: number;
  readonly pickupRadius: number;
  readonly bounds: BattleMapBounds;
  readonly pickups: readonly RuntimePickup[];
  collect(pickup: RuntimePickup): void;
  cast(pet: RuntimeBattlePet): boolean;
}

/** 只有確實攜帶且已擁有的寵物可在場內行動。 */
export function createBattlePet(
  id: string | undefined, collection: PetCollection | undefined, x: number, y: number,
  bounds: BattleMapBounds, now = 0,
): RuntimeBattlePet | undefined {
  const def = id ? petDefinition(id) : undefined;
  if (!def || !collection || !Object.hasOwn(collection.pets, def.id)) return undefined;
  const training = collection.training ?? EMPTY_PET_TRAINING;
  const signature = petSignature(def.id, training);
  return {
    id: def.id, ...followPoint({ x, y, facingX: 1, facingY: 0, bounds }),
    facingX: 1, facingY: 0, moving: false,
    signature, options: petFetchStats(training), nextSearchMs: now, nextSkillMs: now + signature.cooldown * 1000,
  };
}

/** 利用行走格線段檢查，讓寵物與拾取物留在同一側地形。 */
function clearPath(host: Pick<BattlePetHost, 'bounds'>, x: number, y: number, toX: number, toY: number): boolean {
  return hasWalkableLine(host.bounds.isWalkable, x, y, toX, toY, host.bounds.walkCells);
}

/** 優先使用角色側後方。通道狹窄時縮短停靠距離。 */
function followPoint(host: Pick<BattlePetHost, 'x' | 'y' | 'facingX' | 'facingY' | 'bounds'>) {
  for (const scale of [1, 0.6]) {
    for (const side of [1, -1]) {
      const offset = petFollowPosition(0, 0, host.facingX, host.facingY, side);
      const point = { x: host.x + scale * offset.x, y: host.y + scale * offset.y };
      if (point.x >= 0 && point.x < host.bounds.width && point.y >= 0 && point.y < host.bounds.height
        && clearPath(host, host.x, host.y, point.x, point.y)) return point;
    }
  }
  return { x: host.x, y: host.y };
}

/** 依模擬步長移動寵物，並提供行走動畫方向。 */
function movePet(pet: RuntimeBattlePet, to: { x: number; y: number }, speed: number, host: BattlePetHost): void {
  const dx = to.x - pet.x;
  const dy = to.y - pet.y;
  const distance = Math.hypot(dx, dy);
  pet.moving = false;
  if (distance < 0.5) return;
  const factor = Math.min(1, speed * host.dtSec / distance);
  const next = sweepGroundMotion(host.bounds, pet, { x: pet.x + dx * factor, y: pet.y + dy * factor }, true);
  const moved = Math.hypot(next.x - pet.x, next.y - pet.y);
  if (moved < 0.05) return;
  pet.facingX = (next.x - pet.x) / moved;
  pet.facingY = (next.y - pet.y) / moved;
  pet.x = next.x;
  pet.y = next.y;
  pet.moving = true;
}

/** 只選擇角色吸附範圍外、寵物可到達的結晶及金幣。 */
function findPickup(pet: RuntimeBattlePet, host: BattlePetHost): RuntimePickup | undefined {
  const { preference, searchRadius } = pet.options;
  let best: RuntimePickup | undefined;
  let bestDistance = Infinity;
  for (const candidate of host.pickups) {
    if (candidate.dead || candidate.magnetizing || candidate.vacuum || !['gem', 'zeny'].includes(candidate.kind)) continue;
    const range = preference === 'gem' && candidate.kind === BattlePickupKind.Gem ? searchRadius * 2 : searchRadius;
    const distance = Math.hypot(candidate.x - host.x, candidate.y - (host.y - 20));
    if (distance <= host.pickupRadius || distance > range) continue;
    const transportDistance = Math.hypot(candidate.x - pet.x, candidate.y - pet.y);
    if (preference && best?.kind === preference && candidate.kind !== preference) continue;
    if ((candidate.kind !== preference || best?.kind === preference) && transportDistance >= bestDistance) continue;
    if (!clearPath(host, pet.x, pet.y, candidate.x, candidate.y)) continue;
    best = candidate;
    bestDistance = transportDistance;
  }
  return best;
}

/** 推進一次跟隨或搬運。搬運中的資源由寵物保管，回到角色才結算。 */
export function updateBattlePet(pet: RuntimeBattlePet, host: BattlePetHost): void {
  if (pet.signature.rank && host.now >= pet.nextSkillMs) {
    pet.nextSkillMs = host.now + (host.cast(pet) ? pet.signature.cooldown * 1000 : 250);
  }
  const home = followPoint(host);
  if (pet.cargo?.dead) pet.cargo = undefined;
  if (pet.cargo) {
    const cargo = pet.cargo;
    movePet(pet, home, pet.options.speed, host);
    cargo.x = pet.x;
    cargo.y = pet.y;
    const homeReached = Math.hypot(pet.x - home.x, pet.y - home.y) <= 2;
    const closeToPlayer = clearPath(host, pet.x, pet.y, host.x, host.y)
      && Math.hypot(pet.x - host.x, pet.y - host.y) <= 90;
    if (homeReached && closeToPlayer) {
      pet.cargo = undefined;
      cargo.dead = true;
      if (cargo.kind === BattlePickupKind.Zeny && pet.options.preference === 'zeny') cargo.value *= 1.1;
      host.collect(cargo);
      pet.nextSearchMs = host.now + pet.options.restMs;
    }
    return;
  }

  if (pet.target && (pet.target.dead || pet.target.magnetizing || pet.target.vacuum
    || !clearPath(host, pet.x, pet.y, pet.target.x, pet.target.y))) pet.target = undefined;
  if (pet.options.enabled && !pet.target && host.now >= pet.nextSearchMs) {
    pet.target = findPickup(pet, host);
    pet.nextSearchMs = host.now + 100;
  }
  if (!pet.target) {
    if (Math.hypot(pet.x - host.x, pet.y - host.y) > 420) {
      pet.x = home.x;
      pet.y = home.y;
    }
    movePet(pet, home, pet.options.speed, host);
    return;
  }
  movePet(pet, pet.target, pet.options.speed, host);
  if (Math.hypot(pet.x - pet.target.x, pet.y - pet.target.y) <= host.pickupRadius / 4) {
    pet.cargo = pet.target;
    pet.target = undefined;
    pet.cargo.petCarried = true;
    pet.cargo.x = pet.x;
    pet.cargo.y = pet.y;
  }
}

/** 將可移動位置提供給場景與插值器。 */
export function battlePetView(pet: RuntimeBattlePet): BattlePetState {
  return {
    id: pet.id, x: pet.x, y: pet.y, facingX: pet.facingX, facingY: pet.facingY,
    moving: pet.moving, action: pet.cargo ? 'return' : pet.target ? 'seek' : 'follow',
  };
}
