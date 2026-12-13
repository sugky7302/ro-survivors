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
  private chargeMs = 0;
  private guide: StoryPoint;
  private readonly portals: readonly StoryWarp[];

  /** 以沉船入口和碰撞資料定位劇情機關。 */
  constructor(map: StoryMap, walkable: (x: number, y: number) => boolean) {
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

  /** 投影沉船任務及最接近的目標。 */
  override objective(player: StoryPoint) {
    const targets = this.targets();
    const nearest = [...targets].sort((a, b) => distance(player, a) - distance(player, b))[0];
    return {
      ...buildStoryObjective(SUNKEN_QUEST_KEYS[this.phase], this.activated.size, 90_000, this.chargeMs, LOCK_CHARGE_MS),
      target: nearest,
    };
  }

  /** 取得目前可用的機關目標。 */
  override targets(): readonly StoryPoint[] {
    switch (this.phase) {
      case Phase.Explore:
      case Phase.Stairs: return [storyPoint(SUNKEN_CELLS.stairs)];
      case Phase.Prison: return [storyPoint(SUNKEN_CELLS.prison)];
      case Phase.Barrier: return [storyPoint(SUNKEN_CELLS.barrier)];
      case Phase.Locks: return this.lockPoints.filter((_, index) => !this.activated.has(index));
      case Phase.Cabin: return [storyPoint(SUNKEN_CELLS.drake)];
      default: return [];
    }
  }

  /** 顯示目前已解鎖的傳送點。 */
  override warpTargets(): readonly StoryPoint[] {
    if (this.scene) return [];
    return this.portals.flatMap(({ from }, i) => this.warpOpen(i) ? [from] : []);
  }

  /** 只將當前解鎖的傳送方向交給點擊尋路。 */
  override get navigationWarps(): readonly StoryWarp[] {
    return this.scene ? [] : this.portals.filter((_, index) => this.warpOpen(index));
  }

  /** 將 Lain 與可見傳送點交給沉船場景渲染。 */
  override get frame(): StoryFrame {
    return {
      portals: this.warpTargets(),
      actors: this.finished ? [] : [{
        ...this.guide, id: 'lain', kind: 'lain', facingX: 0, facingY: 1, action: 'idle', actionMs: 0,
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
    this.updateGuide(player);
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
    this.updateGuide(point);
    return { type: 'warp', point };
  }

  /** 在救援時定位 Lain，其他階段讓她留在玩家附近的可走區。 */
  private updateGuide(player: StoryPoint): void {
    if (this.phase === Phase.Prison || this.phase === Phase.Ghost) {
      this.guide = this.safePoint(storyPoint(SUNKEN_CELLS.prison));
    } else if (distance(player, this.guide) > 112) {
      this.guide = this.safePoint({ x: player.x + 56, y: player.y - 32 });
    }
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
    this.chargeMs = 0;
    if (this.activated.size === this.lockPoints.length) this.open('open', 'cabin');
  }

  /** 切換故事階段並從第一句開始顯示新對話。 */
  private open(scene: Scene, phase: Phase): void {
    this.scene = scene;
    this.line = 0;
    this.phase = phase;
  }
}
