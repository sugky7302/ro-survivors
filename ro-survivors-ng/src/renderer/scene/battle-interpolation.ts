import type { Point } from '@engine';
import type { SceneFrame, StoryFrame } from '@game/presentation';
import { CELL_SIZE } from '../terrain/terrain';

/** 渲染名單以單局內的實體編號配對相鄰影格。 */
interface Positioned extends Point {
  readonly id: number;
}

/** 動作重設與頭目升降需要額外比對的唯讀欄位。 */
interface AnimatedMonster extends Positioned {
  readonly bossElevation?: number;
  readonly bossAttackAnimMs?: number;
  readonly rangedAttackAnimMs?: number;
  readonly meleeAttackAnimMs?: number;
  readonly hurtAnimMs?: number;
}

/** 可選圖層不必出現在最小畫面。換地圖或樓層時不得沿用前一個位置。 */
interface InterpolationFrame extends SceneFrame {
  readonly wave: SceneFrame['wave'] & { readonly mapId?: string };
  readonly endless?: { readonly floorsNext: number | null };
  readonly pet?: Point & { readonly id: string };
  readonly storyActor?: AnimatedMonster;
  readonly monsters: readonly (SceneFrame['monsters'][number] & AnimatedMonster)[];
  readonly projectiles?: readonly Positioned[];
  readonly pickups?: readonly Positioned[];
  readonly zones?: readonly Positioned[];
}

const SNAP_DISTANCE_SQUARED = (CELL_SIZE * 2) ** 2;

/** 依幀間比例計算純量的呈現值。 */
function mix(from: number, to: number, alpha: number): number {
  return from + (to - from) * alpha;
}

/** 限制連續移動的距離，跨越兩格以上時直接切換位置。 */
function canBlend(previous: Point, current: Point): boolean {
  return (current.x - previous.x) ** 2 + (current.y - previous.y) ** 2 <= SNAP_DISTANCE_SQUARED;
}

/** 只在短距離移動時建立過場位置副本。 */
function position<T extends Point>(previous: Point | undefined, current: T, alpha: number): T {
  if (!previous || !canBlend(previous, current) || (previous.x === current.x && previous.y === current.y)) return current;
  return { ...current, x: mix(previous.x, current.x, alpha), y: mix(previous.y, current.y, alpha) };
}

/** 讓呈現層覆寫插值欄位，模擬狀態本身維持唯讀。 */
type Mutable<T> = { -readonly [K in keyof T]: T[K] };

/** 重用同一份模擬狀態的淺層副本。切換來源時帶入新欄位並去掉已移除的欄位。 */
class RenderCopy<T extends object> {
  private source?: T;
  private view?: Mutable<T>;

  /** 取得呈現層可寫的副本。呼叫端只覆寫原本就需要插值的欄位。 */
  of(source: T): Mutable<T> {
    if (source !== this.source) {
      this.source = source;
      this.view = Object.assign({}, source);
    }
    return this.view!;
  }
}

/** 對於未移動或瞬移的物件，直接使用模擬狀態。 */
function samplePosition<T extends Point>(
  copy: RenderCopy<T>, previous: Point | undefined, current: T, alpha: number,
): T {
  if (!previous || !canBlend(previous, current) || (previous.x === current.x && previous.y === current.y)) return current;
  const view = copy.of(current);
  view.x = mix(previous.x, current.x, alpha);
  view.y = mix(previous.y, current.y, alpha);
  return view;
}

/** 動作重設或結束時採用新時間。 */
function animationAge(previous: number | undefined, current: number | undefined, alpha: number): number | undefined {
  return previous !== undefined && current !== undefined && current >= previous
    ? mix(previous, current, alpha) : current;
}

/** 合併位置及動畫年齡，讓一隻怪物在同幀只需一份呈現副本。 */
function sampleMonster<T extends AnimatedMonster>(
  copy: RenderCopy<T>, previous: T | undefined, current: T, alpha: number,
): T {
  if (!previous || !canBlend(previous, current)) return current;
  const x = mix(previous.x, current.x, alpha);
  const y = mix(previous.y, current.y, alpha);
  const bossElevation = current.bossElevation === undefined && previous.bossElevation === undefined
    ? undefined : mix(previous.bossElevation ?? 0, current.bossElevation ?? 0, alpha);
  const bossAttackAnimMs = animationAge(previous.bossAttackAnimMs, current.bossAttackAnimMs, alpha);
  const rangedAttackAnimMs = animationAge(previous.rangedAttackAnimMs, current.rangedAttackAnimMs, alpha);
  const meleeAttackAnimMs = animationAge(previous.meleeAttackAnimMs, current.meleeAttackAnimMs, alpha);
  const hurtAnimMs = animationAge(previous.hurtAnimMs, current.hurtAnimMs, alpha);
  const animated = bossElevation !== current.bossElevation || bossAttackAnimMs !== current.bossAttackAnimMs
    || rangedAttackAnimMs !== current.rangedAttackAnimMs || meleeAttackAnimMs !== current.meleeAttackAnimMs
    || hurtAnimMs !== current.hurtAnimMs;
  if (!animated && x === current.x && y === current.y) return current;

  const view = copy.of(current);
  view.x = x;
  view.y = y;
  view.bossElevation = bossElevation;
  view.bossAttackAnimMs = bossAttackAnimMs;
  view.rangedAttackAnimMs = rangedAttackAnimMs;
  view.meleeAttackAnimMs = meleeAttackAnimMs;
  view.hurtAnimMs = hurtAnimMs;
  return view;
}

