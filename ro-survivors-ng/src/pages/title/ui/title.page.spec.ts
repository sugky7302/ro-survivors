import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { describe, expect, it, vi } from 'vitest';
import { AssetManifestService } from '@shared/lib/assets';
import { TranslateService } from '@shared/lib/i18n';
import { LOCAL_STORAGE_PORT } from '@shared/lib/storage';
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
});
