import { lineClear, pathTo, type WalkGrid } from '@engine';
import type { StoryFrame } from '../../presentation/story-frame';
import { storyPoint, type StoryPoint } from '../../story/story-data';
import { buildStoryObjective } from '../../story/story-quest.rules';
import { StoryController, type StoryCommand, type StoryMap } from '../../story/story-runtime';
import { RescuePhase, type RescueRoute } from './rescue-route';

const gateRadius = 106;
const limitMs = 180_000;

/** 依世界座標判斷觸發距離，不以玩家位置代替公主抵達判定。 */
function distance(a: StoryPoint, b: StoryPoint): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** 控制古城囚車、護送、決鬥與王座廳尾聲。戰鬥與護送都由單局時鐘驅動。 */
export class GlastRescueController extends StoryController {
  private phase: RescuePhase = RescuePhase.Briefing;
  private readonly prison: StoryPoint;
  private readonly gate: StoryPoint;
  private princess: StoryPoint;
  private elapsed = 0;
  private freeing = 0;
  private deadline = 0;
  private nextPath = 0;
  private path: readonly StoryPoint[] = [];
  private facing = { x: 0, y: 1 };

  /** 以教堂墓地的半格座標定位。沒有網格的測試場地仍須使用碰撞回呼。 */
  constructor(map: StoryMap, private readonly canWalk: (x: number, y: number) => boolean,
    private readonly grid?: WalkGrid | null) {
    super(map, canWalk, [150.5, 272.5]);
    this.prison = storyPoint([147.5, 80.5]);
    this.princess = this.prison;
    this.gate = this.safePoint(storyPoint([147.75, 275.875]));
  }

  /** 只序列化目前階段必需的狀態，不保留場景物件。 */
  override get rescueRoute(): RescueRoute | undefined {
    const phase = this.phase;
    if (phase === RescuePhase.Done) return;
    if (phase === RescuePhase.Freeing) return { phase, progressMs: this.freeing };
    if (phase === RescuePhase.Escort) return { phase, princess: { ...this.princess }, deadlineMs: this.deadline };
    if (phase === RescuePhase.Duel) return { phase, deadlineMs: this.deadline };
    return { phase };
  }

  /** 還原已驗證的路線。決鬥中的首領由戰鬥快照建立，不重發生成指令。 */
  restore(route: RescueRoute, elapsedMs: number): void {
    this.phase = route.phase;
    this.elapsed = elapsedMs;
    if ('deadlineMs' in route) this.deadline = route.deadlineMs;
    if (route.phase === RescuePhase.Freeing) this.openDoor(route.progressMs);
    if (route.phase === RescuePhase.Escort) {
      this.freeing = 1000;
      this.princess = this.safePoint(route.princess);
    }
    if (route.phase === RescuePhase.Gate) {
      this.freeing = 1000;
      this.princess = this.gate;
    }
  }

  /** 對話期間由宿主暫停單局，不重設護送時間。 */
  override get dialogue(): readonly [string, string] | undefined {
    if (this.phase === RescuePhase.Briefing) return ['stage.glastRescue.place', 'stage.glastRescue.intro'];
    if (this.phase === RescuePhase.Gate) return ['monster.darkLord.name', 'stage.glastRescue.warning'];
    if (this.phase === RescuePhase.Throne) return ['stage.glastRescue.princess', 'stage.glastRescue.ending'];
    return undefined;
  }

  /** 結尾對話確認後才可寫入救援完成紀錄。 */
  override get finished(): boolean { return this.phase === RescuePhase.Done; }

  /** 開門與下車演出不消耗護送時間。 */
  override get playingCutscene(): boolean { return this.phase === RescuePhase.Freeing; }

  /** 將開門進度、護送範圍及公主姿態交給場景，決鬥時撤走護送隊伍。 */
  override get frame(): StoryFrame {
    if (this.phase === RescuePhase.Duel || this.finished) return { actors: [] };
    const throne = this.phase === RescuePhase.Throne;
    const escort = this.phase === RescuePhase.Escort;
    const at = throne ? this.gate : this.princess;
    const focus = throne || this.phase === RescuePhase.Freeing || this.phase === RescuePhase.Gate;
    return {
      actors: [{ id: 'princess', kind: 'npc_princess', ...at, facingX: this.facing.x, facingY: this.facing.y,
        action: 'idle', actionMs: this.elapsed + this.freeing }],
      ...(throne ? { throne: true, player: { x: at.x, y: at.y + 110 } }
        : { wagon: { ...this.prison, open: Math.min(1, this.freeing / 500) } }),
      ...(escort && { escortGate: { ...this.gate, radius: gateRadius } }),
      ...(focus && { camera: { eye: { x: at.x + 250, y: at.y + 300 }, target: at, height: 235, fov: 44 } }),
    };
  }

