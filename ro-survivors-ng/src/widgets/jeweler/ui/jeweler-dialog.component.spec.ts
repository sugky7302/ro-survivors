import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { normalizeAccountStash } from '@entities/account-stash';
import { createCharacter, DEFAULT_CHARACTER_LOOK, initialStats } from '@entities/character';
import { TranslateService } from '@shared/lib/i18n';
import { JewelerDialogComponent } from './jeweler-dialog.component';

const hero = createCharacter(
  { name: 'Marina', job: 'swordsman', slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats() },
  { id: 'jw-hero', characters: [], createdAt: 0 },
);

describe('JewelerDialogComponent', () => {
  it('無第 3 階裝備與寶石時隱藏製作／粉碎分頁與錢包，顯示原作提示句', async () => {
    const i18n = TestBed.inject(TranslateService);
    await i18n.setLocale('zh-TW');
    const fixture = TestBed.createComponent(JewelerDialogComponent);
    fixture.componentRef.setInput('character', hero);
    fixture.componentRef.setInput('stash', normalizeAccountStash({ kafra: 256, inventory: [] }));
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const tabs = Array.from(el.querySelectorAll('#jw-tabs button')).map((b) =>
      b.textContent?.trim(),
    );
    expect(tabs).toEqual(['鑲嵌']);
    expect(el.querySelector('#jw-wallet')).toBeNull();
    expect(el.querySelector('.jw-empty')?.textContent?.trim()).toBe(
      '你沒有第 3 階裝備。只有第 3 階關卡的裝備有寶石孔。',
    );
    expect(el.querySelector('.jw-split')).toBeNull();
  });

  it('擁有第 3 階裝備或寶石粉時顯示全部三個分頁與錢包', async () => {
    const i18n = TestBed.inject(TranslateService);
    await i18n.setLocale('zh-TW');
    const fixture = TestBed.createComponent(JewelerDialogComponent);
    fixture.componentRef.setInput('character', hero);
    fixture.componentRef.setInput(
      'stash',
      normalizeAccountStash({ kafra: 500, dust: 12, inventory: [] }),
    );
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const tabs = Array.from(el.querySelectorAll('#jw-tabs button')).map((b) =>
      b.textContent?.trim(),
    );
    expect(tabs).toEqual(['鑲嵌', '製作', '粉碎']);
    expect(el.querySelector('#jw-wallet')?.textContent).toContain('12');
  });
});
