import { TranslateService } from '@web/adapters/locale';
import { PlayerPreferencesRepository } from '@web/adapters/player-settings';
import { LOCAL_STORAGE_PORT } from '@web/adapters/storage';
import { APP_BUILD_INFO } from '@web/ui/controls';
import { OptionsComponent } from './options.component';
import { useLocaleFixtures } from '@web/adapters/locale/testing';
import { TestBed } from '@angular/core/testing';

import { expect, it } from 'vitest';

useLocaleFixtures();

const settingsKey = 'ro-survivors:settings';

it('B5 依序開啟選角、廣場與戰鬥共用的設定視窗，讀取同一狀態且只重設目前分頁', () => {
  let saved = JSON.stringify({
    lang: 'es',
    chatEnabled: true,
    master: 0.9,
    music: 0.3,
    fxQuality: 'low',
    resolution: 'mid',
    fpsCap: true,
    fpsLimit: 30,
    uiScale: 1.35,
    autoPause: false,
    gamepad: false,
  });
  TestBed.configureTestingModule({
    providers: [
      {
        provide: LOCAL_STORAGE_PORT,
        useValue: {
          keys: () => [settingsKey],
          read: () => saved,
          write: (_key: string, value: string) => {
            saved = value;
          },
        },
      },
    ],
  });
  const descriptor = Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, 'showModal');
  Object.defineProperty(HTMLDialogElement.prototype, 'showModal', {
    configurable: true,
    /** 模擬測試環境的原生對話框開啟操作。 */
    value() {
      this.open = true;
    },
  });
  try {
    const open = () => {
      const fixture = TestBed.createComponent(OptionsComponent);
      fixture.detectChanges();
      const root: HTMLElement = fixture.nativeElement;
      return { fixture, root };
    };
    const select = (root: HTMLElement, index: number) =>
      root.querySelectorAll<HTMLButtonElement>('[role="tab"]')[index].click();
    const sound = (root: HTMLElement) =>
      root.querySelector<HTMLInputElement>('.opt-body input[type="range"]')!;
    const first = open();
    expect(sound(first.root).value).toBe('90');
    sound(first.root).value = '35';
    sound(first.root).dispatchEvent(new Event('input', { bubbles: true }));
    first.fixture.destroy();

    const second = open();
    expect(sound(second.root).value).toBe('35');
    select(second.root, 1);
    second.fixture.detectChanges();
    expect(
      Array.from(second.root.querySelectorAll<HTMLSelectElement>('.opt-body select'), ({ value }) => value),
    ).toEqual(['system', 'low', 'mid', '30']);
    second.root.querySelector<HTMLButtonElement>('.opt-footer button')!.click();
    second.fixture.detectChanges();
    expect(JSON.parse(saved)).toMatchObject({
      fxQuality: 'high',
      resolution: 'high',
      fpsCap: false,
      fpsLimit: 60,
      lang: 'es',
      chatEnabled: true,
      master: 0.35,
      music: 0.3,
      uiScale: 1.35,
      autoPause: false,
      gamepad: false,
    });
    second.fixture.destroy();

    const third = open();
    expect(sound(third.root).value).toBe('35');
    select(third.root, 2);
    third.fixture.detectChanges();
    expect(third.root.querySelector<HTMLSelectElement>('#interface-scale')?.value).toBe('1.35');
    expect(TestBed.inject(PlayerPreferencesRepository).preferences()).toMatchObject({
      master: 0.35,
      fxQuality: 'high',
    });
    third.fixture.destroy();
  } finally {
    if (descriptor) Object.defineProperty(HTMLDialogElement.prototype, 'showModal', descriptor);
    else Reflect.deleteProperty(HTMLDialogElement.prototype, 'showModal');
    document.documentElement.style.removeProperty('--ui');
  }
});

