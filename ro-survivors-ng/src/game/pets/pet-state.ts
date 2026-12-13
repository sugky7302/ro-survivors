/** 隨行寵物的畫面位置及目前的搬運階段。 */
export interface BattlePetState {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly facingX: number;
  readonly facingY: number;
  readonly moving: boolean;
  readonly action: 'follow' | 'seek' | 'return';
}
