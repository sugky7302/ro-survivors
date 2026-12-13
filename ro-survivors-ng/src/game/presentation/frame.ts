import type { BattlePhase } from '../runtime/battle-input';
import type { BattleEvent } from '../events/battle-event';
import type { StoryFrame } from './story-frame';

/** 模擬狀態要提供的畫面欄位。呼叫端可代入具體型別保留欄位細節。 */
export interface ArenaFrameSource<Difficulty = unknown> {
  readonly phase: BattlePhase;
  readonly difficulty: Difficulty;
  readonly player: unknown;
  readonly wave: { readonly elapsedMs: number };
  readonly combo: unknown;
  readonly loot: unknown;
  readonly damageLog: readonly unknown[];
  readonly pendingPicker: unknown;
  readonly summary: unknown;
  readonly endless?: unknown;
  readonly autoPick?: boolean;
  readonly autoChest?: boolean;
  readonly autoDeity?: boolean;
  readonly cheat?: unknown;
}

/** 對外提供巢狀唯讀資料。保留聯集、陣列及 tuple 的結構。 */
type ArenaReadonly<Value> = Value extends object
  ? { readonly [Key in keyof Value]: ArenaReadonly<Value[Key]> }
  : Value;

/** 供頁面組裝 HUD 與選卡。場景可保有完整模擬狀態。 */
export type ArenaFrame<State extends ArenaFrameSource = ArenaFrameSource> =
  ArenaReadonly<Pick<State, keyof State & keyof ArenaFrameSource>>;

/** 保留事件辨識值和原始欄位。訂閱者可依 type 縮小事件型別。 */
export type ArenaEvent<Event extends { readonly type: string } = { readonly type: string }> = ArenaReadonly<Event>;

/** 交付同一步的畫面投影及事件。事件依模擬原始順序排列。 */
export interface ArenaUpdate<
  State extends ArenaFrameSource = ArenaFrameSource,
  Event extends { readonly type: string } = { readonly type: string },
> {
  readonly frame: ArenaFrame<State>;
  readonly events: readonly ArenaEvent<Event>[];
}

/** 只交付可見的世界座標與生命狀態，避免暴露整份模擬器或地圖遮罩。 */
export interface SceneFrame {
  readonly player: { readonly x: number; readonly y: number; readonly dead: boolean };
  readonly monsters: readonly {
    readonly id: number; readonly defId: string; readonly x: number; readonly y: number;
  }[];
  readonly wave: { readonly elapsedMs: number };
  readonly combo: { readonly count: number; readonly tier: number };
}

/** 渲染一次所需的唯讀資料。事件只在交付的這一幀有效。 */
export interface PresentationFrame {
  readonly scene: SceneFrame;
  readonly story?: StoryFrame;
  readonly events: readonly ArenaEvent<BattleEvent>[];
  readonly alpha: number;
  readonly renderDeltaMs: number;
}
