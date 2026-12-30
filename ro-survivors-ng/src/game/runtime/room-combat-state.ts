import type { RuntimeMonster } from '../spawning/runtime-monster';

/** 提供房間 HUD 的世界座標與戰況。剩餘數量包含尚未登場的波次。 */
export interface RoomCombatState {
  kind: 'fight' | 'pursuit' | 'boss';
  index: number;
  centerX: number;
  centerY: number;
  radius: number;
  cleared: boolean;
  remaining: number;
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
