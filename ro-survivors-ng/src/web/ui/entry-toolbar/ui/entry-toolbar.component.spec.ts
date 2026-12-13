import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslateService } from '@web/adapters/locale';
import { LOCAL_STORAGE_PORT } from '@web/adapters/storage';
import { describe, expect, it, vi } from 'vitest';
import { EntryToolbarComponent } from './entry-toolbar.component';

describe('EntryToolbarComponent', () => {
  async function createSut(initialLocale: 'es' | 'zh-TW' = 'zh-TW') {
    const store = new Map<string, string>();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: LOCAL_STORAGE_PORT,
          useValue: {
            keys: () => [...store.keys()],
            read: (k: string) => store.get(k) ?? null,
            write: (k: string, v: string) => store.set(k, v),
            remove: (k: string) => store.delete(k),
          },
        },
      ],
    });
    const i18n = TestBed.inject(TranslateService);
    await i18n.setLocale(initialLocale);
    const fixture = TestBed.createComponent(EntryToolbarComponent);
    fixture.detectChanges();
    return { fixture, i18n, root: fixture.nativeElement as HTMLElement };
  }

  it('顯示目前語系縮寫，點擊可展開下拉並切換語系，按 Esc 或點外部可關閉', async () => {
    const { fixture, i18n, root } = await createSut('zh-TW');
    const langBtn = root.querySelector<HTMLButtonElement>('.sp-lang-btn')!;
    expect(langBtn.textContent?.trim()).toBe('ZH-TW');
    expect(langBtn.getAttribute('aria-expanded')).toBe('false');
    expect(root.querySelector('.sp-lang-list')).toBeNull();

    // 展開下拉並點選 Español
    langBtn.click();
    fixture.detectChanges();
    expect(langBtn.getAttribute('aria-expanded')).toBe('true');
    const options = root.querySelectorAll<HTMLLIElement>('.sp-lang-list li[role="option"]');
    expect(options).toHaveLength(5);

    root.querySelector<HTMLLIElement>('.sp-lang-list li[data-lang="es"]')!.click();
    await vi.waitFor(() => expect(i18n.locale()).toBe('es'));
    fixture.detectChanges();
    expect(langBtn.textContent?.trim()).toBe('ES');
    expect(root.querySelector('.sp-lang-list')).toBeNull();

    // 鍵盤 ArrowDown 開啟，Esc 關閉
    langBtn.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    fixture.detectChanges();
    const list = root.querySelector<HTMLUListElement>('.sp-lang-list')!;
    expect(list).toBeTruthy();
    list.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();
    expect(root.querySelector('.sp-lang-list')).toBeNull();

    // 展開後點擊外部關閉
    langBtn.click();
    fixture.detectChanges();
    expect(root.querySelector('.sp-lang-list')).toBeTruthy();
    document.body.click();
    fixture.detectChanges();
    expect(root.querySelector('.sp-lang-list')).toBeNull();

    fixture.destroy();
  });

  it('鍵盤方向鍵與 Enter 可於語系清單內切換語系', async () => {
    const { fixture, i18n, root } = await createSut('es');
    const langBtn = root.querySelector<HTMLButtonElement>('.sp-lang-btn')!;
    langBtn.click();
    fixture.detectChanges();
    await Promise.resolve();

    const list = root.querySelector<HTMLUListElement>('.sp-lang-list')!;
    // 從 es (index 0) 按 ArrowDown 移到 en (index 1) 並按 Enter
    list.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    list.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await vi.waitFor(() => expect(i18n.locale()).toBe('en'));
    fixture.detectChanges();
    expect(langBtn.textContent?.trim()).toBe('EN');
    expect(root.querySelector('.sp-lang-list')).toBeNull();

    fixture.destroy();
  });
});
