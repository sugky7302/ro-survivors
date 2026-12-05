import { TestBed } from '@angular/core/testing';
import { PlayerPreferencesRepository } from '@entities/player-settings';
import { LOCAL_STORAGE_PORT } from '@shared/lib/storage';
import { expect, it } from 'vitest';
import { OptionsComponent } from './options.component';

const settingsKey = 'ro-survivors:settings';

it('B5 依序開啟選角、廣場與戰鬥共用的設定視窗，讀取同一狀態且只重設目前分頁', () => {
  let saved = JSON.stringify({ lang: 'es', chatEnabled: true, master: 0.9, music: 0.3, fxQuality: 'low',
    resolution: 'mid', fpsCap: true, fpsLimit: 30, uiScale: 1.35, autoPause: false, gamepad: false });
  TestBed.configureTestingModule({ providers: [{ provide: LOCAL_STORAGE_PORT, useValue: {
    keys: () => [settingsKey], read: () => saved, write: (_key: string, value: string) => { saved = value; },
  } }] });
  const descriptor = Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, 'showModal');
  Object.defineProperty(HTMLDialogElement.prototype, 'showModal', { configurable: true, value() { this.open = true; } });
  try {
    const open = () => {
      const fixture = TestBed.createComponent(OptionsComponent);
      fixture.detectChanges();
      const root: HTMLElement = fixture.nativeElement;
      return { fixture, root };
    };
    const select = (root: HTMLElement, index: number) => root.querySelectorAll<HTMLButtonElement>('[role="tab"]')[index].click();
    const sound = (root: HTMLElement) => root.querySelector<HTMLInputElement>('.opt-body input[type="range"]')!;
    const first = open();
    expect(sound(first.root).value).toBe('90');
    sound(first.root).value = '35';
    sound(first.root).dispatchEvent(new Event('input', { bubbles: true }));
    first.fixture.destroy();

    const second = open();
    expect(sound(second.root).value).toBe('35');
    select(second.root, 1);
    second.fixture.detectChanges();
    expect(Array.from(second.root.querySelectorAll<HTMLSelectElement>('.opt-body select'), ({ value }) => value)).toEqual(['low', 'mid', '30']);
    second.root.querySelector<HTMLButtonElement>('.opt-footer button')!.click();
    second.fixture.detectChanges();
    expect(JSON.parse(saved)).toMatchObject({ fxQuality: 'high', resolution: 'high', fpsCap: false, fpsLimit: 60,
      lang: 'es', chatEnabled: true, master: 0.35, music: 0.3, uiScale: 1.35, autoPause: false, gamepad: false });
    second.fixture.destroy();

    const third = open();
    expect(sound(third.root).value).toBe('35');
    select(third.root, 2);
    third.fixture.detectChanges();
    expect(third.root.querySelector<HTMLSelectElement>('.opt-body select')?.value).toBe('1.35');
    expect(TestBed.inject(PlayerPreferencesRepository).preferences()).toMatchObject({ master: 0.35, fxQuality: 'high' });
    third.fixture.destroy();
  } finally {
    if (descriptor) Object.defineProperty(HTMLDialogElement.prototype, 'showModal', descriptor);
    else Reflect.deleteProperty(HTMLDialogElement.prototype, 'showModal');
    document.documentElement.style.removeProperty('--ui');
  }
});
