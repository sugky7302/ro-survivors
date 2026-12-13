import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ExpandedContentSetting } from '@web/adapters/settings';
import { AssetManifestService } from '@web/adapters/assets';
import { WIKI_TRANSLATION_DOMAINS } from '../model/wiki-translations';
import { TranslateService } from '@web/adapters/locale';
import { expect, it } from 'vitest';
import { WikiDialogComponent } from './wiki-dialog.component';
import { useLocaleFixtures } from '@web/adapters/locale/testing';

useLocaleFixtures();

it('百科關卡顯示原作解鎖標籤，擴充關卡顯示本地化的前置頭目名稱', async () => {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: AssetManifestService, useValue: { base: () => 'assets/', load: async () => ({ sprites: {} }) } },
    ],
  });
  const fixture = TestBed.createComponent(WikiDialogComponent);
  await TestBed.inject(TranslateService).preloadDomains(WIKI_TRANSLATION_DOMAINS);
  await TestBed.inject(TranslateService).setLocale('zh-TW');
  const expanded = TestBed.inject(ExpandedContentSetting);
  expanded.setEnabled(false);
  fixture.componentRef.setInput('initialSection', 'stages');
  fixture.detectChanges();

  const wiki: HTMLElement = fixture.nativeElement;
  const labels = (stage: string) => [...wiki.querySelectorAll('[data-stage="' + stage + '"] .stg-req')]
    .map((element) => element.textContent?.trim());

  expect(labels('prontera')).toEqual(['一開始就開放']);
  expect(wiki.querySelectorAll('.wk-stage .wk-stage-level')[0]?.textContent).toContain('Lv 1');
  expect([...wiki.querySelectorAll('.wk-stage')][1]?.querySelector('.wk-stage-requirements')?.textContent)
    .toContain('普隆德拉原野的 MVP');
  expect([...wiki.querySelectorAll('.wk-stage')][1]?.querySelector('.wk-stage-requirements')?.textContent)
    .toContain('GS 20');

  expanded.setEnabled(true);
  fixture.detectChanges();
  expect(labels('orc_village')).toEqual(['擊敗 巴風特', 'GS 770']);
  expect(labels('toy_factory')).toEqual(['擊敗 獸人英雄', 'GS 905']);
});
