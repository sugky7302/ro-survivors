import { lineClear, pathTo, type WalkGrid } from '@engine';
import { findClickWarp } from '../../runtime/battle-click-move';
import { buildStoryObjective } from '../../story/story-quest.rules';
import { StoryController, type StoryCommand, type StoryMap, type StoryWarp } from '../../story/story-runtime';
import type { StoryFrame } from '../../presentation/story-frame';
import { CELL_SIZE, distance, storyPoint, type StoryPoint } from '../../story/story-data';
import { LOCK_CELLS, LOCK_CHARGE_MS, LOCK_RADIUS, SCENES, SUNKEN_CELLS, SUNKEN_QUEST_KEYS } from './story-data';

/** 沉船腳本定義的對話段落。 */
type Scene = keyof typeof SCENES;
const Phase = {
  Explore: 'explore',
  Prison: 'prison',
  Ghost: 'ghost',
  Stairs: 'stairs',
  Barrier: 'barrier',
  Locks: 'locks',
  Cabin: 'cabin',
  Drake: 'drake',
  Finished: 'finished',
} as const;

/** 依任務進度控制機關、傳送與首領。 */
type Phase = (typeof Phase)[keyof typeof Phase];

/** 執行沉船的救援、屏障及首領遭遇。 */
export class SunkenStoryController extends StoryController {
  private phase: Phase = Phase.Explore;
  private scene: Scene | null = 'shipIntro';
  private line = 0;
  private lastWarp = Number.NEGATIVE_INFINITY;
  private readonly lockPoints: readonly StoryPoint[];
  private readonly activated = new Set<number>();
  private charging = -1;
  private unlockedMechanism?: StoryPoint;
  private chargeMs = 0;
  private guide: StoryPoint;
  private facing = { x: 0, y: 1 };
  private walking = false;
  private actionMs = 0;
  private destination?: StoryPoint;
  private guidePath: StoryPoint[] = [];
  private guidance: readonly StoryPoint[] = [];
  private readonly portals: readonly StoryWarp[];

  /** 以沉船入口和碰撞資料定位劇情機關。 */
  constructor(map: StoryMap, walkable: (x: number, y: number) => boolean, private readonly grid?: WalkGrid | null) {
    super(map, walkable, SUNKEN_CELLS.island);
    this.guide = this.safePoint(storyPoint([471.5, 46.5]));
    this.portals = map.warps?.map(({ from, to }) => ({
      from: this.safePoint(storyPoint(from)),
      to: this.safePoint(storyPoint(to)),
    })) ?? [];
    this.lockPoints = LOCK_CELLS.map((cell) => this.safePoint(storyPoint(cell)));
  }

  /** 取得目前的沉船對話。 */
  override get dialogue(): readonly [string, string] | undefined {
    return this.scene ? SCENES[this.scene][this.line] : undefined;
  }

  /** 確認沉船結尾已關閉。 */
  override get finished(): boolean {
    return this.phase === Phase.Finished && !this.scene;
  }

  /** 優先指向目前艙室的下一個轉角或門口，尚未尋路時才指向任務座標。 */
  override objective(player: StoryPoint) {
    const targets = this.targets();
    const nearest = [...targets].sort((a, b) => distance(player, a) - distance(player, b))[0];
    return {
      ...buildStoryObjective(SUNKEN_QUEST_KEYS[this.phase], this.activated.size, 90_000, this.chargeMs, LOCK_CHARGE_MS),
      target: this.guidance[1] ?? nearest,
    };
  }

  /** 取得目前可用的機關目標。 */
  override targets(): readonly StoryPoint[] {
    switch (this.phase) {
      case Phase.Explore: return [storyPoint(SUNKEN_CELLS.stairs)];
      case Phase.Stairs: return [this.portals[14]?.from ?? storyPoint(SUNKEN_CELLS.stairs)];
      case Phase.Prison: return [storyPoint(SUNKEN_CELLS.prison)];
      case Phase.Barrier: return [storyPoint(SUNKEN_CELLS.barrier)];
      case Phase.Locks: return this.lockPoints.filter((_, index) => !this.activated.has(index));
      case Phase.Cabin: return [storyPoint(SUNKEN_CELLS.drake)];
      default: return [];
    }
  }

