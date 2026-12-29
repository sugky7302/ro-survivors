import type { ExpeditionPlan } from '../equipment/loadouts/expedition';
import type { RuntimeSkillSlot } from '../skills/skill-execution-host';
import { ASSASSIN_TRIALS, type AssassinTrialId } from '../talents/assassin-trials';
import { GUNPOWDER_BASH } from '../talents/gunpowder-bash';
import { KNIGHT_TRIALS } from '../talents/knight-trial';
import { talentCost, talentRarity } from '../talents/talent.rules';
import { canUseWizardTalent, wizardTrialCard, WIZARD_TRIAL_TALENTS, type WizardTrialTalent } from '../talents/wizard-trial';
import { assassinTrialCard } from './assassin-trial-card';
import type { BattlePickerChoice } from './picker-state';
import { gunpowderBashCard } from './gunpowder-bash-card';

const knightEntries = Object.values(KNIGHT_TRIALS);
const assassinIds = Object.keys(ASSASSIN_TRIALS) as AssassinTrialId[];
const wizardIds = Object.keys(WIZARD_TRIAL_TALENTS) as WizardTrialTalent[];

/** 入場時固定基礎配點門檻。臨時增益不改變卡池。 */
interface TalentStats {
  readonly vit: number;
  readonly luk: number;
  readonly dex: number;
  readonly int: number;
}

/** 配置職業限定的局內卡。需求技能在抽牌時重新驗證。 */
export function officialTalentPool(job: string, stats: TalentStats): Record<string, number> {
  if (job === 'knight') return Object.fromEntries([GUNPOWDER_BASH,
    ...knightEntries.filter(entry => entry.minVit <= stats.vit).map(entry => entry.node)]
    .map(node => [node.id, talentCost(node)]));
  if (job === 'assassin') return Object.fromEntries(assassinIds.filter(id => id !== 'red_shadow' || stats.luk >= 30)
    .map(id => [id, 1]));
  if (job === 'wizard') return Object.fromEntries(wizardIds.filter(id => id !== 'doublePageChant' || stats.dex + stats.int / 2 >= 45)
    .map(id => [id, 1]));
  return {};
}

/** 將職業天賦放進原招的升級輪。雙技能條件仍在候選建立時檢查。 */
export function officialTalentTrigger(id: string): string | undefined {
  if (id === GUNPOWDER_BASH.id) return 'bash';
  const knight = knightEntries.find(entry => entry.node.id === id);
  if (knight) return knight.skill;
  const assassin = assassinIds.find(value => value === id);
  if (assassin) return ASSASSIN_TRIALS[assassin].skills[0];
  const wizard = wizardIds.find(value => value === id);
  return wizard && WIZARD_TRIAL_TALENTS[wizard].trigger;
}

/** 建立未選取的合資格正式卡。入場時已在局內計畫固定職階與配點。 */
export function officialTalentCard(
  plan: ExpeditionPlan, id: string, skills: readonly RuntimeSkillSlot[],
): BattlePickerChoice | undefined {
  if (!plan.officialTalents || !plan.talentPool?.[id] || plan.pickedTalents?.[id]) return;
  if (id === GUNPOWDER_BASH.id) return gunpowderBashCard(plan, skills);
  const knight = knightEntries.find(entry => entry.node.id === id);
  if (knight && skills.some(slot => !slot.isBasic && slot.id === knight.skill)) {
    const { node, skill } = knight;
    return { id: 'talent:' + id, kind: 'talent', targetId: id, rarity: talentRarity(node),
      titleKey: node.nameKey, icon: node.icon, descriptionKey: node.descriptionKeys[0],
      badgeKey: 'talent.pool.card', subKey: 'talent.pool.card', appliesToKeys: ['skill.' + skill + '.name'] };
  }
  const assassin = assassinIds.find(value => value === id);
  if (assassin) return assassinTrialCard(assassin, skills, 30, false);
  const wizard = wizardIds.find(value => value === id);
  const eligible = { dex: 45, int: 0 };
  if (wizard && canUseWizardTalent(wizard, skills, eligible)) return wizardTrialCard(wizard, skills, eligible);
  return undefined;
}

/** 僅驗證已選的正式卡。額外的技能或裝備需求由各觸發入口持續確認。 */
export function hasOfficialTalent(plan: ExpeditionPlan | undefined, id: string): boolean {
  return !!(plan?.officialTalents && plan.pickedTalents?.[id]);
}
