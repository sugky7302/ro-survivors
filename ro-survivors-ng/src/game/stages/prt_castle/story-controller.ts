import type { RunSnapshotV1 } from '../../saves/run-session/run-snapshot';
import type { BattleEvent } from '../../events/battle-event';
import { CELL_SIZE, distance, storyPoint, type StoryPoint } from '../../story/story-data';
import type { StoryFrame } from '../../presentation/story-frame';
import { buildStoryObjective } from '../../story/story-quest.rules';
import { StoryController, type StoryCommand, type StoryMap, type StoryRestoreState } from '../../story/story-runtime';
import { CastleEliteFight } from './castle-elite-fight';
import { CASTLE_OUTSIDE, CASTLE_QUEST_KEYS, CASTLE_SCENES } from './story-data';

/** 依序表示婚禮、防守首領前及結尾的對話段落。 */
type Scene = keyof typeof CASTLE_SCENES;
const Phase = {
  Defend: 'defend',
  Orc: 'orc',
  Finished: 'finished',
} as const;

/** 追蹤守城、實戰與通關的狀態。 */
type Phase = (typeof Phase)[keyof typeof Phase];

const CASTLE_DEFEND_MS = 90_000;
const HIGH_ORC_WINDUP_MS = 300;
const HIGH_ORC_RECOVERY_MS = 500;
const HIGH_ORC_FALL_MS = 1300;
const ELITE_ARENA = { x: 70.5 * CELL_SIZE / 2, y: 40.5 * CELL_SIZE / 2 };

/** 管理王城婚禮、防守、精銳演出與 High Orc 實戰交接。 */
export class CastleStoryController extends StoryController {
  private phase: Phase = Phase.Defend;
  private scene: Scene | null = 'castleIntro';
  private line = 0;
  private highOrcCueMs?: number;
  private eliteFight?: CastleEliteFight;
  private highOrcFall?: { readonly point: StoryPoint; elapsedMs: number };
  private readonly cinematicEvents: BattleEvent[] = [];
  private lastWarp = Number.NEGATIVE_INFINITY;
  private remainingMs = CASTLE_DEFEND_MS;

  /** 以城門外的可走點作為婚禮演出前的起點。 */
  constructor(map: StoryMap, walkable: (x: number, y: number) => boolean, private readonly awaken = false) {
    super(map, walkable, CASTLE_OUTSIDE);
  }

  /** 回傳等待玩家確認的王城對話。 */
  override get dialogue(): readonly [string, string] | undefined {
    if (this.eliteFight) return this.eliteFight.dialogue;
    return this.scene && !this.playingCutscene ? CASTLE_SCENES[this.scene][this.line] : undefined;
  }

  /** 確認畫布宿主是否要暫停戰鬥時鐘。 */
  override get playingCutscene(): boolean {
    return this.highOrcCueMs !== undefined || this.eliteFight !== undefined || this.highOrcFall !== undefined;
  }

  /** 取得過場演員或倒地首領的畫面。 */
  override get frame(): StoryFrame | undefined {
    if (this.eliteFight) return this.eliteFight.frame;
    if (this.highOrcFall) {
      const { point, elapsedMs } = this.highOrcFall;
      return { actors: [{
        ...point, id: 'fallen-high-orc', kind: 'high_orc', action: 'die', actionMs: elapsedMs, facingX: 1, facingY: 0,
      }] };
    }
    return undefined;
  }

  /** 依原順序交付這一步的過場事件。 */
  override drainCinematicEvents(): readonly BattleEvent[] {
    return this.cinematicEvents.splice(0);
  }

  /** 確認救援後的結尾對話已結束。 */
  override get finished(): boolean {
    return this.phase === Phase.Finished && !this.scene;
  }

  /** 投影城堡防守倒數或首領目標。 */
  override objective() {
    return { ...buildStoryObjective(CASTLE_QUEST_KEYS[this.phase], 0, this.remainingMs, 0, 0), target: undefined };
  }

  /** 王城靠對話和定時指令推進，沒有區域機關。 */
  override targets(): readonly StoryPoint[] { return []; }

  /** 對話結束後才顯示可用傳送點。 */
  override warpTargets(): readonly StoryPoint[] {
    if (this.scene || this.playingCutscene) return [];
    return this.map.warps?.flatMap(({ from }, index) => this.warpOpen(index) ? [storyPoint(from)] : []) ?? [];
  }

