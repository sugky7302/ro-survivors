import type { JobId } from '../jobs/job.constants';
import type { BoardRuneKind, BoardRuneModule, RuneBoardError } from './rune-board.constants';

/** 符文盤上的符文定義。裝上即生效，不需配點。 */
export interface BoardRuneDef {
  readonly id: string;
  readonly nameKey: string;
  readonly kind: BoardRuneKind;
  readonly module: BoardRuneModule;
  /** 容量費用，1 到 5。與效果強度成正比。 */
  readonly cost: number;
  /** 職業符文可用的職業。包含該職業線的所有轉職。通用符文省略。 */
  readonly jobs?: readonly JobId[];
  /** 職業符文的流派標籤，用於流派共鳴。通用符文省略。 */
  readonly school?: string;
  /** 通用符文與增幅、門檻符文所作用的標籤。 */
  readonly tag?: string;
  /** 指名技能。裝上後該招學習權重提高為 200。 */
  readonly skill?: string;
  /** 增幅符文的加算增傷百分比。 */
  readonly ampPct?: number;
  /** 門檻符文需要的技能等級。 */
  readonly thresholdLevel?: number;
  /** 稀有符文：只由首領掉落，拾取後直接進符文盤庫存。 */
  readonly rare?: true;
  /** 效果識別碼，由戰鬥端解讀。 */
  readonly effectId?: string;
  /** 由原天賦節點轉換而來時，保存該節點識別碼。裝上等同於該節點滿階。 */
  readonly talentId?: string;
  /** 轉換自天賦節點的原階數上限，即符文最高等級。 */
  readonly maxRank?: number;
}

/** 一組盤面。只保存符文 id，同名不重複。 */
export type BoardLayout = readonly string[];

/** 符文等級表。未記錄者為 1 級。 */
export type RuneLevels = Readonly<Record<string, number>>;

/** 角色符文盤存檔資料。 */
export interface RuneBoardState {
  readonly version: 1;
  /** 持有的符文與數量。符文拾取後直接進此庫存。 */
  readonly inventory: Readonly<Record<string, number>>;
  /** 已領過稀有符文的結算識別碼（只留最近 20 筆），讓同一結算重試時不重複發放。 */
  readonly rewardedRuns?: readonly string[];
  /** 各符文目前等級。等級越高效果越強、容量費用越高。 */
  readonly levels: RuneLevels;
  /** 最多 3 組盤面。 */
  readonly layouts: readonly BoardLayout[];
  /** 目前使用的盤面索引。 */
  readonly active: number;
}

/** 規則回傳的結果。失敗時原資料不變。 */
export type RuneBoardResult =
  | { readonly ok: true; readonly state: RuneBoardState }
  | { readonly ok: false; readonly reason: RuneBoardError };
