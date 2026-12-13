import type { BattleBossArea } from '../events/combat';

/** 怪物遠程／頭目蓄力預警區（供 3D 渲染層繪製紅圈／蓄力特效）。 */
export interface BattleAttackTelegraph {
  readonly kind: string;
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly remainingMs: number;
  readonly totalMs: number;
  readonly fx: string;
}

export const BossWarningTint = {
  Poison: 'poison',
  Safe: 'safe',
  Shadow: 'shadow',
  Tier3: 'tier3',
  DeepTide: 'deepTide',
} as const;

/** 選擇頭目預警的主色及對應的地面呈現。 */
export type BossWarningTint = (typeof BossWarningTint)[keyof typeof BossWarningTint];
/** 同一招式在預警期間保留穩定編號，供場景更新範圍與色調。 */
export type BattleBossAttackTelegraph = BattleBossArea & BattleAttackTelegraph & {
  readonly id: number;
  readonly tint?: BossWarningTint;
};

/** 首領的持續區域。依剩餘時間同步顯示並於失效時移除。 */
export interface BattleBossZone extends Pick<BattleAttackTelegraph, 'x' | 'y' | 'radius' | 'totalMs' | 'remainingMs'> {
  readonly id: number;
  readonly style: 'poison' | 'ink' | 'vortex' | 'rose_vortex' | 'fire' | 'web' | 'mochi';
}

/** 描述單段招式軌跡的命中區域及可選的安全缺口。 */
export type BattleBossTraceArea = BattleBossArea & {
  readonly gapAngle?: number;
  readonly gapWidth?: number;
};

/** 同一效果的各段使用相同風格和軌跡編號。 */
export interface BattleBossTrace {
  readonly id: number;
  readonly style: 'thunder' | 'spear' | 'guards' | 'net' | 'ink_sketch' | 'ink_stroke' | 'ink_seal' | 'ink_frame' | 'ink_clean' | 'ink_water';
  readonly areas: readonly BattleBossTraceArea[];
}

/** 記錄哥布靈王目前的王座階段、輪次與可用招式數。 */
export interface BattleGoblinThrone {
  readonly mode: 'perch' | 'landing' | 'fight' | 'retreat';
  readonly round: number;
  readonly skillSlots: number;
}

/** 描述場上刀刃的位置、朝向與命中半徑。 */
export interface BattleBossBlade {
  readonly elevation?: number;
  readonly x: number;
  readonly y: number;
  readonly angle: number;
  readonly radius: number;
}

/** 供場景根據單局時間重建決鬥範圍的出現與淡出。 */
export interface BattleBossDuel {
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly grow: number;
  readonly opacity: number;
}

/** 保留月鈴的封印狀態與敲響倒數，讓畫面與判定同步。 */
export interface BattleMoonBell {
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly sealed: boolean;
  readonly tolled: boolean;
  readonly opacity: number;
  readonly remainingMs: number;
  readonly totalMs: number;
}
