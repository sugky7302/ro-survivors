import { getFirstJobs, getSecondJobs } from '@entities/job';
import { expect, it } from 'vitest';
import { promotionPracticeBranches } from './promotion-trial';

it('每個二轉職業具備三條專精，各有兩個可查譯文的練習技能', () => {
  const secondJobs = getFirstJobs().flatMap(({ id }) => getSecondJobs(id));
  expect(secondJobs).toHaveLength(14);
  for (const { id } of secondJobs) {
    const branches = promotionPracticeBranches(id);
    expect(branches, id).toHaveLength(3);
    for (const branch of branches) {
      expect(branch.skills, branch.nameKey).toHaveLength(2);
      for (const { nameKey, descriptionKey } of branch.skills) {
        expect(nameKey).toMatch(/^skill\./u);
        expect(descriptionKey).toMatch(/^skill\./u);
      }
    }
  }
});
