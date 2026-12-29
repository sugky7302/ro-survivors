import type { ExpeditionPlan } from '../equipment/loadouts/expedition';
import type { RuntimeSkillSlot } from '../skills/skill-execution-host';
import { GUNPOWDER_BASH } from '../talents/gunpowder-bash';
import { talentCost, talentRarity } from '../talents/talent.rules';
import { talentCardText } from '../talents/talent-text-keys';
import type { BattlePickerChoice } from './picker-state';

/** 兩招皆已學才可取得連動。普攻欄位不算主動技能。 */
export function hasGunpowderBashSkills(skills: readonly RuntimeSkillSlot[]): boolean {
  return skills.some(skill => !skill.isBasic && skill.id === 'bash') &&
    skills.some(skill => !skill.isBasic && skill.id === 'magnum');
}

/** 從試玩局的候選建立正式天賦卡。用過的節點不可再次選取。 */
export function gunpowderBashCard(
  plan: ExpeditionPlan | undefined, skills: readonly RuntimeSkillSlot[],
): BattlePickerChoice | undefined {
  const node = GUNPOWDER_BASH;
  if (plan?.talentPool?.[node.id] !== talentCost(node) || plan.pickedTalents?.[node.id] ||
      !hasGunpowderBashSkills(skills)) return undefined;
  return {
    id: 'talent:' + node.id, kind: 'talent', targetId: node.id, rarity: talentRarity(node),
    titleKey: node.nameKey, icon: node.icon, descriptionKey: talentCardText(node),
    badgeKey: 'talent.pool.card', subKey: 'talent.pool.card',
    appliesToKeys: ['skill.bash.name', 'skill.magnum.name'],
  };
}
