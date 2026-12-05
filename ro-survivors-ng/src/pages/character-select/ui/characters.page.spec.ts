import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { describe, expect, it, vi } from 'vitest';
import { CharacterRepository, CHARACTER_STORAGE_KEY } from '@entities/character';
import { MenuAudio } from '@features/settings';
import { SaveTransferComponent } from '@features/save-transfer';
import { AssetManifestService } from '@shared/lib/assets';
import type { AssetManifest } from '@shared/lib/assets';
import { TranslateService } from '@shared/lib/i18n';
import { LOCAL_STORAGE_PORT } from '@shared/lib/storage';
import { CharactersComponent } from './characters.page';

const manifest: AssetManifest = {
  sprites: {},
  maps: {},
  icons: {},
  bgm: {},
  sounds: {},
  items: {},
  cards: {},
  carts: [],
  str: {},
  fxTextures: {},
  equipment: { headgear: {}, weapons: {}, shields: {}, dual: {} },
  characters: { bodies: {}, heads: { m: {}, f: {} } },
};

it('B2/B4 由選角匯入與再匯出 v1，刷新欄位與摘要，重開後保留頭像與偏好', async () => {
  const character = (id: string, name: string, slot: number) => ({ id, name, slot, job: 'swordsman',
    look: { gender: 'm', hair: 1, hairColor: 0, cloth: 0 }, record: {} });
  const account = 'ro-survivors.account.v1';
  const portrait = 'ro-survivors.profile.v1';
  const settings = 'ro-survivors:settings';
  const values = new Map([
    [CHARACTER_STORAGE_KEY, JSON.stringify([character('old', 'Old Hero', 4)])],
    [account, '{"kafra":40}'], [portrait, '{"portrait":"drops"}'], [settings, '{"lang":"zh-TW","music":0.25}'],
  ]);
  TestBed.configureTestingModule({ providers: [provideRouter([]),
    { provide: LOCAL_STORAGE_PORT, useValue: { keys: () => [...values.keys()], read: (key: string) => values.get(key) ?? null,
      write: (key: string, value: string) => values.set(key, value), remove: (key: string) => values.delete(key) } },
    { provide: AssetManifestService, useValue: { manifest: signal(manifest), loading: signal(false), load: async () => manifest, base: () => 'assets/' } },
  ] });
  const context = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  const dialog = HTMLDialogElement.prototype;
  const nativeShow = Object.getOwnPropertyDescriptor(dialog, 'showModal');
  const nativeClose = Object.getOwnPropertyDescriptor(dialog, 'close');
  Object.defineProperty(dialog, 'showModal', { configurable: true, value() { this.open = true; } });
  Object.defineProperty(dialog, 'close', { configurable: true, value() { this.open = false; } });
  vi.stubGlobal('URL', class extends URL {
    static override createObjectURL() { return 'blob:fixture-save'; }
    static override revokeObjectURL() {}
  });
  const downloads: string[] = [];
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    downloads.push(this.download);
  });
  try {
    await TestBed.inject(TranslateService).initialize();
    const fixture = TestBed.createComponent(CharactersComponent);
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    const findSlot = (index: number) => root.querySelectorAll('#slots .slot')[index];
    expect(findSlot(4).textContent).toContain('Old Hero');
    root.querySelectorAll<HTMLButtonElement>('.roster-actions button')[2].click();
    fixture.detectChanges();
    expect(findSlot(4).classList.contains('moving')).toBe(true);
    const imported = vi.fn();
    const transfer: SaveTransferComponent = fixture.debugElement.query(By.directive(SaveTransferComponent)).componentInstance;
    transfer.imported.subscribe(imported);
    const file = JSON.stringify({ format: 'ro-survivors-save', version: 1, exportedAt: '2026-12-01T00:00:00Z', data: {
      [CHARACTER_STORAGE_KEY]: [character('late', 'Later Hero', 10), character('first', 'First Hero', 1)],
      [account]: { kafra: 585 },
    } });
    const input = root.querySelector<HTMLInputElement>('app-save-transfer input[type="file"]')!;
    Object.defineProperty(input, 'files', { configurable: true, value: [{ size: file.length, text: async () => file }] });
    const preview = async () => {
      input.dispatchEvent(new Event('change', { bubbles: true }));
      await vi.waitFor(() => {
        fixture.detectChanges();
        expect(root.querySelector('app-save-transfer dialog[open] ul')?.textContent).toMatch(/First Hero[\s\S]*Later Hero/);
      });
    };
    await preview();
    expect(values.get(account)).toBe('{"kafra":40}');
    root.querySelector<HTMLButtonElement>('app-save-transfer dialog[open] [roWindowFooter] button:first-child')!.click();
    fixture.detectChanges();
    expect(downloads).toHaveLength(0);
    expect(values.get(account)).toBe('{"kafra":40}');
    await preview();
    root.querySelector<HTMLButtonElement>('app-save-transfer dialog[open] button.primary')!.click();
    fixture.detectChanges();
    expect(imported).toHaveBeenCalledOnce();
    expect(downloads[0]).toMatch(/^ro-survivors-backup-/);
    expect(findSlot(4).classList.contains('empty')).toBe(true);
    expect(findSlot(1).classList.contains('selected')).toBe(true);
    expect(root.querySelector('#slot-info')?.textContent).toContain('First Hero');
    expect(root.querySelector('#profile-bar')?.textContent).toMatch(/2\/15[\s\S]*585/);
    expect(values.get(settings)).toBe('{"lang":"zh-TW","music":0.25}');
    expect(values.get(portrait)).toBe('{"portrait":"drops"}');

    root.querySelector<HTMLButtonElement>('#save-transfer-actions button:first-child')!.click();
    fixture.detectChanges();
    expect(root.querySelector('app-save-transfer dialog[open] summary')?.textContent).toContain('First Hero');
    root.querySelector<HTMLButtonElement>('app-save-transfer dialog[open] button.primary')!.click();
    expect(downloads[1]).toMatch(/^ro-survivors-save-/);
    fixture.destroy();
    const reopened = TestBed.createComponent(CharactersComponent);
    reopened.detectChanges();
    const monster = reopened.debugElement.query(By.css('#profile-bar .portrait app-monster-portrait'));
    expect(monster.componentInstance.monster()).toBe('drops');
  } finally {
    for (const [key, descriptor] of [['showModal', nativeShow], ['close', nativeClose]] as const) {
      if (descriptor) Object.defineProperty(dialog, key, descriptor);
      else Reflect.deleteProperty(dialog, key);
    }
    context.mockRestore();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  }
});

