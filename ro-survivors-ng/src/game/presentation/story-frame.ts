import type { Point as StoryPoint } from '@engine';

export const StoryActorAction = {
  Idle: 'idle',
  Attack: 'attack',
  Cast: 'cast',
  Hurt: 'hurt',
  Die: 'die',
} as const;

/** 過場演員共用的動畫語意。 */
export type StoryActorAction = (typeof StoryActorAction)[keyof typeof StoryActorAction];

/** 過場演員的姿態與動作時間，以世界座標提供給渲染層。 */
export interface StoryActorPose extends StoryPoint {
  readonly id: string;
  readonly kind: string;
  readonly facingX: number;
  readonly facingY: number;
  readonly action: StoryActorAction;
  readonly actionMs: number;
}

/** 過場所需的世界座標鏡頭。 */
export interface StoryCamera {
  readonly eye: StoryPoint;
  readonly target: StoryPoint;
  readonly height: number;
  readonly fov: number;
}

/** 目前過場的演員、鏡頭與玩家顯示位置。 */
export interface StoryFrame {
  readonly actors: readonly StoryActorPose[];
  readonly wagon?: StoryPoint & { readonly open: number };
  readonly escortGate?: StoryPoint & { readonly radius: number };
  readonly throne?: boolean;
  readonly portals?: readonly StoryPoint[];
  readonly camera?: StoryCamera;
  readonly player?: StoryPoint;
}
