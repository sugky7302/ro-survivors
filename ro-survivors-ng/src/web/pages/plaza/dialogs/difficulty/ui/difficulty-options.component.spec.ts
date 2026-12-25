import { TestBed } from '@angular/core/testing';
import { TranslateService } from '@web/adapters/locale';
import { useLocaleFixtures } from '@web/adapters/locale/testing';
import { expect, it } from 'vitest';
import { DifficultyOptionsComponent } from './difficulty-options.component';

useLocaleFixtures();

it('節奏與選卡時間有獨立群組名稱，調整節奏不會改動選卡時間', async () => {
  const locale = TestBed.inject(TranslateService);
  await locale.preloadDomains(['settings', 'stage']);
  await locale.setLocale('zh-TW');
  const fixture = TestBed.createComponent(DifficultyOptionsComponent);
  fixture.detectChanges();
  const root: HTMLElement = fixture.nativeElement;
  const pace = root.querySelector('[role="group"][aria-label="節奏"]');
  const picker = root.querySelector('[role="group"][aria-label="選卡時間"]');
  expect(pace).toBeTruthy();
  expect(picker).toBeTruthy();
  const original = picker!.querySelector('[aria-pressed="true"]')?.textContent;
  pace!.querySelector<HTMLButtonElement>('[data-pace="2"]')!.click();
  fixture.detectChanges();
  expect(pace!.querySelector('[aria-pressed="true"]')?.textContent).toBe('×2');
  expect(picker!.querySelector('[aria-pressed="true"]')?.textContent).toBe(original);
});
