/** 巫師試玩可選的天賦與各自需要先學的技能。 */
export const WIZARD_TRIAL_TALENTS = {
  icePrison: { trigger: 'coldbolt', skills: ['coldbolt'], icon: 'talent-icons/ice-prison.png' },
  thunderIceNeedle: { trigger: 'coldbolt', skills: ['coldbolt', 'lightning'], icon: 'talent-icons/thunder-ice-needle.png' },
  doublePageChant: { trigger: 'firebolt', skills: ['firebolt'], icon: 'talent-icons/double-page-chant.png' },
} as const;

/** 試玩入口固定一張卡。識別碼也供續玩核對手牌。 */
export type WizardTrialTalent = keyof typeof WIZARD_TRIAL_TALENTS;

/** 使用者輸入或路由資料須先通過型別縮窄才能選擇試玩天賦。 */
export function isWizardTrialTalent(value: unknown): value is WizardTrialTalent {
  return typeof value === 'string' && Object.hasOwn(WIZARD_TRIAL_TALENTS, value);
}
