/** 記錄單一技能的剩餘與最大冷卻毫秒數。 */
export interface CooldownSample {
  readonly id: string;
  readonly cooldownMs: number;
  readonly maxCooldownMs: number;
  readonly isBasic?: boolean;
}

/** 原作 `cdFraction() === 0`：基本攻擊於無目標 150ms 重試期視為就緒，避免圖示出現半片冷卻陰影。 */
export function isCooldownReady(skill: Pick<CooldownSample, 'cooldownMs' | 'isBasic'>): boolean {
  return skill.cooldownMs <= 0 || (Boolean(skill.isBasic) && skill.cooldownMs <= 150);
}

/** 回傳冷卻剩餘比例，技能就緒時為零。 */
export function cooldownProgress(skill: Pick<CooldownSample, 'cooldownMs' | 'maxCooldownMs' | 'isBasic'>): number {
  if (isCooldownReady(skill)) return 0;
  return skill.maxCooldownMs > 0 ? Math.max(0, Math.min(1, skill.cooldownMs / skill.maxCooldownMs)) : 0;
}