describe('本機角色選擇頁', () => {
  it('顯示 15 欄，可在欄位 0 建立、移動並透過確認刪除', async () => {
    const values = new Map<string, string>();
    const port = {
      keys: () => [...values.keys()],
      read: (key: string) => values.get(key) ?? null,
      write: (key: string, value: string) => {
        values.set(key, value);
      },
      remove: (key: string) => {
        values.delete(key);
      },
    };
    const context = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    const proto = HTMLDialogElement.prototype;
    const originalShow = Object.getOwnPropertyDescriptor(proto, 'showModal');
    const originalClose = Object.getOwnPropertyDescriptor(proto, 'close');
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
        imports: [CharactersComponent],
        providers: [
          provideRouter([]),
          { provide: LOCAL_STORAGE_PORT, useValue: port },
          { provide: MenuAudio, useValue: { stop: vi.fn() } },
          {
            provide: AssetManifestService,
            useValue: {
              manifest: signal(manifest),
              loading: signal(false),
              load: async () => manifest,
              base: () => 'assets/',
            },
          },
        ],
      }).compileComponents();
      const fixture = TestBed.createComponent(CharactersComponent);
      const host = fixture.nativeElement as HTMLElement;
      const characters = TestBed.inject(CharacterRepository);
      fixture.detectChanges();
      await fixture.whenStable();
      expect(host.querySelectorAll('#slots .slot')).toHaveLength(15);

      const buttons = () => [...host.querySelectorAll<HTMLButtonElement>('.roster-actions button')];
      buttons()[5].click();
      fixture.detectChanges();
      const form = host.querySelector<HTMLFormElement>('#character-create-form');
      const input = form?.querySelector('input');
      expect(input).not.toBeNull();
      if (!input || !form) throw new Error('缺少角色建立表單。');
      input.value = '諾亞';
      input.dispatchEvent(new Event('input', { bubbles: true }));
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      fixture.detectChanges();
      expect(characters.read()).toHaveLength(1);
      expect(characters.read()[0]).toMatchObject({ name: '諾亞', slot: 0 });

      buttons()[2].click();
      fixture.detectChanges();
      host.querySelectorAll<HTMLButtonElement>('#slots .slot')[14].click();
      fixture.detectChanges();
      expect(characters.read()[0].slot).toBe(14);

      buttons()[0].click();
      fixture.detectChanges();
      const dialog = [...host.querySelectorAll<HTMLDialogElement>('dialog')].find(
        (entry) => entry.open,
      );
      const confirm = dialog?.querySelector<HTMLButtonElement>('.ro-btn.danger');
      if (!confirm) throw new Error('缺少刪除確認按鈕。');
      confirm.click();
      fixture.detectChanges();
      expect(values.get(CHARACTER_STORAGE_KEY)).toBe('[]');
      fixture.destroy();
    } finally {
      context.mockRestore();
      for (const [key, previous] of [
        ['showModal', originalShow],
        ['close', originalClose],
      ] as const) {
        if (previous) Object.defineProperty(proto, key, previous);
        else Reflect.deleteProperty(proto, key);
      }
    }
  });
});
