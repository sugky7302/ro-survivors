/** 記錄同一技能各數值面向的增量，供詞綴、天賦與局內升級共用。 */
export interface SkillModDelta {
  readonly dmg: number;
  readonly cd: number;
  readonly area: number;
  readonly reach: number;
  readonly count: number;
  readonly targets: number;
  readonly pierce: number;
  readonly speed: number;
  readonly duration: number;
  readonly effect: number;
}

/** 保存一次局內技能升級，欄位與既有武器快照相容。 */
export interface SkillUpgradeEntry {
  readonly aspect: keyof SkillModDelta;
  readonly rarity: number;
  readonly amount: number;
  readonly effect?: string;
  readonly effectArgs?: Readonly<Record<string, string | number>>;
}

/** 區分局內、共享與裝備等級，並標記裝備來源是否超過一級上限。 */
export interface SkillLevelBreakdown {
  readonly run: number;
  readonly shared: number;
  readonly gear: 1;
  readonly effective: number;
  readonly capped: boolean;
}
