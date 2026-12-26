import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TranslateService } from '@web/adapters/locale';
import type { DropRevealItemView, DropRevealView } from '../model/drop-reveal.view';
import { DropRevealComponent } from './drop-reveal.component';
import { useLocaleFixtures } from '@web/adapters/locale/testing';

useLocaleFixtures();

const card: DropRevealItemView = {
  id: 'card-1', kind: 'card', nameKey: 'monster.poring.name', quality: 3,
  artUrl: 'assets/cards/poring.png', iconUrl: 'assets/items/4001.png',
  details: [{ key: 'equipment.catalogText.teb2eab7e5118' }],
};
const gear: DropRevealItemView = {
  id: 'gear-1', kind: 'gear', nameKey: 'monster.mastering.name', quality: 4,
  iconUrl: 'assets/items/1202.png',
};

/** 模擬父元件持有掉落佇列的行為。 */
@Component({
  imports: [DropRevealComponent],
  template: '<app-drop-reveal [view]="view()" (dismissed)="acknowledge($event)" />',
})
class DropRevealTestHost {
  readonly view = signal<DropRevealView>({});
  readonly dismissed: DropRevealItemView['id'][] = [];

  /** 依已展示的識別碼更新測試佇列。 */
  acknowledge(id: DropRevealItemView['id']): void {
    this.dismissed.push(id);
    this.view.update(({ queue }) => ({ queue: queue?.filter((item) => item.id !== id) }));
  }
}

/** 掛載掉落展示與父元件以驗證確認事件。 */
function render(queue?: readonly DropRevealItemView[]) {
  const fixture = TestBed.createComponent(DropRevealTestHost);
  fixture.componentInstance.view.set({ queue });
  fixture.detectChanges();
  const root: HTMLElement = fixture.nativeElement;
  return { fixture, host: fixture.componentInstance, root };
}

describe('DropRevealComponent', () => {
  const dialogPrototype = HTMLDialogElement.prototype;
  let originalShow: PropertyDescriptor | undefined;
  let originalClose: PropertyDescriptor | undefined;

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    // jsdom 不支援 dialog 的原生模態方法。測試以 open 屬性模擬瀏覽器結果。
    originalShow = Object.getOwnPropertyDescriptor(dialogPrototype, 'showModal');
    originalClose = Object.getOwnPropertyDescriptor(dialogPrototype, 'close');
    Object.defineProperty(dialogPrototype, 'showModal', { configurable: true,
      /** 模擬瀏覽器開啟掉落對話框。 */
      value(this: HTMLDialogElement) { this.open = true; }
    });
    Object.defineProperty(dialogPrototype, 'close', { configurable: true,
      /** 模擬瀏覽器關閉掉落對話框。 */
      value(this: HTMLDialogElement) { this.open = false; }
    });
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    if (originalShow) Object.defineProperty(dialogPrototype, 'showModal', originalShow);
    else Reflect.deleteProperty(dialogPrototype, 'showModal');
    if (originalClose) Object.defineProperty(dialogPrototype, 'close', originalClose);
    else Reflect.deleteProperty(dialogPrototype, 'close');
    vi.useRealTimers();
  });

  it('沒有隊列資料時隱藏揭曉畫面', () => {
    const { root } = render();
    expect(root.querySelector('dialog')).toBeNull();
  });

  it('使用立繪、稀有度與翻譯，依序揭曉下一個掉落並改用圖示', async () => {
    const { fixture, host, root } = render([card, gear]);
    await TestBed.inject(TranslateService).setLocale('zh-TW');
    await TestBed.inject(TranslateService).preloadDomains(['battle', 'skill', 'equipment', 'monster']);
    fixture.detectChanges();

    expect(root.querySelector('dialog')?.open).toBe(true);
    expect(root.querySelector('.dr-name')?.textContent).toBe('波利');
    expect(root.querySelector('.dr-q')?.textContent).toBe('史詩');
    expect(root.querySelector('.dr-stats li')?.textContent).toBe('優良');
    expect(root.querySelectorAll('.dr-p')).toHaveLength(28);
    expect(root.querySelector('.dr-card .art')?.getAttribute('src')).toBe('assets/cards/poring.png');
    const button = root.querySelector<HTMLButtonElement>('.dr-get')!;
    expect(button.textContent?.trim()).toBe('取得');
    expect(button.getAttribute('aria-disabled')).toBe('true');
    vi.advanceTimersByTime(599);
    button.click();
    expect(host.dismissed).toEqual([]);

    vi.advanceTimersByTime(1);
    fixture.detectChanges();
    button.click();
    fixture.detectChanges();
    expect(host.dismissed).toEqual(['card-1']);
    expect(host.view().queue).toEqual([gear]);
    expect(root.querySelector('.dr-get')?.getAttribute('aria-disabled')).toBe('true');
    expect(root.querySelector('.dr-name')?.textContent).toBe('波利之王');
    expect(root.querySelector('.dr-q')?.textContent).toBe('傳說');
    expect(root.querySelector('.dr-card .icon')?.getAttribute('src')).toBe('hd/items/v1/1202.webp');
    expect(root.querySelector('.dr-stats')).toBeNull();

    vi.advanceTimersByTime(600);
    const dialog = root.querySelector('dialog')!;
    const escape = new Event('cancel', { cancelable: true });
    dialog.dispatchEvent(escape);
    expect(escape.defaultPrevented).toBe(true);
    fixture.detectChanges();
    expect(host.dismissed).toEqual(['card-1', 'gear-1']);
    expect(root.querySelector('dialog')).toBeNull();
  });

  it('追加隊列不重設當前計時，兩筆相同物品各於 4.2 秒自動確認', () => {
    const second = { ...card, id: 'card-2', artUrl: undefined, iconUrl: undefined };
    const { fixture, host, root } = render([card]);
    vi.advanceTimersByTime(2000);
    host.view.set({ queue: [card, second] });

    vi.advanceTimersByTime(2199);
    expect(host.dismissed).toEqual([]);
    vi.advanceTimersByTime(1);
    fixture.detectChanges();
    expect(host.dismissed).toEqual(['card-1']);
    expect(root.querySelector('dialog')).not.toBeNull();
    expect(root.querySelector('.dr-card')).toBeNull();

    vi.advanceTimersByTime(4200);
    fixture.detectChanges();
    expect(host.dismissed).toEqual(['card-1', 'card-2']);
    expect(root.querySelector('dialog')).toBeNull();
  });

  it('離開頁面時取消尚未結束的揭曉計時', () => {
    const { fixture, host } = render([card]);
    fixture.destroy();
    vi.advanceTimersByTime(4200);
    expect(host.dismissed).toEqual([]);
  });
});
