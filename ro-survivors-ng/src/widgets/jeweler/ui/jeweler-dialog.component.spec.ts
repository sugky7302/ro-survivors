import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { normalizeAccountStash } from '@entities/account-stash';
import { TranslateService } from '@shared/lib/i18n';
import { JewelerDialogComponent } from './jeweler-dialog.component';
import { useLocaleFixtures } from '@shared/lib/i18n/testing';

useLocaleFixtures();

describe('JewelerDialogComponent', () => {
  it('沒有可用材料時顯示取得寶石的提示', async () => {
    const i18n = TestBed.inject(TranslateService);
    await i18n.setLocale('zh-TW');
    await i18n.preloadDomains(['npc']);
    const fixture = TestBed.createComponent(JewelerDialogComponent);
    fixture.componentRef.setInput('stash', normalizeAccountStash({ kafra: 256, inventory: [] }));
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const tabs = Array.from(el.querySelectorAll('#jw-tabs button')).map((b) =>
      b.textContent?.trim(),
    );
    expect(tabs).toEqual([]);
    expect(el.querySelector('#jw-wallet')).toBeNull();
    expect(el.querySelector('.jw-empty')?.textContent?.trim()).toBe(
      '你沒有寶石。綠色寶石會從第 3 階關卡的頭目身上掉落。',
    );
    expect(el.querySelector('.jw-hole-grid')).toBeNull();
  });

  it('有寶石粉時只顯示製作與粉碎分頁', async () => {
    const i18n = TestBed.inject(TranslateService);
    await i18n.setLocale('zh-TW');
    await i18n.preloadDomains(['npc']);
    const fixture = TestBed.createComponent(JewelerDialogComponent);
    fixture.componentRef.setInput(
      'stash',
      normalizeAccountStash({ kafra: 500, dust: 12, inventory: [] }),
    );
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const tabs = Array.from(el.querySelectorAll('#jw-tabs button')).map((b) =>
      b.textContent?.trim(),
    );
    expect(tabs).toEqual(['製作', '粉碎']);
    expect(el.querySelector('#jw-wallet')?.textContent).toContain('12');
  });

  it('粉碎分頁保留各級粉塵產量與高品質警示', async () => {
    const i18n = TestBed.inject(TranslateService);
    await i18n.setLocale('zh-TW');
    await i18n.preloadDomains(['npc']);
    const fixture = TestBed.createComponent(JewelerDialogComponent);

    const stash = normalizeAccountStash({
      kafra: 1200,
      dust: 0,
      inventory: [{ uid: 't3-wep', itemId: 1104, tier: 3, quality: 3, cards: [], jewels: ['g.str.2'] }],
      jewels: { 'g.str.0': 1, 'g.agi.1': 1, 'g.vit.2': 1, 'g.int.3': 1, 'g.dex.4': 1 },
    });
    fixture.componentRef.setInput('stash', stash);
    fixture.detectChanges();

    fixture.componentInstance.activeTab.set('break');
    fixture.componentInstance.breakSelection.set({
      'g.str.0': 1, 'g.agi.1': 1, 'g.vit.2': 1, 'g.int.3': 1, 'g.dex.4': 1,
    });
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(fixture.componentInstance.breakDustPreview()).toBe(20 + 40 + 70 + 100 + 160);
    expect(el.querySelector('.break-warn')).toBeTruthy();
    fixture.destroy();
  });
});
