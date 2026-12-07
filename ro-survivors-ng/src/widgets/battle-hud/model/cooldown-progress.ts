/** One skill's cooldown sample, in game milliseconds. */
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

/** Fraction of the cooldown still left, from 1 (just cast) to 0 (ready). */
export function cooldownProgress(skill: Pick<CooldownSample, 'cooldownMs' | 'maxCooldownMs' | 'isBasic'>): number {
  if (isCooldownReady(skill)) return 0;
  return skill.maxCooldownMs > 0 ? Math.max(0, Math.min(1, skill.cooldownMs / skill.maxCooldownMs)) : 0;
}
