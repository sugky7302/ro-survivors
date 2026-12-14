import type { AdvancedProfile } from '../characters/advancement';
import type { JobId } from '../jobs/job.constants';
import { meetsSpecConstraint } from '../talents/talent.rules';
import { TALENT_CATALOG } from '../talents/talents.catalog';
import { matchesTalentRoute } from './advanced-skills.catalog';
import { getJobSkillPool } from './job-skill-pool.catalog';

const sources = Object.values(TALENT_CATALOG).filter(node => node.learn);

/** 以節點資料取得職業歸屬，不要求投點。省略角色時列出圖鑑的全部專精與進階路線。 */
export function jobSkillIds(job: JobId, hero?: AdvancedProfile): readonly string[] {
  const ids = new Set(getJobSkillPool(job));
  for (const node of sources) {
    if (node.job !== job || !node.learn) continue;
    if (hero && (!matchesTalentRoute(node, hero) || !meetsSpecConstraint(node, hero.spec, hero))) continue;
    ids.add(node.learn);
  }
  return [...ids];
}
