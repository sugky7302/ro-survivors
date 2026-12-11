import type { AccountStash } from '@entities/account-stash';
import type { AchievementProgress, PerkId } from '@entities/achievement';
import type { Character } from '@entities/character';
import type { WornCosmetics } from '@entities/cosmetics';
import type { DifficultyConfig } from '@entities/difficulty';
import type { PetCollection } from '@entities/pet';
import type { RunSnapshotV1 } from '@entities/run-session';
import type { CheatCommand } from '@features/cheat-commands';
import type { WalkCellGeometry, WalkGrid } from '@shared/lib/walk-grid';

/** 用像素座標描述場地。省略碰撞資料時，由宿主提供可走查詢。 */
export interface ArenaBounds {
  readonly width: number;
  readonly height: number;
  readonly spawnX: number;
  readonly spawnY: number;
  readonly isWalkable?: (x: number, y: number) => boolean;
  readonly walkCells?: WalkCellGeometry;
  readonly walkGrid?: WalkGrid;
}

/** 供畫布宿主掛載場景。地圖 ID 可以和進度使用的關卡 ID 不同。 */
export interface ArenaSurface {
  readonly mapId: string;
  readonly walkable: (x: number, y: number) => boolean;
  readonly bounds: ArenaBounds;
  readonly spawn: readonly [x: number, y: number];
}

/** 傳入目前角色的入場資料。訓練一律使用記憶體複本。 */
export interface ArenaPlayerConfig {
  readonly character: Character;
  readonly stash: AccountStash;
  readonly pets?: PetCollection;
  readonly wornCosmetics?: WornCosmetics;
  readonly achievementProgress?: AchievementProgress;
  readonly activePerks?: readonly PerkId[];
}

/** 正式局的共同欄位。可用泛型傳遞完整模擬設定，保留每個設定值。 */
export interface ArenaExpeditionInit extends ArenaPlayerConfig {
  readonly stageId: string;
  readonly difficulty: DifficultyConfig;
  readonly mapBounds?: ArenaBounds;
  readonly expandedContent?: boolean;
  readonly seed?: number;
}

/** 正式局開新局或從已驗證快照續玩。正式頁面負責持久化。 */
export interface ExpeditionConfig<Init extends ArenaExpeditionInit = ArenaExpeditionInit> {
  readonly mode: 'expedition';
  readonly surface: ArenaSurface;
  readonly init: Init;
  readonly start: { readonly kind: 'fresh' } |
    { readonly kind: 'resume'; readonly snapshot: RunSnapshotV1 };
}

/** 訓練局使用指定的種子與難度。操作的效期止於本局。 */
export interface PracticeConfig {
  readonly mode: 'training';
  readonly surface: ArenaSurface;
  readonly player: ArenaPlayerConfig;
  readonly difficulty: DifficultyConfig;
  readonly expandedContent: boolean;
  readonly seed: number;
}

/** 依局型選擇入場資料與副作用。正式局可綁定完整模擬設定。 */
export type ArenaConfig<Init extends ArenaExpeditionInit = ArenaExpeditionInit> =
  ExpeditionConfig<Init> | PracticeConfig;

/** 模擬狀態要提供的畫面欄位。呼叫端可代入具體型別保留欄位細節。 */
export interface ArenaFrameSource {
  readonly phase: 'running' | 'paused' | 'picker' | 'victory' | 'defeat';
  readonly difficulty: DifficultyConfig;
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
  ArenaReadonly<Pick<State, keyof ArenaFrameSource>>;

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

/** 固定步輸入。移動軸介於 -1 和 1，點擊目的地距離以像素表示。 */
export interface ArenaInput {
  readonly moveX: number;
  readonly moveY: number;
  readonly waypointDistance?: number;
  readonly aimX?: number;
  readonly aimY?: number;
  readonly openBank?: boolean;
}

/** 兩種局型都可使用的固定步、選卡和生命週期操作。 */
export interface ArenaOperations<State extends ArenaFrameSource, Event extends { readonly type: string }> {
  /** 推進指定毫秒，交付這次操作產生的畫面與事件。 */
  step(ms: number, input: ArenaInput): ArenaUpdate<State, Event>;
  /** 在可暫停的階段切換暫停與繼續。 */
  setPaused(paused: boolean): void;
  /** 使用目前選單中的選項。索引由最新畫面投影提供。 */
  choosePickerOption(index: number): void;
  /** 消耗一次機會並重抽目前選單。 */
  rerollPicker(): void;
  /** 消耗一次機會並重抽指定卡片。 */
  rerollCard(index: number): void;
  /** 消耗一次機會並放逐指定選項。 */
  banishPickerOption(index: number): void;
  /** 消耗一次機會並放逐指定單項強化。 */
  banishUpgrade(index: number): void;
  /** 提高此選項之後出現的權重。 */
  focusPickerOption(index: number): void;
  /** 更新一般選卡的自動選擇。 */
  setAutoSelectSkills(enabled: boolean): void;
  /** 更新寶箱的自動選擇。 */
  setAutoSelectChests(enabled: boolean): void;
  /** 更新神祇的自動選擇。 */
  setAutoSelectDeity(enabled: boolean): void;
  /** 開啟已累積的升級選單。 */
  openBankedPicker(): void;
  /** 開啟可用的技能神祇選單。 */
  openSkillDeityPicker(): void;
  /** 指定本局的神祇技能。 */
  chooseSkillDeity(skillId: string): void;
  /** 執行已解析的局內指令。失敗時回傳訊息 key。 */
  applyCheat(command: CheatCommand): string | null;
  /** 釋放宿主持有的場景與輸入資源。離場時呼叫。 */
  dispose(): void;
}

/** 區分可擷取快照的正式局與可接收訓練指令的訓練局。 */
export type ArenaHandle<
  State extends ArenaFrameSource = ArenaFrameSource,
  Event extends { readonly type: string } = { readonly type: string },
  TrainingCommand extends { readonly type: string } = never,
> = ArenaOperations<State, Event> & (
  | {
      readonly mode: 'expedition';
      /** 擷取可交給正式頁面保存的快照。 */
      captureSnapshot(savedAt?: number): RunSnapshotV1;
    }
  | {
      readonly mode: 'training';
      /** 驗證並接受下一步的訓練指令。拒絕時回傳訊息 key。 */
      applyTraining(command: TrainingCommand): { readonly ok: true } |
        { readonly ok: false; readonly key: string };
    }
);
