import { TestBed } from '@angular/core/testing';
import { TranslateService } from '@shared/lib/i18n';
import { useLocaleFixtures } from '@shared/lib/i18n/testing';
import { createBrowserStorage, LOCAL_STORAGE_PORT } from '@shared/lib/storage';
import { afterEach, expect, it, vi } from 'vitest';
import { PromotionTrialComponent } from './promotion-trial.component';

useLocaleFixtures();
afterEach(() => sessionStorage.clear());

it.each([
  ['zh-TW', 'wizard', 'equipment.1602.name'],
  ['en', 'hunter', 'equipment.1702.name'],
  ['es', 'knight', 'equipment.1104.name'],
  ['pt-BR', 'alchemist', 'equipment.1302.name'],
  ['ja', 'assassin', 'equipment.1258.name'],
] as const)('以 %s 顯示 %s 練習底材的品名和欄位，並提供領取操作', async (locale, job, nameKey) => {
  TestBed.configureTestingModule({ providers: [
    { provide: LOCAL_STORAGE_PORT, useValue: createBrowserStorage(() => sessionStorage) },
  ] });
  const i18n = TestBed.inject(TranslateService);
  await i18n.preloadDomains(['job', 'talent', 'skill', 'equipment']);
  await i18n.setLocale(locale);

  const dialog = HTMLDialogElement.prototype;
  const original = Object.getOwnPropertyDescriptor(dialog, 'showModal');
  Object.defineProperty(dialog, 'showModal', { configurable: true, value(this: HTMLDialogElement) { this.open = true; } });
  try {
    const fixture = TestBed.createComponent(PromotionTrialComponent);
    fixture.componentRef.setInput('promotion', job);
    fixture.componentRef.setInput('nameKey', `job.${job}.name`);
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    for (const selector of ['.trial-branches button', '.trial-actions .primary', '.trial-branches button', 'button.primary']) {
      root.querySelector<HTMLButtonElement>(selector)!.click();
      fixture.detectChanges();
    }

    const actions = root.querySelectorAll<HTMLButtonElement>('.trial-actions:not(.trial-footer) button');
    expect(actions).toHaveLength(2);
    const gear = actions[1];
    expect(gear.textContent).toContain(i18n.t(nameKey));
    expect(gear.textContent).toContain(i18n.t('equipment.slot.weapon'));
    expect(gear.textContent).not.toMatch(/equipment\.|\{(?:item|slot)\}/u);
    const finished = vi.fn();
    fixture.componentInstance.finished.subscribe(finished);
    gear.click();
    expect(finished).toHaveBeenCalledWith('gear');
  } finally {
    if (original) Object.defineProperty(dialog, 'showModal', original);
    else Reflect.deleteProperty(dialog, 'showModal');
  }
});
