import { describe, expect, it } from 'vitest';
import { getFirstJobs, getStartSkill } from '../jobs/jobs.rules';

import { ACTIVE_SKILL_SPECS } from './skill-specs.catalog';

describe('一轉職業的起始技能', () => {
  it('9 個一轉職業都有起始技能，且戰鬥中有對應的主動技能規格', () => {
    const firstJobs = getFirstJobs();
    expect(firstJobs).toHaveLength(9);
    for (const job of firstJobs) {
      const skillId = getStartSkill(job.id);
      expect(skillId, `${job.id} 缺起始技能`).toBeTruthy();
      expect(ACTIVE_SKILL_SPECS[skillId!], `${job.id} 的起始技能 ${skillId} 沒有戰鬥規格`).toBeTruthy();
    }
  });
});
