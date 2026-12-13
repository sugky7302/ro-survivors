import type { ForgeAffixKind } from './forge.constants';

export type { ForgeStep } from './forge-tables.schema';

/** 依品質限制詞條數、層級及開孔。孔位上限只作資格資料。 */
export interface ForgeQualityRule {
  readonly key: string;
  readonly fixed: number;
  readonly random: number;
  readonly tiers: readonly [number, number];
  readonly cardSockets: readonly [number, number];
  readonly jewelSockets: number;
  readonly runeSockets: number;
  readonly kinds: readonly ForgeAffixKind[];
  readonly specialLimit: number;
  readonly baseMultiplier: number;
  readonly score: number;
}
