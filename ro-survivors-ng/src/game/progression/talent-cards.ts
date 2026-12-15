import { compileSkillTags, matchesSkillTags, runtimeSkillTags } from '../skills/expedition-skill';
import type { ExpeditionPlan } from '../equipment/loadouts/expedition';
import { ACTIVE_SKILL_SPECS } from '../skills/skill-specs.catalog';
import { RUNE_TALENTS } from '../talents/rune-talents';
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
  const elements = new Set(skills.filter(s => !s.isBasic).map(s => s.id === 'meteor_storm' &&
    plan.pickedTalents?.['wizard.shadow'] ? 'dark' : ACTIVE_SKILL_SPECS[s.id]?.element));
  for (const [id, paid] of Object.entries(plan.talentPool)) {
    if (plan.pickedTalents?.[id]) continue;
    const node = TALENT_CATALOG[id];
    const rune = RUNE_TALENTS.find(r => r.id === id);
    if (rune ? rune.cost !== paid : !node || talentCost(node) !== paid) continue;
    if (node?.needsShield && !shield || node?.weapons?.length && (!weapon || !node.weapons.includes(weapon))) continue;
    const target = (rune?.id === 'wizard.shadow' || rune?.id.startsWith('rune.')) ? rune.skill : node?.mod?.skill ?? node?.learn ?? node?.start?.skill;
    if (target && ACTIVE_SKILL_SPECS[target] && !learned.has(target)) continue;
    if (target?.startsWith('elem:') && !elements.has(target.slice(5))) continue;
    if (id === 'mage.2.echo' && !skills.some(s => !s.isBasic &&
        echoMasks.some(mask => matchesSkillTags(runtimeSkillTags(s.id), mask)))) continue;
    if (id === 'mage.2.resonance' && (!elements.has('fire') || !elements.has('water'))) continue;
    if (id === 'mage.1.eternal_winter' && !elements.has('water')) continue;
    const boost = node && !node.mod && node.learn;
    if (boost && !learned.has(boost)) continue;
    cards.push({
      id: 'talent:' + id, kind: 'talent', targetId: id, rarity: rune ? 4 : 0,
      titleKey: rune?.name ?? node.nameKey, icon: node?.icon ?? ACTIVE_SKILL_SPECS[rune?.skill ?? 'envenom'].icon,
      descriptionKey: rune?.name ?? talentCardText(node),
      badgeKey: 'talent.pool.card', subKey: 'talent.pool.card',
    });
  }
  return cards;
}

/** 依固定順序補滿三選一。通用天賦可重複取得，不消耗職業解鎖名額。 */
export const commonTalents = ['mastery', 'precision', 'ferocity'] as const;
