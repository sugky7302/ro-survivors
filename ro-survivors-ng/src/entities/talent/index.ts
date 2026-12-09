export type { TalentAllocationMap, TalentSpecResetResult } from './model/types';
export type { TalentBranchDefinition, TalentJobMeta } from './model/talent-branches.schema';
export type { TalentNodeDefinition, TalentSkillMod, TalentStartSkill } from './model/talents.schema';

export {
  SPEC_RESET_KAFRA_COST,
  TALENT_BRANCHES_BY_JOB,
  TALENT_JOB_META,
  TALENT_MIN_COLUMNS,
  TALENT_POINTS_PER_ROW,
  TALENT_RANK_POINT_CAPS,
  TALENT_CATALOG,
} from './model/talent-data';

export {
  allocateTalent,
  canAllocateTalent,
  canDeallocateTalent,
  deallocateTalent,
  getBranchSpentPoints,
  getConflictingPath,
  getJobBranches,
  getJobLineage,
  getJobTalents,
  getPrerequisiteIds,
  getRemainingTalentPoints,
  getSpentPointsFromRow,
  getTalentById,
  getTalentPointsBudget,
  getTalentTreeColumns,
  getTotalSpentPoints,
  talentRowRequirement,
  hasInvalidJobOrOverBudget,
  hasNoPathConflict,
  isAllocationTreeValid,
  meetsPrerequisites,
  meetsRowRequirement,
  meetsSpecConstraint,
  resetJobTalents,
  resetSpecialization,
  sanitizeTalentAllocations,
} from './model/talent.rules';

export {
  talentBranchKey, talentDescriptionKey, talentDescriptionKey as getTalentDescription, talentNameKey,
} from './model/talent-text-keys';
export { isSecondJobTalent } from './model/talent-data';
