/** 天賦配點及專精重置規則的輸入與結果。 */

/** 天賦配點表（talentId -> 已投資點數） */
export type TalentAllocationMap = Readonly<Record<string, number>>;

/** 專精重置結果（二轉單分支鎖定解除） */
export interface TalentSpecResetResult {
  readonly ok: boolean;
  readonly reason?: 'insufficient_kafra' | 'no_spec_to_reset';
  readonly kafraRemaining: number;
  readonly talents: Record<string, number>;
  readonly spec: undefined;
}
