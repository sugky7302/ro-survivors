import { EXPANDED_RUN_ITEM_LIST, RunItemSlot, runItemsBySlot } from '@entities/run-item';
import {
  ACTIVE_SKILL_SPECS, PASSIVE_SKILL_SPECS, getJobSkillPool, getSkill, getSkillDataMaxRank, isSecondJobSkill,
} from '@entities/skill';
import { getJobLineage, getJobTalents, isSecondJobTalent } from '@entities/talent';
import type { TrainingToolsView } from '@features/training-tools';
import type { PracticeConfig } from './practice-config';

/** 無技能等級資料時，沿用現有測試指令已支援的範圍。 */
const FALLBACK_SKILL_MAX = 5;

/** 從角色的當前職系與擴充內容偏好建立工具選項。 */
export function trainingPageOptions(config: PracticeConfig): TrainingToolsView {
  const { character, expandedContent } = config;
  const lineage = getJobLineage(character.promotion ?? character.job);
  const talents = lineage.flatMap(getJobTalents).filter(({ id }) => expandedContent || !isSecondJobTalent(id));
  const skillIds = new Set(lineage.flatMap(getJobSkillPool));
  for (const talent of talents) {
    if (talent.learn) skillIds.add(talent.learn);
    if (talent.start) skillIds.add(talent.start.skill);
  }
  const skillOptions = [];
  for (const id of skillIds) {
    if ((!expandedContent && isSecondJobSkill(id)) || (!ACTIVE_SKILL_SPECS[id] && !PASSIVE_SKILL_SPECS[id])) continue;
    const skill = getSkill(id);
    if (skill) skillOptions.push({ id, nameKey: skill.name, maxRank: getSkillDataMaxRank(id) ?? FALLBACK_SKILL_MAX });
  }

  const baseItems = Object.values(RunItemSlot).flatMap(runItemsBySlot);
  const runItems = expandedContent ? [...baseItems, ...EXPANDED_RUN_ITEM_LIST] : baseItems;
  return {
    skillOptions,
    talentOptions: talents.map(({ id, nameKey, maxRank }) => ({ id, nameKey, maxRank })),
    runItemOptions: runItems.map(({ id, name }) => ({ id, nameKey: name })),
    availableRunItems: [],
    dummies: [],
    level: 1,
    status: 'pendingArena',
  };
}
