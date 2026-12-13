import { TestBed } from '@angular/core/testing';
import { TranslateService } from '@web/adapters/locale';
import { LOCAL_STORAGE_PORT } from '@web/adapters/storage';
import { expect, it, vi } from 'vitest';
import { LegalNoticeComponent } from './legal-notice.component';
import { useLocaleFixtures } from '@web/adapters/locale/testing';

useLocaleFixtures();

it('B6 法律聲明與製作名單隨語系顯示文件，未提供的語系使用英文', async () => {
  TestBed.configureTestingModule({ providers: [{ provide: LOCAL_STORAGE_PORT, useValue: { read: () => null, write: vi.fn() } }] });
  const fixture = TestBed.createComponent(LegalNoticeComponent);
  const i18n = TestBed.inject(TranslateService);
  await i18n.preloadDomains(['title']);
  const root: HTMLElement = fixture.nativeElement;
  for (const [locale, articleLang, storage, licenses] of [
    ['es', 'es', 'El navegador guarda', 'recursos de terceros'],
    ['zh-TW', 'zh-TW', '瀏覽器會在這台裝置', '第三方素材適用各自的原始授權'],
    ['ja', 'en', 'Your browser stores', 'Third-party assets'],
    ['pt-BR', 'en', 'Your browser stores', 'Third-party assets'],
  ] as const) {
    await i18n.setLocale(locale);
    fixture.detectChanges();
    expect(root.querySelector('article')?.lang).toBe(articleLang);
    expect(root.textContent).toContain(storage);
    expect(root.textContent).toContain(licenses);
    expect(root.textContent).toContain('Gravity Co., Ltd.');
    expect(root.textContent).toContain('Reven4nt');
  }
  fixture.componentRef.setInput('credits', true);
  fixture.componentRef.setInput('requestedLanguage', 'zh-TW');
  fixture.detectChanges();
  expect(root.querySelector('article')?.lang).toBe('zh-TW');
  expect(root.textContent).toContain('Reven4nt');
  expect(root.textContent).toContain('SoundTeMP');
});
