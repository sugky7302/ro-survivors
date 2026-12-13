import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { TranslateService } from '@web/adapters/locale';
import { useLocaleFixtures } from '@web/adapters/locale/testing';
import { LOCAL_STORAGE_PORT } from '@web/adapters/storage';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TitleShowcaseComponent } from './title-showcase.component';

useLocaleFixtures();

/** 建立輪播測試元件，並用可操作的媒體偏好替身。 */
async function setup(reduced = false) {
  const storage = { keys: () => [], read: () => null, write: vi.fn(), remove: vi.fn() };
  await TestBed.configureTestingModule({
    imports: [TitleShowcaseComponent],
    providers: [{ provide: LOCAL_STORAGE_PORT, useValue: storage }],
  }).compileComponents();
  await TestBed.inject(TranslateService).preloadDomains(['title']);

  const motion = Object.assign(new EventTarget(), { matches: reduced });
  vi.stubGlobal('matchMedia', () => motion);
  vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });

  const fixture = TestBed.createComponent(TitleShowcaseComponent);
  fixture.detectChanges();
  return { fixture, motion, host: fixture.nativeElement as HTMLElement };
}

/** 讀取目前指示點。 */
function current(host: HTMLElement): number {
  const markers = Array.from(host.querySelectorAll('.marker'));
  return markers.findIndex((marker) => marker.getAttribute('aria-current') === 'true');
}

/** 推進輪播計時，並同步範本狀態。 */
function tick(fixture: ComponentFixture<TitleShowcaseComponent>, milliseconds = 5000): void {
  fixture.detectChanges();
  vi.advanceTimersByTime(milliseconds);
  fixture.detectChanges();
}

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('標題玩法展示', () => {
  it('就緒後才載入目前的素材，箭頭、圓點與鍵盤切換同一個玩法', async () => {
    const { fixture, host } = await setup();
    expect(host.querySelector('img, video')).toBeNull();
    fixture.componentRef.setInput('ready', true);
    fixture.detectChanges();
    expect(host.querySelectorAll('img')).toHaveLength(1);
    expect(host.querySelector('img')?.getAttribute('src')).toContain('battle.webp');
    expect(host.querySelector('video')?.getAttribute('src')).toContain('battle.webm');
    host.querySelector<HTMLButtonElement>('.previous')!.click();
    fixture.detectChanges();
    expect(current(host)).toBe(5);
    host.querySelector<HTMLButtonElement>('.next')!.click();
    fixture.detectChanges();
    expect(current(host)).toBe(0);
    host.querySelectorAll<HTMLButtonElement>('.marker')[2].click();
    fixture.detectChanges();
    const track = host.querySelector<HTMLElement>('.showcase-track')!;
    const bossOffset = 360;
    Object.defineProperty(track.children[3], 'offsetLeft', { value: bossOffset });
    const scrollTo = vi.fn(({ left }: ScrollToOptions) => { track.scrollLeft = left ?? 0; });
    Object.defineProperty(track, 'scrollTo', { value: scrollTo });
    const announcement = host.querySelector('[aria-live="polite"]')!;
    track.focus();
    track.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }));
    fixture.detectChanges();
    expect(current(host)).toBe(3);
    expect(document.activeElement).toBe(track);
    expect(host.querySelector('video')?.getAttribute('src')).toContain('boss.webm');
    expect(scrollTo).toHaveBeenCalledExactlyOnceWith({ left: bossOffset, behavior: 'smooth' });
    expect(announcement.textContent?.trim()).toBe('第 3 張，共 6 張');

    track.dispatchEvent(new Event('scroll'));
    if ('onscrollend' in track) track.dispatchEvent(new Event('scrollend'));
    else vi.runOnlyPendingTimers();
    fixture.detectChanges();
    expect(announcement.textContent?.trim()).toBe('第 4 張，共 6 張');
    fixture.destroy();
  });

  it('每五秒切換，滑鼠、焦點和暫停按鈕都能停止自動播放', async () => {
    const { fixture, host } = await setup();
    fixture.componentRef.setInput('ready', true);
    const showcase = host.querySelector('section')!;
    const rotation = host.querySelector<HTMLButtonElement>('.rotation')!;
    showcase.dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse' }));
    tick(fixture, 10_000);
    expect(current(host)).toBe(0);
    showcase.dispatchEvent(new PointerEvent('pointerleave', { pointerType: 'mouse' }));
    tick(fixture);
    expect(current(host)).toBe(1);
    rotation.focus();
    tick(fixture, 10_000);
    expect(current(host)).toBe(1);
    rotation.click();
    rotation.blur();
    tick(fixture, 10_000);
    expect(current(host)).toBe(1);
    rotation.click();
    tick(fixture);
    expect(current(host)).toBe(2);
    fixture.destroy();
  });

  it('減少動態效果會停用自動播放，動畫項目改用靜圖且仍可手動切換', async () => {
    const { fixture, motion, host } = await setup(true);
    fixture.componentRef.setInput('ready', true);
    tick(fixture, 10_000);
    expect(current(host)).toBe(0);
    expect(host.querySelector('video, .rotation')).toBeNull();
    expect(host.querySelector('img')?.getAttribute('src')).toContain('battle.webp');
    host.querySelectorAll<HTMLButtonElement>('.marker')[3].click();
    fixture.detectChanges();
    expect(current(host)).toBe(3);
    expect(host.querySelector('img[src$="boss.webp"]')).not.toBeNull();
    expect(host.querySelector('video')).toBeNull();
    motion.matches = false;
    motion.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(host.querySelector('video')?.getAttribute('src')).toContain('boss.webm');
    fixture.destroy();
  });
});
