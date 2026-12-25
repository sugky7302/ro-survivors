import { compileSkillTags, matchesSkillTags, runtimeSkillTags } from '../skills/expedition-skill';
import type { ExpeditionPlan } from '../equipment/loadouts/expedition';
import { ACTIVE_SKILL_SPECS } from '../skills/skill-specs.catalog';
import { TALENT_CATALOG } from '../talents/talents.catalog';
import { talentCardText } from '../talents/talent-text-keys';
import { isPoolTalent, talentCost, talentRarity } from '../talents/talent.rules';
import type { RuntimeSkillSlot } from '../skills/skill-execution-host';
import type { WeaponType } from '../items/item-identifiers';
import type { BattlePickerChoice } from './picker-state';
import { GUNPOWDER_BASH } from '../talents/gunpowder-bash';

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

/** 節點的指定技能；通用節點回傳 undefined。 */
function nodeTarget(node: { mod?: { skill?: string }; learn?: string; start?: { skill?: string } } | undefined): string | undefined {
  return node?.mod?.skill ?? node?.learn ?? node?.start?.skill;
}

/**
 * 天賦是否作用於這一招，供抽卡與技能資訊共用：
 * 指定單一技能者比對名稱，`elem:` 比對元素標籤；沒指定者比對節點的 `tags`，沒有標籤則不限技能。
 */
export function talentBranchFits(talentId: string, skillId: string): boolean {
  const node = TALENT_CATALOG[talentId];
  if (!node) return false;
  const spec = ACTIVE_SKILL_SPECS[skillId];
  const target = nodeTarget(node);
  if (target?.startsWith('elem:')) return !!spec && spec.element === target.slice(5);
  if (target !== undefined) return target === skillId;
  // 武器類天賦（有 weapons）屬於普攻，不依標籤顯示在其他技能。
  if (node.weapons?.length) return false;
  if (!node.tags?.length) return true;
  return !!spec && node.tags.some(tag => (spec.tags as readonly string[]).includes(tag));
}

/** 殘留冰霜轉換後，來源槽只抽局內強化及機制卡。 */
export function acceptsSkillTalents(plan: ExpeditionPlan, skillId: string): boolean {
  return !plan.pickedTalents?.['mage.1.slow'] || (skillId !== 'firebolt' && skillId !== 'lightning');
}

const echoMasks = [compileSkillTags(['magic']), compileSkillTags(['combo'])];

/** 僅建立本局能使用的強化卡。純學習節點改為已學技能升一級。 */
export function talentCards(
  plan: ExpeditionPlan, skills: readonly RuntimeSkillSlot[],
  weapon: WeaponType | undefined, shield: boolean,
): BattlePickerChoice[] {
  const cards: BattlePickerChoice[] = [];
  const eligibleSkills = skills.filter(slot => acceptsSkillTalents(plan, slot.id));
  if (!plan.talentPool || !eligibleSkills.some(s => !s.isBasic)) return cards;
  const learned = new Set(eligibleSkills.map(s => s.id));
  const elements = new Set(eligibleSkills.filter(s => !s.isBasic).map(s => ACTIVE_SKILL_SPECS[s.id]?.element));
  for (const [id, paid] of Object.entries(plan.talentPool)) {
    if (plan.pickedTalents?.[id]) continue;
    const node = TALENT_CATALOG[id];
    if (!node || !isPoolTalent(node) || talentCost(node) !== paid) continue;
    if (node.needsShield && !shield || node.weapons?.length && (!weapon || !node.weapons.includes(weapon))) continue;
    const target = node.mod?.skill ?? node.learn ?? node.start?.skill;
    if (target && ACTIVE_SKILL_SPECS[target] && !learned.has(target)) continue;
    if (target?.startsWith('elem:') && !elements.has(target.slice(5))) continue;
    if (id === 'mage.2.echo' && !eligibleSkills.some(s => !s.isBasic &&
        echoMasks.some(mask => matchesSkillTags(runtimeSkillTags(s.id), mask)))) continue;
    if (id === 'mage.2.resonance' && (!elements.has('fire') || !elements.has('water'))) continue;
    if (id === 'mage.1.eternal_winter' && !elements.has('water')) continue;
    const boost = !node.mod && node.learn;
    if (boost && !learned.has(boost)) continue;
    const appliesToKeys = eligibleSkills
      .filter(s => !s.isBasic && ACTIVE_SKILL_SPECS[s.id] && talentBranchFits(id, s.id))
      .map(s => ACTIVE_SKILL_SPECS[s.id]!.name);
    cards.push({
      id: 'talent:' + id, kind: 'talent', targetId: id, rarity: talentRarity(node),
      titleKey: node.nameKey, icon: node.icon,
      descriptionKey: talentCardText(node),
      badgeKey: 'talent.pool.card', subKey: 'talent.pool.card',
      ...(appliesToKeys.length && { appliesToKeys }),
    });
  }
  return cards;
}

/** 保留舊局的通用天賦識別碼，供續玩與效果還原使用。 */
export const commonTalents = ['mastery', 'precision', 'ferocity'] as const;

/** 重建舊局的通用天賦卡以驗證續玩相容性。 */
export function commonTalentChoice(id: (typeof commonTalents)[number]): BattlePickerChoice {
  return { kind: 'talent', id: 'talent:' + id, targetId: id, rarity: 0, icon: 'sm_bash',
    titleKey: 'talent.pool.' + id, descriptionKey: 'talent.pool.' + id + 'Effect', badgeKey: 'talent.pool.card' };
}
