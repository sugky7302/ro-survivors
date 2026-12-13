import { expect, it } from 'vitest';
import { CHARACTER_JOB_REFERENCES } from '../characters';
import { getSkill } from '../skills';
import { JobId } from './job.constants';
import { getJob, getStartSkill } from './jobs.rules';

it('建角、存檔和職業目錄共用所有職業與起始技能', () => {
  expect(CHARACTER_JOB_REFERENCES.map(job => job.id).sort()).toEqual(Object.values(JobId).sort());
  for (const { id, rank, tier, scaling, base } of CHARACTER_JOB_REFERENCES) {
    const job = getJob(id);
    expect(job, id).toMatchObject({ rank, tier, scaling });
    expect(job?.base, id).toBe(base);
    const skill = getStartSkill(id);
    expect(skill && getSkill(skill)?.id, id).toBe(job?.start);
  }
});
