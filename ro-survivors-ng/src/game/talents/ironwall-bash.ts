import type { TalentNodeDefinition } from './talents.schema';

/** 鐵壁重槌試玩卡。角色須先學會狂擊，且基礎 VIT 至少為 30。 */
export const IRONWALL_BASH = {
  id: 'knight.0.ironwall_bash',
  job: 'knight',
  branch: 0,
  row: 4,
  col: 4,
  maxRank: 1,
  icon: 'ironwall_bash',
  nameKey: 'talent.ironwallBash.name',
  descriptionKeys: ['talent.ironwallBash.description'],
} as const satisfies TalentNodeDefinition;

export const IRONWALL_BASH_MIN_VIT = 30;
