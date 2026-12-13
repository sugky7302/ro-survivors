/** 場上投射物狀態。 */
export interface BattleProjectileState {
  readonly id: number;
  readonly skillId: string;
  readonly owner: 'player' | 'monster';
  readonly x: number;
  readonly y: number;
  readonly vx: number;
  readonly vy: number;
  readonly radius: number;
  readonly angle: number;
  readonly pierceLeft: number;
  readonly ttlMs: number;
  readonly maxTtlMs: number;
  readonly fx: string;
  readonly element?: string;
  readonly returning?: boolean;
}

/** 場上區域／持續特效狀態（地板陣、光環、環繞物、圖騰、火牆）。 */
export interface BattleZoneState {
  readonly id: number;
  readonly skillId: string;
  readonly owner: 'player' | 'monster';
  readonly kind: 'aoe' | 'ground' | 'aura' | 'orbit' | 'totem' | 'wall';
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly ttlMs: number;
  readonly maxTtlMs: number;
  readonly angle?: number;
  readonly fx: string;
  readonly strKey?: string;
  readonly element?: string;
}
