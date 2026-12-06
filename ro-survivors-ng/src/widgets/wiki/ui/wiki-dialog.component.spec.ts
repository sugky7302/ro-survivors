import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ACHIEVEMENT_CATALOG, ACHIEVEMENT_CATEGORIES } from '@entities/achievement';
import { COSMETIC_KILL_GOAL } from '@entities/cosmetics';
import { PET_CATALOG, PET_INTIMACY_TIERS } from '@entities/pet';
import { STAGES } from '@entities/stage';
import { AssetManifestService } from '@shared/lib/assets';
import { TranslateService } from '@shared/lib/i18n';
import { expect, it } from 'vitest';
import { WikiDialogComponent } from './wiki-dialog.component';

it('E 寵物章依原作 it() 與 Re() 格式化掉落率與加成倍率', async () => {
  const fixture = TestBed.createComponent(WikiDialogComponent);
  const wiki = fixture.componentInstance;
  const i18n = TestBed.inject(TranslateService);

  await i18n.setLocale('es');
  expect(wiki.petEggArgs()).toEqual({ 0: '0,10%', 1: '1,0%' });
  expect(wiki.petIntimacyArgs()).toEqual({ 0: '200', 1: '1,5', 2: '5' });

  await i18n.setLocale('zh-TW');
  expect(wiki.petEggArgs()).toEqual({ 0: '0.10%', 1: '1.0%' });
  expect(wiki.petIntimacyArgs()).toEqual({ 0: '200', 1: '1.5', 2: '5' });
});

it('百科顯示單機廣場 NPC、寵物親密度及成就點數', async () => {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: AssetManifestService, useValue: { base: () => 'assets/', load: async () => ({ sprites: {} }) } },
    ],
  });
  const fixture = TestBed.createComponent(WikiDialogComponent);
  const element: HTMLElement = fixture.nativeElement;
  await TestBed.inject(TranslateService).setLocale('zh-TW');

  fixture.detectChanges();
  expect(element.querySelectorAll('.wk-nav-card')).toHaveLength(20);
  expect(element.querySelectorAll('.wk-step-card')).toHaveLength(7);
  expect(element.querySelector('.wk-banner h3')?.textContent).toContain('歡迎來到圖書館');

  fixture.componentRef.setInput('initialSection', 'stages');
  fixture.detectChanges();
  expect(element.querySelectorAll('.wk-stage')).toHaveLength(STAGES.filter(({ season }) => !season).length);
  expect(element.querySelector('.wk-stage-mvp canvas')).not.toBeNull();

  fixture.componentRef.setInput('initialSection', 'plaza');
  fixture.detectChanges();
  expect(element.querySelectorAll('.wk-npc')).toHaveLength(12);
  expect(element.querySelector('.wk-npc')?.textContent).toContain('遠征隊長');
  expect(element.textContent).toContain('每個角色可儲存 3 組預設組合');
  expect(element.textContent).not.toContain('需要帳號');
  expect(element.textContent).toContain('武器商人');
  expect(element.textContent).toContain('卡普拉點數');
  expect(element.textContent).not.toContain('排行榜');

  fixture.componentRef.setInput('initialSection', 'pets');
  fixture.detectChanges();
  expect(element.querySelectorAll('.wk-pet')).toHaveLength(PET_CATALOG.filter(({ secret }) => !secret).length);
  expect(element.querySelectorAll('.wk-compact tbody tr')).toHaveLength(PET_INTIMACY_TIERS.length);
  expect(element.querySelectorAll('.wk-compact tbody th')[1].textContent?.trim()).toBe('Cordial');
  expect(element.querySelector('.wk-pet.evo .wk-pet-how')?.textContent).toContain('進化');

  fixture.componentRef.setInput('initialSection', 'more');
  fixture.detectChanges();
  expect(COSMETIC_KILL_GOAL).toBe(200);
  expect(element.textContent).toContain(`擊敗每個關卡首領 ${COSMETIC_KILL_GOAL} 次`);
  const rows = element.querySelectorAll<HTMLTableRowElement>('.wk-compact tbody tr');
  expect(rows).toHaveLength(ACHIEVEMENT_CATEGORIES.length);
  const firstCategory = ACHIEVEMENT_CATALOG.filter(({ category }) => category === ACHIEVEMENT_CATEGORIES[0].id);
  expect(rows[0].cells[1].textContent?.trim()).toBe(String(firstCategory.length));
  expect(rows[0].cells[2].textContent?.trim()).toBe(String(firstCategory.reduce((sum, { points }) => sum + points, 0)));
});
