import type { BattlePickerChoice } from '../progression/picker-state';
import type { RuntimeSkillSlot } from '../skills/skill-execution-host';

import { WIZARD_TRIAL_TALENTS, type WizardTrialTalent } from './wizard-trial-id';

export { WIZARD_TRIAL_TALENTS, isWizardTrialTalent, type WizardTrialTalent } from './wizard-trial-id';

/** 局內選卡及續玩以同一組已學技能與角色配點檢查資格。 */
export function canUseWizardTalent(
  talent: WizardTrialTalent, skills: readonly RuntimeSkillSlot[], stats: { readonly dex: number; readonly int: number },
): boolean {
  return (talent !== 'doublePageChant' || stats.dex + stats.int / 2 >= 45) &&
    WIZARD_TRIAL_TALENTS[talent].skills.every(id => skills.some(slot => !slot.isBasic && slot.id === id));
}

/** 造出正式三選一可消化的試玩卡。一般天賦池不註冊此類卡。 */
export function wizardTrialCard(
  talent: WizardTrialTalent, skills: readonly RuntimeSkillSlot[], stats: { readonly dex: number; readonly int: number },
): BattlePickerChoice | undefined {
  if (!canUseWizardTalent(talent, skills, stats)) return;
  const { icon, skills: required } = WIZARD_TRIAL_TALENTS[talent];
  return {
    id: 'talent:' + talent, targetId: talent, kind: 'talent', rarity: 2, icon,
    titleKey: 'talent.' + talent + '.name', descriptionKey: 'talent.' + talent + '.description',
    badgeKey: 'talent.pool.card', subKey: 'talent.pool.card',
    appliesToKeys: required.map(id => 'skill.' + id + '.name'),
  };
}