  /** 每啟動一座機關即移除該處地面標記。 */
  override get markerRevision(): number { return this.activated.size; }

  /** 顯示目前已解鎖的傳送點。 */
  override warpTargets(): readonly StoryPoint[] {
    if (this.scene) return [];
    return this.portals.flatMap(({ from }, i) => this.warpOpen(i) ? [from] : []);
  }

  /** 只將當前解鎖的傳送方向交給點擊尋路。 */
  override get navigationWarps(): readonly StoryWarp[] {
    return this.scene ? [] : this.portals.filter((_, index) => this.warpOpen(index));
  }

  /** 將引導助手、機關進度與傳送點交給沉船場景渲染。 */
  override get frame(): StoryFrame {
    return {
      portals: this.warpTargets(),
      ...(this.chargeMs > 0 && { mechanism: {
        ...this.lockPoints[this.charging]!, progress: this.chargeMs / LOCK_CHARGE_MS,
      } }),
      ...(this.unlockedMechanism && { unlockedMechanism: this.unlockedMechanism }),
      guidance: this.scene ? [] : this.guidance,
      actors: this.finished ? [] : [{
        ...this.guide, id: 'lain', kind: 'lain', facingX: this.facing.x, facingY: this.facing.y,
        action: this.walking && !this.scene ? 'walk' : 'idle', actionMs: this.actionMs,
      }],
    };
  }

  /** 確認對話並送出必要的傳送或首領指令。 */
  override advance(player: StoryPoint): StoryCommand | undefined {
    if (!this.scene || ++this.line < SCENES[this.scene].length) return;
    const scene = this.scene;
    this.scene = null;
    if (scene === 'shipIntro') {
      this.guide = this.safePoint(storyPoint([71.5, 166]));
      return { type: 'warp', point: this.safePoint(storyPoint(SUNKEN_CELLS.entrance)) };
    }
    if (scene === 'ghost') return this.boss('ghostring', player);
    if (scene === 'drake') return this.boss('drake', player);
    if (this.finished) return { type: 'complete' };
    return undefined;
  }

  /** 推進沉船機關與傳送冷卻。 */
  override tick(player: StoryPoint, elapsedMs: number, dtMs: number): StoryCommand | undefined {
    if (this.scene) return;
    this.updateGuide(player, dtMs);
    switch (this.phase) {
      case Phase.Explore:
        if (distance(player, storyPoint(SUNKEN_CELLS.stairs)) <= 12 * 32) this.open('kidnap', 'prison');
        break;
      case Phase.Prison:
        if (distance(player, storyPoint(SUNKEN_CELLS.prison)) <= 5 * 32) this.open('ghost', 'ghost');
        break;
      case Phase.Barrier:
        if (distance(player, storyPoint(SUNKEN_CELLS.barrier)) <= 5 * 32) this.open('barrier', 'locks');
        break;
      case Phase.Locks: this.charge(player, dtMs); break;
      case Phase.Cabin:
        if (distance(player, storyPoint(SUNKEN_CELLS.drake)) <= 5 * 32) this.open('drake', 'drake');
        break;
    }
    if (this.scene || elapsedMs - this.lastWarp < 650) return;
    const index = this.portals.findIndex(({ from }, i) =>
      this.warpOpen(i) && distance(player, from) < 1.55 * 32);
    const warp = this.portals[index];
    if (!warp) return;
    this.lastWarp = elapsedMs;
    if (this.phase === Phase.Stairs && index === 14) this.phase = Phase.Barrier;
    const point = warp.to;
    this.resetRoute();
    if (this.phase !== Phase.Prison && this.phase !== Phase.Ghost) this.guide = point;
    return { type: 'warp', point };
  }

  /** 換艙、改變任務或完成機關時，捨棄先前艙室的路線。 */
  private resetRoute(): void {
    this.destination = undefined;
    this.guidance = [];
    this.guidePath = [];
    this.walking = false;
    this.actionMs = 0;
  }

