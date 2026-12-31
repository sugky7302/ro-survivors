import type { RuntimeMonster } from '../spawning/runtime-monster';

/**
 * 房間佈局以中心格對齊世界座標。地面與石路分別用 . 和 P，牆與柱用 # 和 O。
 * 空白是場外空洞。D 是北面的出口，E 是南面的入口，作戰時都不可穿越。
 */
export interface RoomLayout {
  readonly theme: 'field' | 'cave';
  readonly rows: readonly string[];
  readonly tileSize: number;
}

/** 提供房間 HUD 的世界座標與戰況。剩餘數量包含尚未登場的波次。 */
export interface RoomCombatState {
  kind: 'fight' | 'pursuit' | 'boss';
  index: number;
  readonly layout: RoomLayout;
  centerX: number;
  centerY: number;
  /** 供視野估算的外接半徑，碰撞一律依佈局行走格。 */
  radius: number;
  cleared: boolean;
  remaining: number;
  /** 自進入本區起已擊殺取得的角色 Base EXP。未扣除死亡損失，與局內等級經驗分開。 */
  readonly baseExpGained?: number;
  bossId?: string;
  bossHp?: number;
  bossMaxHp?: number;
  warning?: {
    readonly x: number;
    readonly y: number;
    readonly radius: number;
    readonly remainingMs: number;
    readonly durationMs: number;
  };
}

/** 保存本房的有限波次、單一預警和召喚額度。對外只交付 view 的快照。 */
export interface RoomCombat {
  readonly view: RoomCombatState;
  readonly cave: boolean;
  readonly threat: number;
  readonly packSize: number;
  packsLeft: number;
  nextPackMs: number;
  nextWarningMs: number;
  warnings: number;
  sealsLeft: number;
  freezeMs: number;
  boss?: RuntimeMonster;
  jumping?: RuntimeMonster;
  elevation?: number;
}
