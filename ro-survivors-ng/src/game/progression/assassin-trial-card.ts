import type { BattlePickerChoice } from './picker-state';
import type { RuntimeSkillSlot } from '../skills/skill-execution-host';
import { ASSASSIN_TRIALS, type AssassinTrialId } from '../talents/assassin-trials';

/** 卡片只在對應試玩出現。檢查已學技能、武器普攻和角色已投入的幸運。 */
export function assassinTrialCard(
  id: AssassinTrialId | undefined, skills: readonly RuntimeSkillSlot[], luck: number, picked: boolean,
): BattlePickerChoice | undefined {
  if (!id || picked) return;
  const trial = ASSASSIN_TRIALS[id];
  if (id === 'red_shadow' && luck < 30) return;
  if (!trial.skills.every(skillId => skills.some(slot => slot.id === skillId && slot.isBasic === (id === 'red_shadow')))) return;
  return {
    id: 'talent:' + id, kind: 'talent', targetId: id, rarity: 1,
    titleKey: 'talent.' + trial.key + '.name', descriptionKey: 'talent.' + trial.key + '.description',
    icon: 'talent-icons/' + id + '.png', badgeKey: 'talent.pool.card', subKey: 'talent.pool.card',
    appliesToKeys: trial.labels.map(label => 'skill.' + label + '.name'),
  };
}
