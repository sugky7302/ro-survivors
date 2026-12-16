import { buildStoryObjective } from '../../story/story-quest.rules';
import { distance, storyPoint, type StoryPoint } from '../../story/story-data';
import { StoryController, type StoryCommand, type StoryMap } from '../../story/story-runtime';
import {
  BIOLAB_FIRST_BOSS_MS, BIOLAB_GATE, BIOLAB_GATE_RADIUS, BIOLAB_NEXT_BOSS_MS, BIOLAB_QUEST_KEYS,
  BIOLAB_SCENES, BIOLAB_START, BIOLAB_STORY_BOSSES,
} from './story-data';

/** 劇情章節的階段。前兩場在整座研究所內單挑，之後踏入閘門見所長。 */
const Phase = {
  Intro: 'intro',
  Search: 'search',
  Gate: 'gate',
  Director: 'director',
  Final: 'final',
  Ending: 'ending',
} as const;
type Phase = (typeof Phase)[keyof typeof Phase];
type Scene = keyof typeof BIOLAB_SCENES;

/** 管理活體實驗研究所的三場單挑與所長對話。 */
export class BiolabStoryController extends StoryController {
  private phase: Phase = Phase.Intro;
  private scene: Scene | null = 'opening';
  private line = 0;
  private defeatedCount = 0;
  private spawnedCount = 0;
  private nextAtMs = Number.NaN;
  private clockMs = 0;
  private done = false;
  private readonly gate = storyPoint(BIOLAB_GATE);

  /** 以培養槽前的可走點作為起點。 */
  constructor(map: StoryMap, walkable: (x: number, y: number) => boolean) {
    super(map, walkable, BIOLAB_START);
  }

  /** 回傳等待玩家確認的對話。 */
  override get dialogue(): readonly [string, string] | undefined {
    return this.scene ? BIOLAB_SCENES[this.scene][this.line] : undefined;
  }

  /** 結尾對話確認後才允許結算。 */
  override get finished(): boolean { return this.done; }

  /** 顯示已擊倒的首領數，所長登場後改指向最後一戰。 */
  override objective() {
    return {
      ...buildStoryObjective(BIOLAB_QUEST_KEYS[this.phase], this.defeatedCount, 0, 0, 0),
      target: this.phase === Phase.Gate ? this.gate : undefined,
    };
  }

  /** 只有閘門階段才在地面標出光圈。 */
  override targets(): readonly StoryPoint[] { return this.phase === Phase.Gate ? [this.gate] : []; }

  /** 研究所沒有劇情傳送點。 */
  override warpTargets(): readonly StoryPoint[] { return []; }

  /** 確認對話。開場後開始倒數，所長對話後放出最後一位。 */
  override advance(player: StoryPoint): StoryCommand | undefined {
    if (!this.scene || ++this.line < BIOLAB_SCENES[this.scene].length) return;
    const scene = this.scene;
    this.scene = null;
    this.line = 0;
    if (scene === 'opening') {
      this.phase = Phase.Search;
      this.nextAtMs = this.clockMs + BIOLAB_FIRST_BOSS_MS;
    } else if (scene === 'director') {
      this.phase = Phase.Final;
      return this.release(player);
    } else {
      this.done = true;
      return { type: 'complete' };
    }
    return undefined;
  }

  /** 到了時間才放出下一位。閘門階段看玩家是否踏入光圈。 */
  override tick(player: StoryPoint, elapsedMs: number): StoryCommand | undefined {
    this.clockMs = elapsedMs;
    if (this.scene) return;
    if (this.phase === Phase.Search) {
      if (Number.isNaN(this.nextAtMs)) this.nextAtMs = elapsedMs + BIOLAB_FIRST_BOSS_MS;
      // 擊倒目前這一位之前，不放出下一位。
      if (this.spawnedCount === this.defeatedCount && elapsedMs >= this.nextAtMs) return this.release(player);
    } else if (this.phase === Phase.Gate && distance(player, this.gate) <= BIOLAB_GATE_RADIUS) {
      this.phase = Phase.Director;
      this.scene = 'director';
    }
    return undefined;
  }

  /** 只認依序出現的首領，其餘擊殺不推進章節。 */
  override defeated(id: string): void {
    if (BIOLAB_STORY_BOSSES[this.defeatedCount] !== id || this.defeatedCount >= this.spawnedCount) return;
    this.defeatedCount++;
    if (this.phase === Phase.Search) {
      if (this.defeatedCount === BIOLAB_STORY_BOSSES.length - 1) this.phase = Phase.Gate;
      else this.nextAtMs = this.clockMs + BIOLAB_NEXT_BOSS_MS;
    } else if (this.phase === Phase.Final) {
      this.phase = Phase.Ending;
      this.scene = 'ending';
    }
  }

  /** 在玩家附近放出下一位首領。 */
  private release(player: StoryPoint): StoryCommand {
    const id = BIOLAB_STORY_BOSSES[this.spawnedCount++]!;
    return this.boss(id, player);
  }
}

