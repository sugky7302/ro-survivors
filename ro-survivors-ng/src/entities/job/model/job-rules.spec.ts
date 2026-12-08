import { describe, expect, it } from 'vitest';
import { getBaseJob, getFirstJobs, getJob, getSecondJobs, getStartSkill, isJobId, isSecondJob } from './job-rules';

import { JOBS } from './data/jobs.data';
import { JobId } from './job';

describe('job-rules', () => {
  it('職業 ID 完整對應現有資料，novice 仍屬於舊存檔識別碼', () => {
    expect(Object.values(JobId).slice().sort()).toEqual(JOBS.map(({ id }) => id).sort());
    expect(isJobId('novice')).toBe(false);
  });

  it('收錄 9 個一轉與 14 個二轉', () => {
    expect(getFirstJobs()).toHaveLength(9);
    expect(getFirstJobs().filter((j) => j.rank === 2)).toHaveLength(0);
  });

  it('getJob 依 id 查詢', () => {
    expect(getJob('swordsman')?.hp).toBe(130);
    expect(getJob('swordsman')?.start).toBe('bash');
  });

  it('isSecondJob 區分一轉與二轉', () => {
    expect(isSecondJob('swordsman')).toBe(false);
    expect(isSecondJob('knight')).toBe(true);
  });

  it('getBaseJob 回傳二轉來源', () => {
    expect(getBaseJob('knight')).toBe('swordsman');
    expect(getBaseJob('swordsman')).toBeUndefined();
  });

  it('getSecondJobs 回傳一轉的全部二轉', () => {
    expect(getSecondJobs('swordsman').map((j) => j.id).sort()).toEqual(['crusader', 'knight']);
    expect(getSecondJobs('taekwon').map((j) => j.id).sort()).toEqual(['soul_linker', 'star_gladiator']);
  });

  it('Bard 的女性名為 Dancer', () => {
    expect(getJob('bard')?.nameF).toBe('Dancer');
  });

  it('getStartSkill 回傳起始武器技能', () => {
    expect(getStartSkill('mage')).toBe('firebolt');
    expect(getStartSkill('gunslinger')).toBe('triple_action');
  });
});
