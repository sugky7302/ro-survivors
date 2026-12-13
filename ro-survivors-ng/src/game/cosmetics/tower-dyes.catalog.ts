import data from './data/tower-dyes.data.json';

/** 單機塔的染色獎勵，以實際通過的樓層決定。 */
export interface TowerDyeReward {
  readonly dyeId: number;
  readonly name: string;
  readonly floor: number;
}

export const TOWER_DYE_REWARDS: readonly TowerDyeReward[] = data.rewards;
