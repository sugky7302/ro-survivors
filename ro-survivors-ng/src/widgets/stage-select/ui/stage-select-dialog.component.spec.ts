import { TestBed } from '@angular/core/testing';
import { normalizeCharacter } from '@entities/character';
import { TranslateService, type Locale } from '@shared/lib/i18n';
import { LOCAL_STORAGE_PORT, createBrowserStorage } from '@shared/lib/storage';
import { expect, it } from 'vitest';
import { StageSelectDialogComponent } from './stage-select-dialog.component';

it('切換語系時更新關卡名稱和地點', async () => {
  TestBed.configureTestingModule({
    providers: [{ provide: LOCAL_STORAGE_PORT, useValue: createBrowserStorage(() => sessionStorage) }],
  });
  const i18n = TestBed.inject(TranslateService);
  const fixture = TestBed.createComponent(StageSelectDialogComponent);
  fixture.componentRef.setInput('character', normalizeCharacter({
    id: 'stage-locale-test', name: 'Test', slot: 0, job: 'swordsman', record: {},
    look: { gender: 'm', cloth: 0, hair: 1, hairColor: 0 },
  }));

  const labels: readonly [Locale, string, string][] = [
    ['zh-TW', '普隆德拉原野', '普隆德拉南方'],
    ['es', 'Campos de Prontera', 'Al sur de Prontera'],
    ['en', 'Prontera Fields', 'South of Prontera'],
  ];
  const root: HTMLElement = fixture.nativeElement;
  for (const [locale, name, place] of labels) {
    await i18n.setLocale(locale);
    fixture.detectChanges();
    expect(root.querySelector('[data-stage="prontera"] b')?.textContent?.trim()).toBe(name);
    expect(root.querySelector('.banner-overlay h3')?.textContent?.trim()).toBe(name);
    expect(root.querySelector('.banner-overlay span')?.textContent?.trim()).toBe(`${place} · Lv 1–8 · Tier 1`);
  }
});
