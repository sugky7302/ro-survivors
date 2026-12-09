import branches from '../data/talent-branches.data.json';
import talents from '../data/talents.data.json';
import secondJobTalents from '../data/second-job-talents.data.json';
import type { TalentBranchDefinition, TalentJobMeta } from './talent-branches.schema';
import type { TalentNodeDefinition } from './talents.schema';

/** 天賦樹的配點條件與視圖欄寬常數。 */
export const TALENT_POINTS_PER_ROW = branches.pointsPerRow;
export const TALENT_MIN_COLUMNS = branches.minColumns;
export const TALENT_RANK_POINT_CAPS: Readonly<Record<number, number>> = branches.rankPointCaps;
export const SPEC_RESET_KAFRA_COST = branches.specResetKafraCost;

/** 依職業索引的血統和分支。資料已於建置時驗證。 */
export const TALENT_JOB_META = branches.jobMeta as Readonly<Record<string, TalentJobMeta>>;
export const TALENT_BRANCHES_BY_JOB = branches.branches as Readonly<Record<string, readonly TalentBranchDefinition[]>>;

/** 以原有節點識別碼查找天賦定義。 */
export const TALENT_CATALOG = {
  ...talents.nodes, ...secondJobTalents.nodes,
} as Readonly<Record<string, TalentNodeDefinition>>;

/** 確認節點的戰鬥效果是否需要 S2 技能池。 */
export function isSecondJobTalent(id: string): boolean {
  return Object.hasOwn(secondJobTalents.nodes, id);
}
