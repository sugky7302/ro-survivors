import { TestBed } from '@angular/core/testing';
import { TranslateService } from '@web/adapters/locale';
import { useLocaleFixtures } from '@web/adapters/locale/testing';
import { LOCAL_STORAGE_PORT } from '@web/adapters/storage';
import { describe, expect, it, vi } from 'vitest';
import { hasUnreadMail, LETTER_IDS } from '../model/mail';
import { MailboxDialogComponent } from './mailbox-dialog.component';

useLocaleFixtures();

describe('ro-mailbox-dialog', () => {
  it('列出公告信與歡迎信，逐封讀完後取消未讀提示', async () => {
    const data = new Map<string, string>();
    const storage = {
      keys: () => [...data.keys()], read: (key: string) => data.get(key) ?? null,
      write: (key: string, value: string) => void data.set(key, value), remove: (key: string) => void data.delete(key),
    };
    TestBed.configureTestingModule({ providers: [{ provide: LOCAL_STORAGE_PORT, useValue: storage }] });
    const i18n = TestBed.inject(TranslateService);
    await i18n.setLocale('zh-TW');
    await i18n.preloadDomains(['npc']);
    const fixture = TestBed.createComponent(MailboxDialogComponent);
    const root: HTMLElement = fixture.nativeElement;
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(root.querySelectorAll('[data-letter]')).toHaveLength(LETTER_IDS.length);
    });
    for (const button of root.querySelectorAll<HTMLButtonElement>('[data-letter]')) button.click();
    fixture.detectChanges();
    expect(root.querySelector('article h3')?.textContent).toContain('郵差');
    expect(hasUnreadMail(storage)).toBe(false);
  });
});
