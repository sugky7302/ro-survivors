import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { describe, expect, it, vi } from 'vitest';
import { AssetManifestService } from '@shared/lib/assets';
import { TranslateService } from '@shared/lib/i18n';
import { LOCAL_STORAGE_PORT } from '@shared/lib/storage';
import { APP_BUILD_INFO } from '@shared/ui';
import { MenuAudio } from '@features/settings';
import { TitlePageComponent } from './title.page';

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
      await TestBed.inject(TranslateService).setLocale('zh-TW');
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
            useValue: { date: '2026-05-01T10:30:00.000Z', commit: 'abc1234' },
          },
        ],
      }).compileComponents();
      await TestBed.inject(TranslateService).setLocale('zh-TW');
      const fixture = TestBed.createComponent(TitlePageComponent);
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();

      const host = fixture.nativeElement as HTMLElement;
      expect(host.querySelector('ro-brand .brand-ro')?.textContent?.trim()).toBe('RO');
      expect(host.querySelector('ro-brand .brand-sub')?.textContent?.trim()).toBe('Survivors');
      expect(host.querySelector('#sp-version')?.textContent?.trim()).toBe('v2026.05.01 · abc1234');
      expect(host.querySelector('.sp-feat')).toBeTruthy();
      expect(host.querySelector('.sp-legal')?.textContent).toContain('Gravity Co., Ltd.');
      expect(host.querySelector('.sp-meta')?.textContent).toContain('原作者為R大');
      fixture.destroy();
    } finally {
      context.mockRestore();
    }
  });
});
