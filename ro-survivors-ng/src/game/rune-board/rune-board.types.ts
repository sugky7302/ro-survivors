import type { JobId } from '../jobs/job.constants';
import type { BoardRuneKind, BoardRuneModule, RuneBoardError } from './rune-board.constants';

/** 符文定義。由原職業天賦轉換而來，等級對應原天賦階數。 */
export interface BoardRuneDef {
  readonly id: string;
  readonly nameKey: string;
  readonly kind: BoardRuneKind;
  readonly module: BoardRuneModule;
  /** 職業符文可用的職業。包含該職業線的所有轉職。通用符文省略。 */
  readonly jobs?: readonly JobId[];
  /** 職業符文的流派標籤，沿用原天賦分支。 */
  readonly school?: string;
  /** 增幅符文所作用的技能標籤。 */
  readonly tag?: string;
  /** 指名技能。該招學習權重提高為 200。 */
  readonly skill?: string;
  /** 增幅符文的加算增傷百分比。 */
  readonly ampPct?: number;
  /** 稀有符文：只由首領掉落，拾取後直接進庫存。 */
  readonly rare?: true;
  /** 由原天賦節點轉換而來時，保存該節點識別碼。 */
  readonly talentId?: string;
  /** 轉換自天賦節點的原階數上限，即符文最高等級。 */
  readonly maxRank?: number;
}

/** 符文等級表。未記錄者為 1 級。 */
export type RuneLevels = Readonly<Record<string, number>>;

/** 角色符文存檔資料。 */
export interface RuneBoardState {
  readonly version: 1;
  /** 持有的符文與數量。拾取後直接進此庫存。 */
  readonly inventory: Readonly<Record<string, number>>;
  /** 各符文目前等級。 */
  readonly levels: RuneLevels;
  /** 已領過稀有符文的結算識別碼（只留最近 20 筆），讓同一結算重試時不重複發放。 */
  readonly rewardedRuns?: readonly string[];
}

/** 規則回傳的結果。失敗時原資料不變。 */
export type RuneBoardResult =
  | { readonly ok: true; readonly state: RuneBoardState }
  | { readonly ok: false; readonly reason: RuneBoardError };
