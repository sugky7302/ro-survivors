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
  readonly extraTargets?: number;
  readonly extraCd?: number;
  readonly levels?: number;
  readonly aspect: keyof SkillModDelta;
  readonly rarity: number;
  readonly amount: number;
  readonly effect?: string;
  readonly effectArgs?: Readonly<Record<string, string | number>>;
}

/** 區分局內與裝備等級。共享與封頂欄位僅供舊畫面相容。 */
export interface SkillLevelBreakdown {
  readonly run: number;
  readonly shared: number;
  readonly gear: number;
  readonly effective: number;
  readonly capped: boolean;
}
