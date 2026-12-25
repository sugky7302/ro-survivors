import type { TalentNodeDefinition } from './talents.schema';

/** 整段試玩仍使用同一個正式關卡的生成規則。 */
export const GUNPOWDER_BASH_TRIAL_MS = 240_000;

/** 火藥狂擊是試玩專用的局內節點。正式角色不可配置此節點。 */
export const GUNPOWDER_BASH = {
  id: 'knight.0.gunpowder_bash',
  job: 'knight',
  branch: 0,
  row: 4,
  col: 5,
  maxRank: 1,
  icon: 'gunpowder_bash',
  nameKey: 'talent.gunpowderBash.name',
  descriptionKeys: ['talent.gunpowderBash.description'],
} as const satisfies TalentNodeDefinition;
