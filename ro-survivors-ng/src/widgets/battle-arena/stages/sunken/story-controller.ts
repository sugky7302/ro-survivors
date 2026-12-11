import { buildStoryObjective } from '../../model/story/story-quest.rules';
import { StoryController, type StoryCommand, type StoryMap } from '../../model/story/story-runtime';
import { distance, storyPoint, type StoryPoint } from '../../model/story/story-data';
import { LOCK_CELLS, LOCK_CHARGE_MS, LOCK_RADIUS, SCENES, SUNKEN_CELLS, SUNKEN_QUEST_KEYS } from './story-data';

/** 沉船腳本定義的對話段落。 */
type Scene = keyof typeof SCENES;
/** 依任務進度控制機關、傳送與首領。 */
type Phase = 'explore' | 'prison' | 'ghost' | 'stairs' | 'barrier' | 'locks' | 'cabin' | 'drake' | 'finished';

/** 執行沉船的救援、屏障及首領遭遇。 */
export class SunkenStoryController extends StoryController {
  private phase: Phase = 'explore';
  private scene: Scene | null = 'shipIntro';
  private line = 0;
  private lastWarp = Number.NEGATIVE_INFINITY;
  private readonly lockPoints: readonly StoryPoint[];
  private readonly activated = new Set<number>();
  private charging = -1;
  private chargeMs = 0;

  /** 以沉船入口和碰撞資料定位劇情機關。 */
  constructor(map: StoryMap, walkable: (x: number, y: number) => boolean) {
    super(map, walkable, SUNKEN_CELLS.island);
    this.lockPoints = LOCK_CELLS.map((cell) => this.safePoint(storyPoint(cell)));
  }

  /** 取得目前的沉船對話。 */
  override get dialogue(): readonly [string, string] | undefined {
    return this.scene ? SCENES[this.scene][this.line] : undefined;
  }

  /** 確認沉船結尾已關閉。 */
  override get finished(): boolean {
    return this.phase === 'finished' && !this.scene;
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
      case 'explore':
      case 'stairs': return [storyPoint(SUNKEN_CELLS.stairs)];
      case 'prison': return [storyPoint(SUNKEN_CELLS.prison)];
      case 'barrier': return [storyPoint(SUNKEN_CELLS.barrier)];
      case 'locks': return this.lockPoints.filter((_, index) => !this.activated.has(index));
      case 'cabin': return [storyPoint(SUNKEN_CELLS.drake)];
      default: return [];
    }
  }

  /** 顯示目前已解鎖的傳送點。 */
  override warpTargets(): readonly StoryPoint[] {
    if (this.scene) return [];
    return this.map.warps?.flatMap(({ from }, i) => this.warpOpen(i) ? [storyPoint(from)] : []) ?? [];
  }

  /** 確認對話並送出必要的傳送或首領指令。 */
  override advance(player: StoryPoint): StoryCommand | undefined {
    if (!this.scene || ++this.line < SCENES[this.scene].length) return;
    const scene = this.scene;
    this.scene = null;
    if (scene === 'shipIntro') return { type: 'warp', point: this.safePoint(storyPoint(SUNKEN_CELLS.entrance)) };
    if (scene === 'ghost') return this.boss('ghostring', player);
    if (scene === 'drake') return this.boss('drake', player);
    if (this.finished) return { type: 'complete' };
    return undefined;
  }

  /** 推進沉船機關與傳送冷卻。 */
  override tick(player: StoryPoint, elapsedMs: number, dtMs: number): StoryCommand | undefined {
    if (this.scene) return;
    switch (this.phase) {
      case 'explore':
        if (distance(player, storyPoint(SUNKEN_CELLS.stairs)) <= 12 * 32) this.open('kidnap', 'prison');
        break;
      case 'prison':
        if (distance(player, storyPoint(SUNKEN_CELLS.prison)) <= 5 * 32) this.open('ghost', 'ghost');
        break;
      case 'barrier':
        if (distance(player, storyPoint(SUNKEN_CELLS.barrier)) <= 5 * 32) this.open('barrier', 'locks');
        break;
      case 'locks': this.charge(player, dtMs); break;
      case 'cabin':
        if (distance(player, storyPoint(SUNKEN_CELLS.drake)) <= 5 * 32) this.open('drake', 'drake');
        break;
    }
    if (this.scene || elapsedMs - this.lastWarp < 650) return;
    const warp = this.map.warps?.find(({ from }, index) =>
      this.warpOpen(index) && distance(player, storyPoint(from)) < 1.55 * 32);
    if (!warp) return;
    this.lastWarp = elapsedMs;
    if (this.phase === 'stairs' && warp === this.map.warps?.[14]) this.phase = 'barrier';
    return { type: 'warp', point: this.safePoint(storyPoint(warp.to)) };
  }

  /** 依故事階段處理指定首領的擊殺。 */
  override defeated(id: string): void {
    if (id === 'ghostring' && this.phase === 'ghost') this.open('rescue', 'stairs');
    if (id === 'drake' && this.phase === 'drake') this.open('shipEnd', 'finished');
  }

  /** 依探索進度判斷傳送點是否已解鎖。 */
  private warpOpen(index: number): boolean {
    if (this.phase === 'finished') return false;
    const belowDeck = this.phase === 'barrier' || this.phase === 'locks' ||
      this.phase === 'cabin' || this.phase === 'drake';
    if (index === 14) return this.phase === 'stairs' || belowDeck;
    if (index === 21) return belowDeck;
    if (index < 21) return true;
    if (index >= 30) return this.phase === 'cabin' || this.phase === 'drake';
    return this.phase === 'locks' || this.phase === 'cabin' || this.phase === 'drake';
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