  /** 提供任務框與指引線共用的目的地。 */
  override objective(_player: StoryPoint) {
    const escort = this.phase === RescuePhase.Escort;
    const duel = this.phase === RescuePhase.Duel;
    if (this.phase === RescuePhase.Throne) return buildStoryObjective('stage.glastRescue.throne', 0, 0, 0, 0);
    const key = escort ? 'stage.glastRescue.escort' : duel ? 'stage.glastRescue.duel' : 'stage.glastRescue.wagon';
    return { ...buildStoryObjective(key, 0, Math.max(0, this.deadline - this.elapsed), 0, 0), target: this.targets()[0] };
  }

  /** 只在搜尋與護送時標示任務位置。 */
  override targets(): readonly StoryPoint[] {
    if (this.phase === RescuePhase.Wagon) return [this.prison];
    return this.phase === RescuePhase.Escort ? [this.gate] : [];
  }

  /** 墓地沒有可通行的場內傳送門。 */
  override warpTargets(): readonly StoryPoint[] { return []; }

  /** 只接受目前對話對應的轉場，重複點擊不會生成第二名首領。 */
  override advance(): StoryCommand | undefined {
    if (this.phase === RescuePhase.Briefing) {
      this.phase = RescuePhase.Wagon;
      return { type: 'warp', point: this.safePoint(storyPoint([150.5, 89.5])) };
    } else if (this.phase === RescuePhase.Gate) {
      this.phase = RescuePhase.Duel;
      this.deadline = this.elapsed + limitMs;
      return { type: 'boss', id: 'dark_lord', point: this.safePoint(storyPoint([150.5, 242.5])) };
    } else if (this.phase === RescuePhase.Throne) {
      this.phase = RescuePhase.Done;
      return { type: 'complete' };
    }
    return undefined;
  }

  /** 先轉開車門，再讓公主走下車。快照可在任一幀接續。 */
  private openDoor(progress: number): void {
    this.freeing = Math.min(1000, progress);
    this.princess = { x: this.prison.x, y: this.prison.y + 68 * Math.max(0, this.freeing - 500) / 500 };
  }

  /** 每 200 毫秒重新尋路。玩家抵達光圈時改跟隨圓心，避免公主停在圈外。 */
  private follow(player: StoryPoint, dtMs: number): void {
    const inside = distance(player, this.gate) <= gateRadius;
    const goal = inside ? this.gate : player;
    const p = this.princess;
    const grid = this.grid;
    const direct = !grid || lineClear(grid, p.x, p.y, goal.x, goal.y);
    if (direct) {
      this.path = [];
      this.nextPath = 0;
    } else if (this.elapsed >= this.nextPath) {
      this.path = pathTo(grid, p.x, p.y, goal.x, goal.y) ?? [];
      this.nextPath = this.elapsed + 200;
    }
    // 已走過的轉角必須移除，否則走遠後會重新選回舊節點。
    while (!direct && this.path.length && distance(this.path[0], p) < 7) this.path = this.path.slice(1);
    const next = direct ? goal : this.path[0];
    if (!next) return;
    const range = distance(next, p);
    const step = Math.min(range - (direct && !inside ? 70 : 0), dtMs * 0.075);
    if (step <= 0) return;
    this.facing = { x: (next.x - p.x) / range, y: (next.y - p.y) / range };
    const x = p.x + this.facing.x * step;
    const y = p.y + this.facing.y * step;
    if (this.canWalk(x, y)) this.princess = { x, y };
  }

  /** 每步檢查囚車距離與護送進度。逾時由單局統一判負。 */
  override tick(player: StoryPoint, elapsedMs: number, dtMs: number): StoryCommand | undefined {
    this.elapsed = elapsedMs;
    if (this.phase === RescuePhase.Wagon && distance(player, this.prison) <= 100) this.phase = RescuePhase.Freeing;
    else if (this.phase === RescuePhase.Freeing) {
      this.openDoor(this.freeing + dtMs);
      if (this.freeing >= 1000) {
        this.princess = this.safePoint(this.princess);
        this.phase = RescuePhase.Escort;
        this.deadline = elapsedMs + limitMs;
      }
    } else if (this.phase === RescuePhase.Escort && elapsedMs < this.deadline) {
      this.follow(player, dtMs);
      if (distance(this.princess, this.gate) <= gateRadius) {
        this.phase = RescuePhase.Gate;
        return { type: 'warp', point: this.safePoint(storyPoint([149.5, 249.5])) };
      }
    }
    return undefined;
  }

  /** 只有救援決鬥中的黑暗之王可以啟動王座廳尾聲。 */
  override defeated(id: string): void {
    if (this.phase === RescuePhase.Duel && id === 'dark_lord') this.phase = RescuePhase.Throne;
  }
}
