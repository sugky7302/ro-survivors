/** 戰鬥 HUD 的 view 型別（本 widget 自行定義，不匯入 @pages）。 */
export interface SkillCooldownView {
  readonly id: string;
  /** 技能名稱 key（西班牙文原文）。 */
  readonly nameKey: string;
  readonly cooldownMs: number;
  readonly maxCooldownMs: number;
}

export interface BattleHudView {
  readonly hp: number;
  readonly maxHp: number;
  readonly exp: number;
  readonly expNext: number;
  readonly level: number;
  readonly elapsedMs: number;
  readonly kills: number;
  readonly combo: number;
  readonly skills: readonly SkillCooldownView[];
}
