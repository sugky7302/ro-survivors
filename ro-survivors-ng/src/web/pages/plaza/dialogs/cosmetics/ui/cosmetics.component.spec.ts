import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';
import { ACCOUNT_STASH_STORAGE_KEY } from '@game/inventory';
import { CHARACTER_STORAGE_KEY, type CharacterV1 } from '@game/characters';
import { AssetManifestService, type AssetManifest } from '@web/adapters/assets';
import { TranslateService } from '@web/adapters/locale';
import { createBrowserStorage, LOCAL_STORAGE_PORT } from '@web/adapters/storage';
import { CosmeticsComponent } from './cosmetics.component';
import { useLocaleFixtures } from '@web/adapters/locale/testing';

useLocaleFixtures();

const hero: CharacterV1 = {
  id: 'st-hero',
  slot: 0,
  name: 'Legacy Marina',
  job: 'swordsman',
  look: { gender: 'f', cloth: 0, hair: 2, hairColor: 0 },
  record: {},
};

const part = { json: 'sprites/body.json', palettes: 4 };
const heads = Object.fromEntries(
  Array.from({ length: 83 }, (_, i) => [i + 1, { json: `sprites/h${i + 1}.json`, palettes: 9 }]),
);
const fakeManifest = {
  sprites: {},
  icons: {},
  sounds: {},
  bgm: {},
  maps: {},
  items: {},
  cards: {},
  carts: [],
  str: {},
  fxTextures: {},
  characters: {
    bodies: { swordsman: { f: part, m: part } },
    heads: { f: heads, m: heads },
    dyes: [
      { id: 11, name: 'Naranja', creation: true, row: 17, rgb: [200, 102, 37] },
      { id: 32, name: 'Blood Savage', row: 23, rgb: [128, 24, 32] },
      { id: 33, name: 'Bronze Sentry', row: 24, rgb: [170, 130, 80] },
    ],
  },
  equipment: { headgear: {}, weapons: {}, shields: {}, dual: {} },
} as unknown as AssetManifest;

afterEach(() => sessionStorage.clear());

describe('CosmeticsComponent（造型師）', () => {
  it('無外觀分頁、顯示 2 / 83 髮型計數、使用精靈縮圖色票、顯示免費說明且復原／套用位於頁尾', async () => {
    const storage = createBrowserStorage(() => sessionStorage);
    storage.write(CHARACTER_STORAGE_KEY, JSON.stringify([hero]));
    storage.write(ACCOUNT_STASH_STORAGE_KEY, JSON.stringify({ kafra: 256 }));

    TestBed.configureTestingModule({
      providers: [
        { provide: LOCAL_STORAGE_PORT, useValue: storage },
        {
          provide: AssetManifestService,
          useValue: {
            manifest: signal(fakeManifest),
            load: () => Promise.resolve(fakeManifest),
            base: () => 'assets/',
            resolveUrl: (p: string) => `assets/${p}`,
          },
        },
      ],
    });
    const i18n = TestBed.inject(TranslateService);
    await i18n.setLocale('zh-TW');
    await i18n.preloadDomains(['npc']);
    const fixture = TestBed.createComponent(CosmeticsComponent);
    fixture.componentRef.setInput('characterId', hero.id);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    // 移除外觀分頁
    expect(el.querySelector('ro-tabs')).toBeNull();
    expect(el.querySelector('ro-cosmetic-wardrobe')).toBeNull();

    // 髮型計數顯示 2 / 83
    expect(el.querySelector('#st-hair')?.textContent?.trim()).toBe('2 / 83');

    // 髮色與服裝色皆以縮圖色票 canvas 呈現
    expect(el.querySelectorAll('#st-haircolors .swatch canvas').length).toBe(9);
    expect(el.querySelectorAll('#st-clothcolors .swatch canvas').length).toBe(7);
    expect(el.querySelectorAll('#st-clothcolors .swatch .swatch-lock').length).toBe(2);

    // 免費更換說明
    expect(el.querySelector('#st-note')?.textContent).toContain('隨時免費更換髮型');

    // 頁尾含復原（左）、關閉、套用（右）
    const footerBtns = Array.from(el.querySelectorAll('[roWindowFooter] button')).map((b) => b.id);
    expect(footerBtns).toEqual(['st-reset', 'st-close', 'st-ok']);
    expect(el.querySelector<HTMLButtonElement>('#st-reset')?.disabled).toBe(true);
    expect(el.querySelector<HTMLButtonElement>('#st-ok')?.disabled).toBe(true);
  });
});
