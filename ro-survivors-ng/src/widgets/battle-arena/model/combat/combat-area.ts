/** 描述共用地面判定的世界座標與範圍。直線的 radius 代表長度。 */
export interface CombatAreaBounds {
  readonly x: number;
  readonly y: number;
  readonly radius: number;
}

/** 區分技能與首領可共用的地面範圍形狀。 */
export type CombatArea = CombatAreaBounds & (
  | { readonly kind: 'circle' }
  | {
      readonly kind: 'ring';
      readonly innerRadius: number;
      /** 以世界座標角度表示可通過的缺口，省略時為完整環形。 */
      readonly gap?: { readonly angle: number; readonly width: number };
    }
  | { readonly kind: 'line'; readonly angle: number; readonly width: number }
  | { readonly kind: 'cone'; readonly angle: number; readonly halfAngle: number }
);
