import { activeAdvancement, type AdvancedProfile } from '../characters/advancement';
import type { TalentNodeDefinition } from '../talents/talents.schema';
import type { AdvancedSkill } from './advanced-skills.schema';
import type { ActiveSkillSpec } from './skill-specs.schema';
import type { SkillDef } from './skills.schema';
import source from './data/advanced-skills.data.json';

const skills = source.skills as readonly AdvancedSkill[];
export const ADVANCED_SKILLS: ReadonlyMap<string, AdvancedSkill> = new Map(skills.map(skill => [skill.id, skill]));

/** 進階天賦依路線過濾。詩人與舞姬只有其中一個位置使用不同技能。 */
export function matchesTalentRoute(node: TalentNodeDefinition, hero?: AdvancedProfile): boolean {
  const skill = node.learn && ADVANCED_SKILLS.get(node.learn);
  if (!skill) return true;
  const route = hero && activeAdvancement(hero);
  return !!route && skill.routes.includes(route);
}

/** 分支與列由資料指定。第一點解鎖單局選項，其餘點數繼續強化。 */
export const ADVANCED_TALENTS: Readonly<Record<string, TalentNodeDefinition>> = Object.fromEntries(
  skills.map(({ id, job, branch, row, icon, key, type }) => {
    const talentId = id + '.mastery';
    return [talentId, {
      id: talentId, job, branch, row, col: 4, icon, maxRank: 5, learn: id,
      nameKey: 'skill.' + key + '.name',
      descriptionKeys: Array.from({ length: 5 }, (_, i) => 'skill.' + key + '.mastery.' + (i + 1)),
      mod: { skill: id, per: { [type === 'buff' ? 'duration' : 'dmg']: type === 'buff' ? 0.1 : 0.08, cd: 0.03 } },
    } satisfies TalentNodeDefinition];
  }),
);

/** 技能標籤的末項為攻擊屬性，混合傷害另由單局規格保留。 */
export const ADVANCED_DEFINITIONS: readonly SkillDef[] = skills.map(({ id, key, icon, type, cooldown, tags }) => ({
  id, name: 'skill.' + key + '.name', originalNameKey: 'skill.' + key + '.originalName',
  desc: 'skill.' + key + '.tooltipDescription', icon, type, kind: 'active', cd: cooldown,
  tags: tags.filter(tag => tag !== 'hybrid'),
  cast: { mode: type === 'single' ? 'single' : 'area', element: tags.at(-1) ?? 'neutral' },
}));

/** 進階技能的傷害係數。依價值評估公式（docs/skill-value/PLAN.md），讓進階技能分數高於二轉。 */
export const ADVANCED_DAMAGE_COEF = 1.5;

/** 單局以技能 ID 還原已學會的招式，不受之後城鎮洗點影響。 */
export const ADVANCED_SPECS: Readonly<Record<string, ActiveSkillSpec>> = Object.fromEntries(
  skills.map((skill, i) => {
    const { id, icon, type, tags, range, radius, duration, sound } = skill;
    const { name, cast } = ADVANCED_DEFINITIONS[i];
    return [id, {
      id, name, icon, type, tags, range, radius, duration, sound, cdBase: skill.cooldown,
      dmgBase: skill.damage ?? 0, dmgScale: ADVANCED_DAMAGE_COEF, castTime: skill.castTime ?? 0,
      castKind: cast!.mode, element: cast!.element, isBolt: false, countStep: 1, basicExp: 0.5,
      noRepeat: !!skill.noRepeat,
      aspects: type === 'buff' ? ['duration', 'cd'] : radius || skill.width ? ['dmg', 'cd', 'area'] : ['dmg', 'cd'],
      ...(['advanced_spiral', 'advanced_shield_chain', 'advanced_napalm_vulcan', 'advanced_falcon_assault',
        'advanced_chain_crush'].includes(id) && { damageNumbers: { sumHits: true as const } }),
    } satisfies ActiveSkillSpec];
  }),
);
