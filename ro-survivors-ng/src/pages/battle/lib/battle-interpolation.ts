import { CELL_SIZE } from '@shared/lib/world-renderer';
import type { BattleMonsterState, BattleState } from '../model/battle-state';
import type { CastleSceneFrame } from '../model/story/castle-elite-fight';

type Point = { readonly x: number; readonly y: number };
type Positioned = Point & { readonly id: number };

const SNAP_DISTANCE_SQUARED = (CELL_SIZE * 2) ** 2;

function mix(from: number, to: number, alpha: number): number {
  return from + (to - from) * alpha;
}

function canBlend(previous: Point, current: Point): boolean {
  return (current.x - previous.x) ** 2 + (current.y - previous.y) ** 2 <= SNAP_DISTANCE_SQUARED;
}

function position<T extends Point>(previous: Point | undefined, current: T, alpha: number): T {
  if (!previous || !canBlend(previous, current) || (previous.x === current.x && previous.y === current.y)) return current;
  return { ...current, x: mix(previous.x, current.x, alpha), y: mix(previous.y, current.y, alpha) };
}

function indexPositions<T extends Positioned>(items: readonly T[]): Map<number, T> {
  return new Map(items.map((item) => [item.id, item]));
}

function positions<T extends Positioned>(previous: ReadonlyMap<number, Point>, current: readonly T[], alpha: number): readonly T[] {
  if (!previous.size || !current.length) return current;
  return current.map((item) => position(previous.get(item.id), item, alpha));
}

function animationAge(previous: number | undefined, current: number | undefined, alpha: number): number | undefined {
  return previous !== undefined && current !== undefined && current >= previous
    ? mix(previous, current, alpha) : current;
}

/** 在連續影格內插值相同動作的年齡，切換動作時使用新時間。 */
function monsterPose(previous: BattleMonsterState | undefined, current: BattleMonsterState, alpha: number): BattleMonsterState {
  if (!previous || !canBlend(previous, current)) return current;
  const placed = position(previous, current, alpha);
  const bossElevation = current.bossElevation === undefined && previous.bossElevation === undefined
    ? undefined : mix(previous.bossElevation ?? 0, current.bossElevation ?? 0, alpha);
  const bossAttackAnimMs = animationAge(previous.bossAttackAnimMs, current.bossAttackAnimMs, alpha);
  const rangedAttackAnimMs = animationAge(previous.rangedAttackAnimMs, current.rangedAttackAnimMs, alpha);
  const meleeAttackAnimMs = animationAge(previous.meleeAttackAnimMs, current.meleeAttackAnimMs, alpha);
  const hurtAnimMs = animationAge(previous.hurtAnimMs, current.hurtAnimMs, alpha);
  if (bossElevation === current.bossElevation && bossAttackAnimMs === current.bossAttackAnimMs
    && rangedAttackAnimMs === current.rangedAttackAnimMs && meleeAttackAnimMs === current.meleeAttackAnimMs
    && hurtAnimMs === current.hurtAnimMs) return placed;
  return { ...placed, bossElevation, bossAttackAnimMs, rangedAttackAnimMs, meleeAttackAnimMs, hurtAnimMs };
}

/** 渲染以實體 ID 對齊兩次模擬狀態。索引在相同的前一步畫面中重用。 */
export class BattleInterpolation {
  private previous?: BattleState;
  private monsters = new Map<number, BattleMonsterState>();
  private projectiles = new Map<number, Point>();
  private pickups = new Map<number, Point>();
  private zones = new Map<number, Point>();

  /** 對齊前一步位置，讓角色與搬運中的寵物共用同一個插值比例。 */
  sample(previous: BattleState | undefined, current: BattleState, alpha: number): BattleState {
    if (previous !== this.previous) {
      this.previous = previous;
      this.monsters = indexPositions(previous?.monsters ?? []);
      this.projectiles = indexPositions(previous?.projectiles ?? []);
      this.pickups = indexPositions(previous?.pickups ?? []);
      this.zones = indexPositions(previous?.zones ?? []);
    }
    if (!previous || previous === current || alpha >= 1 || previous.wave.mapId !== current.wave.mapId
      || previous.endless?.floorsNext !== current.endless?.floorsNext) return current;
    return {
      ...current,
      player: position(previous.player, current.player, alpha),
      ...(current.pet && { pet: position(
        previous.pet?.id === current.pet.id ? previous.pet : undefined, current.pet, alpha,
      ) }),
      storyActor: current.storyActor && monsterPose(
        previous.storyActor?.id === current.storyActor.id ? previous.storyActor : undefined, current.storyActor, alpha,
      ),
      monsters: current.monsters.map((item) => monsterPose(this.monsters.get(item.id), item, alpha)),
      projectiles: positions(this.projectiles, current.projectiles, alpha),
      pickups: positions(this.pickups, current.pickups, alpha),
      zones: positions(this.zones, current.zones, alpha),
    };
  }
}

/** 劇情的鏡頭剪接直接落在新鏡位。 */
export function interpolateCastle(
  previous: CastleSceneFrame | undefined, current: CastleSceneFrame | undefined, alpha: number,
): CastleSceneFrame | undefined {
  if (!previous || !current || alpha >= 1) return current;
  const pastCamera = previous.camera;
  const camera = current.camera;
  const blendCamera = pastCamera && camera && canBlend(pastCamera.eye, camera.eye)
    && canBlend(pastCamera.target, camera.target);
  return {
    actors: current.actors.map((actor) => {
      const past = previous.actors.find((entry) => entry.id === actor.id);
      const placed = position(past, actor, alpha);
      return past?.action === actor.action ? { ...placed, actionMs: mix(past.actionMs, actor.actionMs, alpha) } : placed;
    }),
    player: current.player && position(previous.player, current.player, alpha),
    camera: blendCamera ? {
      eye: position(pastCamera.eye, camera.eye, alpha),
      target: position(pastCamera.target, camera.target, alpha),
      height: mix(pastCamera.height, camera.height, alpha),
      fov: mix(pastCamera.fov, camera.fov, alpha),
    } : camera,
  };
}
