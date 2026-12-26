import { ADVANCED_TALENTS } from '../skills/advanced-skills.catalog';
import { GUNPOWDER_BASH } from './gunpowder-bash';
import branches from './data/talent-branches.data.json';
import talents from './data/talents.data.json';
import secondJobTalents from './data/second-job-talents.data.json';
import type { TalentBranchDefinition, TalentJobMeta } from './talent-branches.schema';
import type { TalentNodeDefinition } from './talents.schema';

/** 天賦樹的配點條件與視圖欄寬常數。 */
export const TALENT_POINTS_PER_ROW = branches.pointsPerRow;
export const TALENT_MIN_COLUMNS = branches.minColumns;
export const TALENT_RANK_POINT_CAPS: Readonly<Record<number, number>> = branches.rankPointCaps;

/** 依職業索引的血統和分支。資料已於建置時驗證。 */
export const TALENT_JOB_META = branches.jobMeta as Readonly<Record<string, TalentJobMeta>>;
export const TALENT_BRANCHES_BY_JOB = branches.branches as Readonly<Record<string, readonly TalentBranchDefinition[]>>;

const standardNodes = { ...talents.nodes, ...secondJobTalents.nodes };
const nextColumn = new Map<string, number>();
for (const node of Object.values(standardNodes)) {
  nextColumn.set(node.job, Math.max(nextColumn.get(node.job) ?? 4, Math.ceil(node.col) + 1));
}

/** 進階天賦使用各職業原樹右側的空欄，不與既有節點重疊。 */
export const TALENT_CATALOG = {
  ...standardNodes,
  [GUNPOWDER_BASH.id]: GUNPOWDER_BASH,
  'mage.2.echo': {
    id: 'mage.2.echo', job: 'mage', branch: 2, row: 0, col: 5, maxRank: 1,
    icon: 'mg_soulstrike', nameKey: 'talent.echo.name', descriptionKeys: ['talent.echo.description.1'],
  },
  'mage.2.resonance': {
    id: 'mage.2.resonance', job: 'mage', branch: 2, row: 0, col: 4, maxRank: 1,
    icon: 'wz_icewall', nameKey: 'talent.resonance.name', descriptionKeys: ['talent.resonance.description.1'],
  },
  ...Object.fromEntries(Object.values(ADVANCED_TALENTS).map(node => [
    node.id, { ...node, col: nextColumn.get(node.job) ?? node.col },
  ])),
} as Readonly<Record<string, TalentNodeDefinition>>;

/** 確認節點的戰鬥效果是否需要 S2 技能池。 */
export function isSecondJobTalent(id: string): boolean {
  return Object.hasOwn(secondJobTalents.nodes, id);
}
