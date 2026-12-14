/** 記錄單一技能的剩餘與最大冷卻毫秒數。 */
export interface CooldownSample {
  readonly id: string;
  readonly cooldownMs: number;
  readonly maxCooldownMs: number;
  readonly isBasic?: boolean;
  readonly retrying?: boolean;
}

/** 無目標重試視為就緒，只有舊資料依普攻剩餘毫秒數判斷。 */
export function isCooldownReady(skill: Pick<CooldownSample, 'cooldownMs' | 'isBasic' | 'retrying'>): boolean {
  return skill.cooldownMs <= 0 || (skill.retrying ?? (Boolean(skill.isBasic) && skill.cooldownMs <= 150));
}

/** 總間隔小於 250 毫秒時隱藏遮罩，避免短間隔閃爍。 */
export function cooldownProgress(skill: Pick<CooldownSample, 'cooldownMs' | 'maxCooldownMs' | 'isBasic' | 'retrying'>): number {
  if (skill.maxCooldownMs < 250 || isCooldownReady(skill)) return 0;
  return skill.maxCooldownMs > 0 ? Math.max(0, Math.min(1, skill.cooldownMs / skill.maxCooldownMs)) : 0;
}
