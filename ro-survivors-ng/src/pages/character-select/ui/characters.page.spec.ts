import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { describe, expect, it, vi } from 'vitest';
import { CharacterRepository, CHARACTER_STORAGE_KEY } from '@entities/character';
import { MenuAudio } from '@features/settings';
import { AssetManifestService } from '@shared/lib/assets';
import type { AssetManifest } from '@shared/lib/assets';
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
