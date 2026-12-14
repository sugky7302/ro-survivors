import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { TranslateService } from '@web/adapters/locale';
import { useLocaleFixtures } from '@web/adapters/locale/testing';
import { JobId, getJob, jobTranslationKey } from '@game/jobs';

useLocaleFixtures();

describe('職業語系', () => {
  it('職業的譯名與素質視窗名稱都使用語言 key，不再顯示英文原名', async () => {
    const i18n = TestBed.inject(TranslateService);
    await i18n.preloadDomains(['job']);
    await i18n.setLocale('zh-TW');
    const bard = getJob(JobId.Bard)!;
    expect(i18n.t(jobTranslationKey(bard, 'femaleName'))).toBe('舞孃');
    expect(i18n.t(jobTranslationKey(bard))).toBe('吟遊詩人');
    expect(i18n.t(bard.statWindowNameKey)).toBe('吟遊詩人');
    const mage = getJob(JobId.Mage)!;
    expect(i18n.t(mage.statWindowNameKey)).toBe('魔法師');
    const knight = getJob(JobId.Knight)!;
    expect(jobTranslationKey(knight, 'femaleName')).toBe(jobTranslationKey(knight));
  });
});