it('撥桿具 role="switch" 與可切換語意，恢復預設值位於頁尾左側並從 APP_BUILD_INFO 顯示版本', async () => {
  let saved = JSON.stringify({ lang: 'es', muted: false });
  TestBed.configureTestingModule({
    providers: [
      {
        provide: LOCAL_STORAGE_PORT,
        useValue: {
          keys: () => [settingsKey],
          read: () => saved,
          write: (_key: string, value: string) => {
            saved = value;
          },
        },
      },
      {
        provide: APP_BUILD_INFO,
        useValue: { version: '0.4.0', commit: 'abc1234' },
      },
    ],
  });
  await TestBed.inject(TranslateService).preloadDomains(['settings']);
  const descriptor = Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, 'showModal');
  Object.defineProperty(HTMLDialogElement.prototype, 'showModal', {
    configurable: true,
    /** 模擬測試環境的原生對話框開啟操作。 */
    value() {
      this.open = true;
    },
  });
  try {
    const fixture = TestBed.createComponent(OptionsComponent);
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;

    // 撥桿含原生 checkbox + role="switch" + .opt-switch 外觀，點擊可切換
    const muteInput = root.querySelector<HTMLInputElement>('.opt-check input[role="switch"]')!;
    expect(muteInput).toBeTruthy();
    expect(muteInput.type).toBe('checkbox');
    expect(muteInput.getAttribute('aria-checked')).toBe('false');
    expect(root.querySelector('.opt-check .opt-switch')).toBeTruthy();

    muteInput.click();
    fixture.detectChanges();
    expect(muteInput.getAttribute('aria-checked')).toBe('true');
    expect(JSON.parse(saved).muted).toBe(true);

    // 「恢復預設值」位於 [roWindowFooter] 左側（第一個按鈕，在 #opt-close 之前）
    const footer = root.querySelector<HTMLElement>('[roWindowFooter].opt-footer')!;
    const footerBtns = Array.from(footer.querySelectorAll<HTMLButtonElement>('button'));
    expect(footerBtns[0]?.id).toBe('opt-defaults');
    expect(footerBtns.at(-1)?.id).toBe('opt-close');
    expect(footer.querySelector('#opt-version')?.textContent?.trim()).toBe('v0.4.0 · abc1234');

    // 切至語言分頁時隱藏「恢復預設值」
    root.querySelectorAll<HTMLButtonElement>('[role="tab"]')[3].click();
    fixture.detectChanges();
    expect(footer.querySelector('#opt-defaults')).toBeNull();

    fixture.destroy();
  } finally {
    if (descriptor) Object.defineProperty(HTMLDialogElement.prototype, 'showModal', descriptor);
    else Reflect.deleteProperty(HTMLDialogElement.prototype, 'showModal');
    document.documentElement.style.removeProperty('--ui');
  }
});

it('舊設定含聊天欄位時正常載入其他偏好，且所有分頁均不顯示聊天選項', () => {
  let saved = JSON.stringify({
    lang: 'zh-TW',
    chatEnabled: true,
    chatVisible: true,
    master: 0.7,
    autoPause: false,
  });
  TestBed.configureTestingModule({
    providers: [
      {
        provide: LOCAL_STORAGE_PORT,
        useValue: {
          keys: () => [settingsKey],
          read: () => saved,
          write: (_key: string, value: string) => {
            saved = value;
          },
        },
      },
    ],
  });
  const descriptor = Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, 'showModal');
  Object.defineProperty(HTMLDialogElement.prototype, 'showModal', {
    configurable: true,
    /** 模擬測試環境的原生對話框開啟操作。 */
    value() {
      this.open = true;
    },
  });
  try {
    const fixture = TestBed.createComponent(OptionsComponent);
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;

    expect(TestBed.inject(PlayerPreferencesRepository).preferences()).toMatchObject({
      master: 0.7,
      autoPause: false,
    });

    const tabs = root.querySelectorAll<HTMLButtonElement>('[role="tab"]');
    expect(tabs.length).toBeGreaterThanOrEqual(4);
    for (const tab of tabs) {
      tab.click();
      fixture.detectChanges();
      const bodyText = root.querySelector('.opt-body')?.textContent?.toLowerCase() ?? '';
      expect(bodyText).not.toMatch(/chat|聊天/);
      expect(root.querySelector('[name*="chat"], [id*="chat"]')).toBeNull();
    }
    fixture.destroy();
  } finally {
    if (descriptor) Object.defineProperty(HTMLDialogElement.prototype, 'showModal', descriptor);
    else Reflect.deleteProperty(HTMLDialogElement.prototype, 'showModal');
    document.documentElement.style.removeProperty('--ui');
  }
});
