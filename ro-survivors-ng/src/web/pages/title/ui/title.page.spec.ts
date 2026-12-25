import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { describe, expect, it, vi } from 'vitest';
import { AssetManifestService } from '@web/adapters/assets';
import { TranslateService } from '@web/adapters/locale';
import { LOCAL_STORAGE_PORT } from '@web/adapters/storage';
import { APP_BUILD_INFO } from '@web/ui/controls';
import { MenuAudio } from '@web/adapters/settings';
import { TitlePageComponent } from './title.page';
import { useLocaleFixtures } from '@web/adapters/locale/testing';

useLocaleFixtures();

describe('標題入口', () => {
  it('B1 載入失敗顯示錯誤與重試，就緒後只要求進入選角一次', async () => {
    const load = vi.fn<() => Promise<unknown>>().mockRejectedValue(new Error('素材無法載入'));
    const storage = { keys: () => [], read: () => null, write: vi.fn(), remove: vi.fn() };
    const audio = { start: vi.fn(), stop: vi.fn() };
    const context = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    try {
      await TestBed.configureTestingModule({
        imports: [TitlePageComponent],
        providers: [
          provideRouter([]),
          { provide: AssetManifestService, useValue: { load, base: () => 'assets/' } },
          { provide: LOCAL_STORAGE_PORT, useValue: storage },
          { provide: MenuAudio, useValue: audio },
        ],
      }).compileComponents();
      await TestBed.inject(TranslateService).preloadDomains(['title']);
      const fixture = TestBed.createComponent(TitlePageComponent);
      const host = fixture.nativeElement as HTMLElement;
      const navigation = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
      expect(host.querySelector('[role="status"]')?.textContent).toContain('遊戲無法載入');
      const retry = host.querySelector<HTMLButtonElement>('.sp-submit');
      expect(retry?.textContent?.trim()).toBe('重試');
      load.mockResolvedValue({ sprites: {} });
      retry?.click();
      await fixture.whenStable();
      fixture.detectChanges();
      const play = host.querySelector<HTMLButtonElement>('.sp-submit');
      expect(play?.disabled).toBe(false);
      play?.click();
      play?.click();
      expect(navigation).toHaveBeenCalledExactlyOnceWith(['/characters']);
      expect(audio.start).toHaveBeenCalledTimes(1);
      fixture.destroy();
    } finally {
      context.mockRestore();
    }
  });

  it('使用共用標誌、從 APP_BUILD_INFO 格式化 #sp-version，並顯示原作法務與原作者署名', async () => {
    const storage = { keys: () => [], read: () => null, write: vi.fn(), remove: vi.fn() };
    const context = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    try {
      await TestBed.configureTestingModule({
        imports: [TitlePageComponent],
        providers: [
          provideRouter([]),
          {
            provide: AssetManifestService,
            useValue: { load: async () => ({ sprites: {} }), base: () => 'assets/' },
          },
          { provide: LOCAL_STORAGE_PORT, useValue: storage },
          { provide: MenuAudio, useValue: { start: vi.fn(), stop: vi.fn() } },
          {
            provide: APP_BUILD_INFO,
            useValue: { version: '0.4.0', commit: 'abc1234' },
          },
        ],
      }).compileComponents();
      await TestBed.inject(TranslateService).preloadDomains(['title']);
      const fixture = TestBed.createComponent(TitlePageComponent);
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();

      const host = fixture.nativeElement as HTMLElement;
      expect(host.querySelector('ro-brand .brand-ro')?.textContent?.trim()).toBe('RO');
      expect(host.querySelector('ro-brand .brand-sub')?.textContent?.trim()).toBe('Survivors');
      expect(host.querySelector('#sp-version')?.textContent?.trim()).toBe('v0.4.0 · abc1234');
      expect(host.querySelector('app-entry-toolbar #news-btn')).toBeTruthy();
      expect(host.querySelectorAll('app-changelog')).toHaveLength(1);
      expect(host.querySelector('.sp-invitation')?.textContent).toContain('無需下載');
      // 開始按鈕直接放在場景上，不再包視窗；法務說明位於場景之外的頁尾。
      expect(host.querySelector('#sp-play')?.closest('ro-window')).toBeNull();
      expect(host.querySelector('.sp-scene .sp-foot')).toBeNull();
      expect(host.querySelector('#splash > .sp-foot')).toBeTruthy();
      expect(host.querySelector('.sp-legal')?.textContent).toContain('Gravity Co., Ltd.');
      expect(host.querySelector('.sp-meta')?.textContent).toContain('原作者為R大');
      fixture.destroy();
    } finally {
      context.mockRestore();
    }
  });

  it('資源載入期間顯示進度並停用開始操作，且入口可開啟法律摘要與前往製作名單', async () => {
    let resolveLoad!: (value: { sprites: Record<string, string> }) => void;
    const load = vi.fn(
      () =>
        new Promise<{ sprites: Record<string, string> }>((resolve) => {
          resolveLoad = resolve;
        }),
    );
    const storage = { keys: () => [], read: () => null, write: vi.fn(), remove: vi.fn() };
    const context = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    const proto = HTMLDialogElement.prototype;
    const nativeShow = Object.getOwnPropertyDescriptor(proto, 'showModal');
    const nativeClose = Object.getOwnPropertyDescriptor(proto, 'close');
    Object.defineProperty(proto, 'showModal', {
      configurable: true,
      value(this: HTMLDialogElement) {
        this.open = true;
      },
    });
    Object.defineProperty(proto, 'close', {
      configurable: true,
      value(this: HTMLDialogElement) {
        this.open = false;
      },
    });
    try {
      await TestBed.configureTestingModule({
        imports: [TitlePageComponent],
        providers: [
          provideRouter([]),
          { provide: AssetManifestService, useValue: { load, base: () => 'assets/' } },
          { provide: LOCAL_STORAGE_PORT, useValue: storage },
          { provide: MenuAudio, useValue: { start: vi.fn(), stop: vi.fn() } },
        ],
      }).compileComponents();
      await TestBed.inject(TranslateService).preloadDomains(['title']);
      const fixture = TestBed.createComponent(TitlePageComponent);
      const host = fixture.nativeElement as HTMLElement;
      fixture.detectChanges();

      // 載入期間顯示進度百分比且停用開始鈕
      const loadingBtn = host.querySelector<HTMLButtonElement>('#sp-play')!;
      expect(loadingBtn.disabled).toBe(true);
      expect(loadingBtn.textContent).toContain('0%');
      expect(loadingBtn.querySelector('.sp-fill')).toBeTruthy();

      // 法律摘要視窗與獨立頁／製作名單連結可從入口存取
      const legalBtn = host.querySelector<HTMLButtonElement>('#sp-legal-link')!;
      legalBtn.click();
      fixture.detectChanges();
      const legalDialog = host.querySelector<HTMLDialogElement>('dialog.legal-window')!;
      expect(legalDialog.open).toBe(true);
      expect(legalDialog.querySelector('a[href="/legal"]')).toBeTruthy();
      expect(host.querySelector('.sp-meta a[href="/credits"]')).toBeTruthy();

      // 載入完成後啟用開始鈕
      resolveLoad({ sprites: {} });
      await vi.waitFor(() => {
        fixture.detectChanges();
        expect(host.querySelector<HTMLButtonElement>('#sp-play')?.disabled).toBe(false);
      });
      fixture.destroy();
    } finally {
      for (const [key, desc] of [
        ['showModal', nativeShow],
        ['close', nativeClose],
      ] as const) {
        if (desc) Object.defineProperty(proto, key, desc);
        else Reflect.deleteProperty(proto, key);
      }
      context.mockRestore();
    }
  });
});