/** 渲染名單依 ID 對齊前一步。各畫面緩衝區保有自己的呈現副本。 */
class RenderList<T extends Positioned> {
  private readonly copies: Array<RenderCopy<T>> = [];
  private readonly displayed: T[] = [];

  /** 順序及成員由當前模擬狀態決定。 */
  sample(
    previous: ReadonlyMap<number, T>,
    current: readonly T[],
    alpha: number,
    project: (copy: RenderCopy<T>, previous: T | undefined, current: T, alpha: number) => T,
  ): readonly T[] {
    const { copies, displayed } = this;
    copies.length = displayed.length = current.length;
    if (!previous.size || !current.length) return current;
    for (let index = 0; index < current.length; index++) {
      const item = current[index]!;
      const copy = copies[index] ??= new RenderCopy();
      displayed[index] = project(copy, previous.get(item.id), item, alpha);
    }
    return displayed;
  }
}

/** 每份前一步名單只建立一次 ID 索引。未更換的名單可直接重用。 */
class PositionIndex<T extends Positioned> {
  private source?: readonly T[];
  private readonly entries = new Map<number, T>();

  /** 更新既有 Map，避免為每隻實體建立一組鍵值陣列。 */
  of(source: readonly T[]): ReadonlyMap<number, T> {
    if (source !== this.source) {
      this.source = source;
      this.entries.clear();
      for (const item of source) this.entries.set(item.id, item);
    }
    return this.entries;
  }
}

/** 保存一次同步繪製需要的淺層狀態。 */
class RenderFrame {
  readonly state = new RenderCopy<InterpolationFrame>();
  readonly player = new RenderCopy<InterpolationFrame['player']>();
  readonly pet = new RenderCopy<NonNullable<InterpolationFrame['pet']>>();
  readonly storyActor = new RenderCopy<AnimatedMonster>();
  readonly monsters = new RenderList<InterpolationFrame['monsters'][number]>();
  readonly projectiles = new RenderList<Positioned>();
  readonly pickups = new RenderList<Positioned>();
  readonly zones = new RenderList<Positioned>();
}

/** 只在呈現層對齊兩次模擬狀態，保留上一個畫面供死亡受擊特效使用。 */
export class BattleInterpolation {
  private readonly monsters = new PositionIndex<InterpolationFrame['monsters'][number]>();
  private readonly projectiles = new PositionIndex<Positioned>();
  private readonly pickups = new PositionIndex<Positioned>();
  private readonly zones = new PositionIndex<Positioned>();
  private next = new RenderFrame();
  private last = new RenderFrame();

  /**
   * 對齊前一步位置及怪物的動畫年齡。回傳畫面保證可用到下一次 sample
   * 結束，之後可能重用。呼叫端只應將它用於同步繪製。
   */
  sample<State extends InterpolationFrame>(previous: InterpolationFrame | undefined, current: State, alpha: number): State {
    if (!previous || previous === current || alpha >= 1 || previous.wave.mapId !== current.wave.mapId
      || previous.endless?.floorsNext !== current.endless?.floorsNext) return current;
    const frame = this.next;
    this.next = this.last;
    this.last = frame;

    const view = frame.state.of(current);
    view.player = samplePosition(frame.player, previous.player, current.player, alpha);
    const pet = current.pet;
    if (pet) view.pet = samplePosition(frame.pet, previous.pet?.id === pet.id ? previous.pet : undefined, pet, alpha);
    const actor = current.storyActor;
    if (actor) {
      view.storyActor = sampleMonster(
        frame.storyActor, previous.storyActor?.id === actor.id ? previous.storyActor : undefined, actor, alpha,
      );
    }
    view.monsters = frame.monsters.sample(this.monsters.of(previous.monsters), current.monsters, alpha, sampleMonster);
    if (current.projectiles) {
      view.projectiles = frame.projectiles.sample(
        this.projectiles.of(previous.projectiles ?? []), current.projectiles, alpha, samplePosition,
      );
    }
    if (current.pickups) {
      view.pickups = frame.pickups.sample(this.pickups.of(previous.pickups ?? []), current.pickups, alpha, samplePosition);
    }
    if (current.zones) {
      view.zones = frame.zones.sample(this.zones.of(previous.zones ?? []), current.zones, alpha, samplePosition);
    }
    // 副本保留來源的附加欄位，只有已存在的座標和動畫欄位會被覆寫。
    return view as State;
  }
}

/** 劇情的鏡頭剪接直接落在新鏡位。 */
export function interpolateStoryFrame(
  previous: StoryFrame | undefined, current: StoryFrame | undefined, alpha: number,
): StoryFrame | undefined {
  if (!previous || !current || alpha >= 1) return current;
  const pastCamera = previous.camera;
  const camera = current.camera;
  const blendCamera = pastCamera && camera && canBlend(pastCamera.eye, camera.eye)
    && canBlend(pastCamera.target, camera.target);
  return {
    ...current,
    portals: current.portals,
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
