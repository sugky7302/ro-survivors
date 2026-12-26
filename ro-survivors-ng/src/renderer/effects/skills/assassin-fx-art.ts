import { Shape } from 'three';
import type { BattleEvent } from '@game/presentation';

/** 刺客天賦的落點。座標、方向及範圍由實際結算事件提供。 */
export type AssassinFx = Extract<BattleEvent, { type: 'fx' }>;

/** 一片使用世界座標錨定的剪影。筆畫留在玩家與首領預警的後方。 */
export interface AssassinFxPiece {
  readonly shape: Shape;
  readonly color: number;
  readonly opacity: number;
}

/** 以封閉輪廓建立剪影，保留交接點的尖角。 */
export function polygon(points: readonly (readonly [number, number])[]): Shape {
  const shape = new Shape();
  for (const [index, [x, y]] of points.entries()) {
    if (index === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  return shape;
}

/** 控制接觸圖形的持續時間、地底出入與可覆蓋的同側筆畫。 */
export interface AssassinStampMotion {
  readonly channel?: string;
  readonly delayMs?: number;
  readonly rise?: number;
  readonly liftAtMs?: number;
  readonly holdMs?: number;
  readonly driftX?: number;
  readonly driftY?: number;
  readonly detail?: boolean;
  readonly order?: number;
}

/** 依世界落點與方向擺放剪影，由技能圖層管理其生命週期。 */
export interface AssassinFxCanvas {
  stamp(x: number, y: number, lift: number, duration: number, parts: readonly AssassinFxPiece[], angle?: number, motion?: AssassinStampMotion): void;
}
