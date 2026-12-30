import { TestBed } from '@angular/core/testing';
import { TranslateService } from '@web/adapters/locale';
import { useLocaleFixtures } from '@web/adapters/locale/testing';
import { expect, it } from 'vitest';
import { DifficultyCardsComponent } from './difficulty-cards.component';

useLocaleFixtures();

it('四種難度與誓約分組，僅地獄 可勾選誓約，離開後清除勾選', async () => {
  const locale = TestBed.inject(TranslateService);
  await locale.preloadDomains(['settings', 'stage']);
  await locale.setLocale('zh-TW');
  const fixture = TestBed.createComponent(DifficultyCardsComponent);
  fixture.detectChanges();
  const root: HTMLElement = fixture.nativeElement;
  const levels = root.querySelector('[role="radiogroup"]')!;
  const oaths = root.querySelector('[role="group"][aria-label="誓約"]');
  expect(oaths).toBeTruthy();
  expect(levels.contains(oaths)).toBe(false);
  expect(oaths!.querySelectorAll('input[type="checkbox"]:disabled')).toHaveLength(4);

  levels.querySelector<HTMLButtonElement>('[data-level="hell6"]')!.click();
  fixture.detectChanges();
  expect([...levels.querySelectorAll('[role="radio"] strong')].map(node => node.textContent))
    .toEqual(['普通', '困難', '噩夢', '地獄']);
  expect(oaths!.querySelectorAll('input[type="checkbox"]:enabled')).toHaveLength(4);
  const boss = oaths!.querySelector<HTMLInputElement>('[data-rule="bossUp"]')!;
  boss.click();
  fixture.detectChanges();
  expect(fixture.componentInstance.config().bossUp).toBe(1);

  levels.querySelector<HTMLButtonElement>('[data-level="normal"]')!.click();
  fixture.detectChanges();
  expect(boss.checked).toBe(false);
  expect(boss.disabled).toBe(true);
  expect(fixture.componentInstance.config().bossUp).toBe(0);
});

it('地獄 勾選三項誓約時，摘要分別顯示封頂獎勵與未封頂的計算結果', async () => {
  const locale = TestBed.inject(TranslateService);
  await locale.preloadDomains(['settings', 'stage']);
  await locale.setLocale('zh-TW');
  const fixture = TestBed.createComponent(DifficultyCardsComponent);
  fixture.detectChanges();
  const root: HTMLElement = fixture.nativeElement;
  root.querySelector<HTMLButtonElement>('[data-level="hell6"]')!.click();
  fixture.detectChanges();
  for (const rule of ['bossUp', 'revenge', 'totem']) {
    root.querySelector<HTMLInputElement>(`[data-rule="${rule}"]`)!.click();
    fixture.detectChanges();
  }
  const summary = root.querySelector('output')?.textContent;
  expect(summary).toContain('×3.00');
  expect(summary).toContain('×3.50');
  expect(summary).toContain('×2.50 × 1.60 = ×4.00');
  expect(summary).toContain('已達倍率上限');
});
