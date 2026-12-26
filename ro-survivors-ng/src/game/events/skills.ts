import type { SkillFalconTiming } from '../combat/hit';

/** 代表獵鷹從角色位置起飛，追蹤指定怪物並回到玩家肩上。 */
export interface FalconFlightEvent extends SkillFalconTiming {
  readonly type: 'falcon_flight';
  readonly elapsedMs: number;
  readonly targetId: number;
  readonly from: { readonly x: number; readonly y: number };
  readonly target: { readonly x: number; readonly y: number };
}

/** 一次施放及其召喚物的飛行資料。 */
export type SkillEvent =
  | FalconFlightEvent
  | { readonly type: 'multi_cast'; readonly count: 3 | 4 }
  | {
      readonly type: 'skill_cast';
      readonly skillId: string;
      readonly x: number;
      readonly y: number;
      readonly dirX: number;
      readonly dirY: number;
      readonly castAction: 'cast' | 'attack';
      /** 僅呈現轉接器提供，以 Renderer 的可見戰鬥時間量測首次接觸。 */
      readonly contactDelayMs?: number;
      /** 連刺在出手時可借用已結算的目標落點，命中回饋仍由原接觸事件交付。 */
      readonly contactPoint?: { readonly x: number; readonly y: number };
    };
