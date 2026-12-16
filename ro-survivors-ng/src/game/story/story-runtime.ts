import type { RescueRoute } from '../stages/glast_heim/rescue-route';
import type { StoryWarp } from '../runtime/battle-click-move';
import type { BattleEvent } from '../events/battle-event';
import { CELL_SIZE, storyPoint, type Cell, type StoryPoint } from './story-data';
import type { StoryObjectiveText } from './story-quest.rules';
import type { StoryFrame } from '../presentation/story-frame';

export type { StoryWarp } from '../runtime/battle-click-move';

/** 將劇情流程的動作交給模擬器執行。 */
export type StoryCommand =
  | { readonly type: 'warp'; readonly point: StoryPoint }
  | { readonly type: 'boss'; readonly id: string; readonly point: StoryPoint }
  | { readonly type: 'high-orc-cue'; readonly phase: 'windup' | 'impact'; readonly point: StoryPoint }
  | { readonly type: 'awaken' }
  | { readonly type: 'complete' };

/** 劇情從地圖素材取得尺寸、起點與傳送資料。 */
export interface StoryMap {
  readonly width: number;
  readonly height: number;
  readonly start: Cell;
  readonly warps?: readonly { readonly from: Cell; readonly to: Cell }[];
}

/** 從舊快照重建劇情階段時，只讀取已還原的玩家、波次及存活首領。 */
export interface StoryRestoreState {
  readonly player: StoryPoint;
  readonly wave: {
    readonly elapsedMs: number;
    readonly killsByMonster: Readonly<Partial<Record<string, number>>>;
  };
  readonly monsters: readonly { readonly defId: string; readonly hp: number }[];
}

/** 由場次控制劇情時鐘和指令。控制器持有自己的對話與機關進度。 */
export abstract class StoryController {
  readonly width: number;
  readonly height: number;
  readonly spawn: StoryPoint;

  /** 使用素材地圖與碰撞查詢建立場次內的劇情座標。 */
  constructor(
    protected readonly map: StoryMap,
    private readonly walkable: (x: number, y: number) => boolean,
    spawn: Cell,
  ) {
    this.width = map.width * CELL_SIZE;
    this.height = map.height * CELL_SIZE;
    this.spawn = this.safePoint(storyPoint(spawn));
  }

  /** 回傳目前等待玩家確認的對話。 */
  /** 僅限可中斷的古城救援。倒數使用單局時鐘，對話與暫停均不扣秒。 */
  get rescueRoute(): RescueRoute | undefined { return undefined; }

  abstract get dialogue(): readonly [string, string] | undefined;
  /** 劇情結尾對話結束後，允許場次要求結算。 */
  abstract get finished(): boolean;
  /** 取得任務文字及可能的移動目標。 */
  abstract objective(player: StoryPoint): StoryObjectiveText & { target?: StoryPoint };
  /** 回傳可在戰場標記的任務點。 */
  abstract targets(): readonly StoryPoint[];
  /** 對話及換場之外，讓場景辨識已更新的地面機關。 */
  get markerRevision(): number { return 0; }
  /** 回傳目前可使用的劇情傳送點。 */
  abstract warpTargets(): readonly StoryPoint[];
  /** 取得點擊尋路能使用的傳送連線。 */
  get navigationWarps(): readonly StoryWarp[] { return []; }
  /** 確認目前的對話，必要時送出模擬指令。 */
  abstract advance(player: StoryPoint): StoryCommand | undefined;
  /** 依場次提供的時鐘推進劇情。 */
  abstract tick(player: StoryPoint, elapsedMs: number, dtMs: number): StoryCommand | undefined;
  /** 將模擬器已確認的擊殺交給劇情。 */
  abstract defeated(id: string, point?: StoryPoint): void;

  /** 對話之外存在暫停戰鬥時鐘的過場時，回傳 true。 */
  get playingCutscene(): boolean { return false; }
  /** 回傳自訂鏡頭與演員位置。 */
  get frame(): StoryFrame | undefined { return undefined; }
  /** 依產生順序交付尚未被消費的過場事件。 */
  drainCinematicEvents(): readonly BattleEvent[] { return []; }

  /** 建立靠近玩家且可行走的首領出生點。 */
  protected boss(id: string, player: StoryPoint): StoryCommand {
    return { type: 'boss', id, point: this.safePoint({ x: player.x + 96, y: player.y - 48 }) };
  }

  /** 保留可行走座標，必要時在周圍以固定順序尋找。 */
  protected safePoint(point: StoryPoint): StoryPoint {
    if (this.walkable(point.x, point.y)) return point;
    for (let radius = 16; radius <= 256; radius += 16) {
      for (let direction = 0; direction < 8; direction++) {
        const angle = direction * Math.PI / 4;
        const x = point.x + radius * Math.cos(angle);
        const y = point.y + radius * Math.sin(angle);
        if (this.walkable(x, y)) return { x, y };
      }
    }
    return point;
  }
}
