import type { WeaponType } from '../items/item-identifiers';
import type { CharacterLook } from './character.types';
import type { BattlePlayerStats } from './stats/stats.types';
import type { ExpandedStatusId } from '../combat/status-effects/status-effect.constants';
import type { WornCosmetics } from '../cosmetics/cosmetics.types';
import type { JobId } from '../jobs/job.constants';
import type { BattleSkillSlotState } from '../skills/skill-state';

/** 玩家場內臨時增益狀態。 */
export interface BattleBuffState {
  readonly id: string;
  readonly value: number;
  readonly remainingMs: number;
  readonly durationMs: number;
  readonly stacks: number;
}

/** 擴充模式：玩家身上的異常狀態快照（供 HUD、快照續玩與測試讀取）。 */
export interface BattlePlayerStatusState {
  readonly id: ExpandedStatusId;
  readonly remainingMs: number;
  readonly durationMs: number;
  readonly stacks: number;
}

/** 新局使用六個自由格，舊格式另保留分類鍵供讀檔。 */
export const BattleRunItemSlotId = {
  Bag1: 'bag1', Bag2: 'bag2', Bag3: 'bag3', Bag4: 'bag4', Bag5: 'bag5', Bag6: 'bag6',
  Potion: 'potion',
  Elixir: 'elixir',
  Blessing: 'blessing',
  Dish: 'dish',
  Deity: 'deity',
  Skill: 'skill',
} as const;
/** 由 BattleRunItemSlotId 常數取得可用值。 */
export type BattleRunItemSlotId = (typeof BattleRunItemSlotId)[keyof typeof BattleRunItemSlotId];

/** 單一局內道具槽位狀態（對齊 `kp.slots` Map 項目 `{ item, vals, quality }`）。 */
export interface BattleRunItemSlotEntry {
  readonly item: string;
  readonly vals: readonly number[];
  readonly quality: number;
}

/** 玩家即時戰鬥狀態。 */
export interface BattlePlayerState {
  readonly characterId: string;
  readonly name: string;
  readonly jobId: JobId;
  readonly jobRank?: 1 | 2 | 3;
  readonly promotionId?: JobId;
  readonly look: CharacterLook;
  readonly wornCosmetics: WornCosmetics;
  readonly petId?: string;
  readonly weaponItemId?: number;
  readonly weaponType?: WeaponType;
  readonly shieldItemId?: number;
  readonly x: number;
  readonly y: number;
  readonly vx: number;
  readonly vy: number;
  readonly facingX: number;
  readonly facingY: number;
  readonly radius: number;
  readonly hp: number;
  readonly maxHp: number;
  readonly shield: number;
  readonly level: number;
  readonly exp: number;
  readonly expNext: number;
  readonly pendingLevelUps: number;
  readonly bankedLevels: number;
  /** 已付費並等候從「升級」領取的寶箱數量。 */
  readonly bankedChests?: number;
  /** 是否為累積升級模式（原作 `banking`）。 */
  readonly bankMode: boolean;
  readonly invulnMs: number;
  readonly hitFlashMs: number;
  readonly attackAnimMs: number;
  readonly castAnimMs: number;
  readonly castElement?: string;
  readonly moving: boolean;
  readonly dead: boolean;
  readonly revivesLeft: number;
  readonly revivesUsed: number;
  readonly stats: BattlePlayerStats;
  readonly skills: readonly BattleSkillSlotState[];
  readonly passives: Readonly<Record<string, number>>;
  readonly runItems: Readonly<
    Record<string, { readonly stacks: number; readonly vals: readonly number[]; readonly quality?: number }>
  >;
  /** 原作槽位鍵局內道具表（每格最多 1 項，對齊 `kp.slots`）。 */
  readonly runItemSlots: Readonly<Partial<Record<BattleRunItemSlotId, BattleRunItemSlotEntry>>>;
  /** 相容舊版 HUD，永遠沒有待選神祇。 */
  readonly needsSkillDeity: boolean;
  /** 舊介面保留欄位，新場次與續玩均省略。 */
  readonly skillDeityId?: string;
  /** 相容舊版 HUD，技能神祇階級固定為零。 */
  readonly skillDeityRank: number;
  readonly buffs: readonly BattleBuffState[];
  /** 擴充模式：玩家進行中的異常狀態（非擴充模式或無狀態時省略，保持黃金結構相容）。 */
  readonly statuses?: readonly BattlePlayerStatusState[];
  /** 擴充模式：硬控解除後的同狀態免疫剩餘時間（ms，無免疫期時省略）。 */
  readonly statusImmunityMs?: Readonly<Partial<Record<ExpandedStatusId, number>>>;
  /** 擴充模式（E4）：本局是否已觸發天地樹果釀（未觸發或非擴充模式省略，保持黃金結構相容）。 */
  readonly yggdrasilBrewUsed?: boolean;
}