  /** 確認王城對話，必要時送出獸人演出指令。 */
  override advance(player: StoryPoint): StoryCommand | undefined {
    if (this.eliteFight) {
      this.eliteFight.advanceDialogue();
      return;
    }
    if (!this.scene || this.playingCutscene) return;
    if (++this.line < CASTLE_SCENES[this.scene].length) {
      if (this.scene === 'awakening') return { type: 'awaken' };
      if (this.scene === 'castleBoss' && this.line === 1) {
        this.highOrcCueMs = 0;
        return {
          type: 'high-orc-cue', phase: 'windup',
          point: this.safePoint({ x: player.x - 1.2 * CELL_SIZE, y: player.y + 3.8 * CELL_SIZE }),
        };
      }
      // 婚禮揭露身分與打向國王都沿用既有的頭目演出指令。
      if (this.scene === 'castleIntro' && (this.line === 2 || this.line === 3)) return this.boss('orc_hero', player);
      return;
    }
    const scene = this.scene;
    this.scene = null;
    if (scene === 'castleIntro') return { type: 'warp', point: this.safePoint(storyPoint(this.map.start)) };
    if (scene === 'castleBoss') {
      this.eliteFight = new CastleEliteFight(
        this.safePoint(ELITE_ARENA), (point) => this.safePoint(point), (event) => this.cinematicEvents.push(event),
      );
      return;
    }
    if (scene === 'castleEnd' && this.awaken) {
      this.open('awakening', Phase.Finished);
      return;
    }
    if (this.finished) return { type: 'complete' };
    return undefined;
  }

  /** 分別以過場時鐘與戰鬥時鐘推進各段遭遇。 */
  override tick(player: StoryPoint, elapsedMs: number, dtMs: number): StoryCommand | undefined {
    if (this.eliteFight) {
      if (!this.eliteFight.tick(dtMs)) return;
      this.eliteFight = undefined;
      return this.boss('high_orc', player);
    }
    if (this.highOrcFall) {
      this.highOrcFall.elapsedMs += dtMs;
      if (this.highOrcFall.elapsedMs >= HIGH_ORC_FALL_MS) {
        this.highOrcFall = undefined;
        this.open('castleEnd', 'finished');
      }
      return;
    }
    if (this.highOrcCueMs !== undefined) {
      const previous = this.highOrcCueMs;
      const now = previous + dtMs;
      this.highOrcCueMs = now >= HIGH_ORC_WINDUP_MS + HIGH_ORC_RECOVERY_MS ? undefined : now;
      if (previous < HIGH_ORC_WINDUP_MS && now >= HIGH_ORC_WINDUP_MS) {
        return { type: 'high-orc-cue', phase: 'impact', point: { x: player.x, y: player.y - 30 } };
      }
      return;
    }
    if (this.scene) return;
    if (this.phase === Phase.Defend) {
      this.remainingMs = Math.max(0, CASTLE_DEFEND_MS - elapsedMs);
      if (this.remainingMs === 0) this.open('castleBoss', 'orc');
    }
    if (this.scene || elapsedMs - this.lastWarp < 650) return;
    const warp = this.map.warps?.find(({ from }, index) =>
      this.warpOpen(index) && distance(player, storyPoint(from)) < 1.55 * 32);
    if (!warp) return;
    this.lastWarp = elapsedMs;
    return { type: 'warp', point: this.safePoint(storyPoint(warp.to)) };
  }

  /** 實戰首領死亡時，從倒地演出接到結尾對話。 */
  override defeated(id: string, point?: StoryPoint): void {
    if (id === 'high_orc' && point && this.phase === Phase.Orc && !this.playingCutscene) {
      this.highOrcFall = { point, elapsedMs: 0 };
    }
  }

  /** 依現有 v1 戰鬥欄位接續王城。在戰鬥時鐘停止的舊快照，從該段對話重新進入過場。 */
  restore(snapshot: RunSnapshotV1, state: StoryRestoreState): void {
    const elapsedMs = state.wave.elapsedMs;
    this.remainingMs = Math.max(0, CASTLE_DEFEND_MS - elapsedMs);
    if (state.monsters.some(({ defId, hp }) => defId === 'high_orc' && hp > 0)) {
      this.phase = Phase.Orc;
      this.scene = null;
    } else if (snapshot.mvpsKilled?.includes('high_orc') ||
      (state.wave.killsByMonster['high_orc'] ?? 0) > 0) {
      this.open('castleEnd', 'finished');
    } else if (elapsedMs >= CASTLE_DEFEND_MS) {
      this.open('castleBoss', 'orc');
    } else if (elapsedMs > 0 || distance(state.player, this.spawn) > 1) {
      this.scene = null;
    }
  }

  /** 沿用王城對傳送點索引的開放條件。 */
  private warpOpen(index: number): boolean {
    return this.phase !== Phase.Finished && index < 21 && index !== 14;
  }

  /** 切換對話時回到第一句。 */
  private open(scene: Scene, phase: Phase): void {
    this.scene = scene;
    this.line = 0;
    this.phase = phase;
  }
}
