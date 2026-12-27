import type { BattlePickerChoice } from '../progression/picker-state';
import { executeActiveSkill } from '../skills/skill-executor';
import type { SkillExecutionHost, RuntimeSkillSlot } from '../skills/skill-execution-host';
import { KNIGHT_TRIALS, type KnightTrial } from '../talents/knight-trial';
import { talentCost, talentRarity } from '../talents/talent.rules';
import type { BattleSimulationContext } from './battle-simulation-context';

const KNIGHT_DEMOS = Object.values(KNIGHT_TRIALS);

/** 試玩選卡與示範只讀取本局設定和已學技能。 */
type TrialHost = Pick<BattleSimulationContext, 'config' | 'skills'>;

/** 組合第一次升級手牌。重抽與續玩都須重新核對技能和基礎 VIT。 */
export function knightTrialCard({ config, skills }: TrialHost): BattlePickerChoice | undefined {
  const trial = config.knightTalentTrial;
  if (!trial) return;
  const { node, skill, minVit } = KNIGHT_TRIALS[trial];
  const plan = config.expeditionPlan;
  if (!plan || plan.talentPool?.[node.id] !== talentCost(node) || plan.pickedTalents?.[node.id] ||
      config.character.stats.vit < minVit || !skills.some(slot => !slot.isBasic && slot.id === skill)) return;
  return {
    id: 'talent:' + node.id, kind: 'talent', targetId: node.id, rarity: talentRarity(node),
    titleKey: node.nameKey, icon: node.icon, descriptionKey: node.descriptionKeys[0],
    badgeKey: 'talent.pool.card', subKey: 'talent.pool.card', appliesToKeys: [`skill.${skill}.name`],
  };
}

/** 只讓選定的試玩卡進入本局候選。角色未達門檻時保留原本卡池。 */
export function knightTrialPool(
  trial: KnightTrial, vit: number, skills: readonly (string | { readonly id: string })[],
): Record<string, number> {
  const { node, skill, minVit } = KNIGHT_TRIALS[trial];
  return vit >= minVit && skills.some(entry => (typeof entry === 'string' ? entry : entry.id) === skill)
    ? { [node.id]: talentCost(node) } : {};
}

/** 對可攻擊目標送出一次示範。只讀正式技能升級，使用獨立冷卻與施放管線。 */
export function demonstrateKnightTalent(host: TrialHost, skillHost: SkillExecutionHost): void {
  const plan = host.config.expeditionPlan;
  if (!plan) return;
  const trial = host.config.knightTalentTrial;
  const entry = trial && plan.knightDemoPending ? KNIGHT_TRIALS[trial]
    : KNIGHT_DEMOS.find(item => plan.talentDemos?.includes(item.node.id));
  if (!entry) return;
  const { skill, node } = entry;
  const slot = host.skills.find(entry => !entry.isBasic && entry.id === skill);
  if (!slot || !plan.pickedTalents?.[node.id]) return;
  const demoSlot: RuntimeSkillSlot = { ...slot };
  const fired = executeActiveSkill(demoSlot, {
    ...skillHost,
    dealDirectDamage: hit => skillHost.dealDirectDamage({
      ...hit, hitContext: { ...hit.hitContext, suppressEquipmentProcs: true },
    }),
  });
  if (fired && host.config.expeditionPlan) {
    host.config = { ...host.config, expeditionPlan: { ...host.config.expeditionPlan, knightDemoPending: undefined, talentDemos: plan.talentDemos?.filter(id => id !== node.id) } };
  }
}