  /** 只在目的地改變時搜尋跨艙連線，玩家與引導員各自沿可行走格前進。 */
  private updateGuide(player: StoryPoint, dtMs: number): void {
    const captive = this.phase === Phase.Prison || this.phase === Phase.Ghost;
    if (!this.destination) {
      const target = this.objective(player).target;
      if (!target) return;
      const goal = this.safePoint(target);
      const warp = this.grid && !pathTo(this.grid, player.x, player.y, goal.x, goal.y)
        ? findClickWarp(this.grid, player, goal, this.navigationWarps) : undefined;
      this.destination = warp?.from ?? goal;
      if (!captive) this.guidePath = this.routeFrom(this.guide, this.destination);
    }
    const next = this.guidance[1];
    if (!this.guidance.length || distance(player, this.guidance[0]!) > 24 ||
        (this.guidance.length > 2 && next && distance(player, next) < 10)) {
      this.guidance = [{ x: player.x, y: player.y }, ...this.routeFrom(player, this.destination)];
    }
    if (captive) return;
    const point = this.guidePath[0];
    const gap = distance(player, this.guide);
    const remaining = point ? distance(this.guide, point) : 0;
    // 領先一段距離後回頭等候。玩家超前時仍沿自己的路徑追上。
    const ahead = distance(player, this.destination) > distance(this.guide, this.destination);
    const waiting = ahead && gap >= (this.walking ? 190 : 125);
    const moving = !!point && !waiting && remaining > 0;
    this.actionMs = moving === this.walking ? this.actionMs + dtMs : 0;
    this.walking = moving;
    const aim = moving ? point : player;
    if (distance(this.guide, aim) > 1) this.facing = { x: aim.x - this.guide.x, y: aim.y - this.guide.y };
    if (!point || waiting) return;
    const step = Math.min(remaining, dtMs * (ahead ? 0.19 : 0.27));
    if (step >= remaining) {
      this.guide = point;
      this.guidePath.shift();
    } else {
      this.guide = {
        x: this.guide.x + (point.x - this.guide.x) * step / remaining,
        y: this.guide.y + (point.y - this.guide.y) * step / remaining,
      };
    }
  }

  /** 當兩點有直線視野時省略整張地圖的尋路配置。 */
  private routeFrom(start: StoryPoint, end: StoryPoint): StoryPoint[] {
    if (!this.grid || lineClear(this.grid, start.x, start.y, end.x, end.y)) return [end];
    return [...(pathTo(this.grid, start.x, start.y, end.x, end.y) ?? [])];
  }

  /** 依故事階段處理指定首領的擊殺。 */
  override defeated(id: string): void {
    if (id === 'ghostring' && this.phase === Phase.Ghost) this.open('rescue', 'stairs');
    if (id === 'drake' && this.phase === Phase.Drake) this.open('shipEnd', 'finished');
  }

  /** 依探索進度判斷傳送點是否已解鎖。 */
  private warpOpen(index: number): boolean {
    if (this.phase === Phase.Finished) return false;
    const belowDeck = this.phase === Phase.Barrier || this.phase === Phase.Locks ||
      this.phase === Phase.Cabin || this.phase === Phase.Drake;
    if (index === 14) return this.phase === Phase.Stairs || belowDeck;
    if (index === 21) return belowDeck;
    if (index < 21) return true;
    if (index >= 30) return this.phase === Phase.Cabin || this.phase === Phase.Drake;
    return this.phase === Phase.Locks || this.phase === Phase.Cabin || this.phase === Phase.Drake;
  }

  /** 累加站在未啟動機關上的時間。 */
  private charge(player: StoryPoint, dtMs: number): void {
    const index = this.lockPoints.findIndex((point, i) => !this.activated.has(i) && distance(player, point) <= LOCK_RADIUS);
    if (index !== this.charging) this.chargeMs = 0;
    this.charging = index;
    if (index < 0) return;
    this.chargeMs += dtMs;
    if (this.chargeMs + 0.001 < LOCK_CHARGE_MS) return;
    this.activated.add(index);
    this.unlockedMechanism = this.lockPoints[index];
    this.resetRoute();
    this.chargeMs = 0;
    if (this.activated.size === this.lockPoints.length) this.open('open', 'cabin');
  }

  /** 切換故事階段並從第一句開始顯示新對話。 */
  private open(scene: Scene, phase: Phase): void {
    this.resetRoute();
    if (phase === Phase.Prison) this.guide = this.safePoint(storyPoint(SUNKEN_CELLS.prison));
    this.scene = scene;
    this.line = 0;
    this.phase = phase;
  }
}
