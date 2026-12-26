import { IRONWALL_BASH, IRONWALL_BASH_MIN_VIT } from './ironwall-bash';
import { TRIDENT_PIERCE } from './trident-pierce';

/** 只由騎士開發試玩入口選擇的天賦。 */
export type KnightTrial = keyof typeof KNIGHT_TRIALS;

export const KNIGHT_TRIALS = {
  trident: { node: TRIDENT_PIERCE, skill: 'pierce', minVit: 0 },
  ironwall: { node: IRONWALL_BASH, skill: 'bash', minVit: IRONWALL_BASH_MIN_VIT },
} as const;
