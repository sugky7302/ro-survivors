import { compileSkillTags, matchesSkillTags, runtimeSkillTags } from '../skills/expedition-skill';
import type { ExpeditionPlan } from '../equipment/loadouts/expedition';
import { ACTIVE_SKILL_SPECS } from '../skills/skill-specs.catalog';
import { TALENT_CATALOG } from '../talents/talents.catalog';
import { talentCardText } from '../talents/talent-text-keys';
import { talentCost } from '../talents/talent.rules';
import type { RuntimeSkillSlot } from '../skills/skill-execution-host';
import type { WeaponType } from '../items/item-identifiers';
import type { BattlePickerChoice } from './picker-state';

const echoMasks = [compileSkillTags(['magic']), compileSkillTags(['combo'])];

/** 僅建立本局能使用的強化卡。純學習節點改為已學技能升一級。 */
export function talentCards(
  plan: ExpeditionPlan, skills: readonly RuntimeSkillSlot[],
  weapon: WeaponType | undefined, shield: boolean,
): BattlePickerChoice[] {
  const cards: BattlePickerChoice[] = [];
  if (!plan.talentPool || !skills.some(s => !s.isBasic)) return cards;
  const learned = new Set(skills.map(s => s.id));
  const elements = new Set(skills.filter(s => !s.isBasic).map(s => ACTIVE_SKILL_SPECS[s.id]?.element));
  for (const [id, paid] of Object.entries(plan.talentPool)) {
    if (plan.pickedTalents?.[id]) continue;
    const node = TALENT_CATALOG[id];
    if (!node || talentCost(node) !== paid) continue;
    if (node.needsShield && !shield || node.weapons?.length && (!weapon || !node.weapons.includes(weapon))) continue;
    const target = node.mod?.skill ?? node.learn ?? node.start?.skill;
    if (target && ACTIVE_SKILL_SPECS[target] && !learned.has(target)) continue;
    if (target?.startsWith('elem:') && !elements.has(target.slice(5))) continue;
    if (id === 'mage.2.echo' && !skills.some(s => !s.isBasic &&
        echoMasks.some(mask => matchesSkillTags(runtimeSkillTags(s.id), mask)))) continue;
    if (id === 'mage.2.resonance' && (!elements.has('fire') || !elements.has('water'))) continue;
    if (id === 'mage.1.eternal_winter' && !elements.has('water')) continue;
    const boost = !node.mod && node.learn;
    if (boost && !learned.has(boost)) continue;
    cards.push({
      id: 'talent:' + id, kind: 'talent', targetId: id, rarity: 0,
      titleKey: node.nameKey, icon: node.icon,
      descriptionKey: talentCardText(node),
      badgeKey: 'talent.pool.card', subKey: 'talent.pool.card',
    });
  }
  return cards;
}

/** 依固定順序補滿三選一。通用天賦可重複取得，不消耗職業解鎖名額。 */
export const commonTalents = ['mastery', 'precision', 'ferocity'] as const;

/** 技能與等級累積出的天賦名額：每學一招 +1，每 5 級再 +1。普攻開局不送，裝備加級僅計入已學主動技。 */
export function earnedTalentDraws(
  skills: readonly RuntimeSkillSlot[], skillLevelSources?: Readonly<Record<string, number>>,
): number {
  let draws = 0;
  for (const skill of skills) {
    const gear = skill.isBasic ? 0 : skillLevelSources?.[skill.id] ?? 0;
    draws += (skill.isBasic ? 0 : 1) + Math.floor((skill.level + gear) / 5);
  }
  return draws;
}

/** 已花掉的天賦名額：已取得的職業天賦加上通用天賦的取得次數。 */
export function spentTalentDraws(plan: ExpeditionPlan): number {
  return Object.keys(plan.pickedTalents ?? {}).length + commonTalents.reduce((sum, id) => sum + (plan[id] ?? 0), 0);
}

/** 通用天賦卡。沒有職業天賦可選時，用它花掉這次的名額。 */
export function commonTalentChoice(id: (typeof commonTalents)[number]): BattlePickerChoice {
  return { kind: 'talent', id: 'talent:' + id, targetId: id, rarity: 0, icon: 'sm_bash',
    titleKey: 'talent.pool.' + id, descriptionKey: 'talent.pool.' + id + 'Effect', badgeKey: 'talent.pool.card' };
}
