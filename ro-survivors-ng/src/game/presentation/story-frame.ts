import type { Point as StoryPoint } from '@engine';

export const StoryActorAction = {
  Idle: 'idle',
  Walk: 'walk',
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
  /** 從玩家腳下通往本艙下一個可達入口或任務點的折線。 */
  readonly guidance?: readonly StoryPoint[];
  /** 玩家正在啟動的機關與零到一的進度，離開即取消。 */
  readonly mechanism?: StoryPoint & { readonly progress: number };
  /** 最近完成的機關位置，供跨越多個模擬步的畫面辨認啟動成功。 */
  readonly unlockedMechanism?: StoryPoint;
  readonly portals?: readonly StoryPoint[];
  readonly camera?: StoryCamera;
  readonly player?: StoryPoint;
}
