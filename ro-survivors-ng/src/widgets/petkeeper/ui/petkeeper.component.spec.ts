import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';
import { ACCOUNT_STASH_STORAGE_KEY } from '@entities/account-stash';
import { CHARACTER_STORAGE_KEY, type CharacterV1 } from '@entities/character';
import { PET_STORAGE_KEY } from '@entities/pet';
import { AssetManifestService, type AssetManifest } from '@shared/lib/assets';
import { TranslateService } from '@shared/lib/i18n';
import { createBrowserStorage, LOCAL_STORAGE_PORT } from '@shared/lib/storage';
import { PetKeeperComponent } from './petkeeper.component';

const hero: CharacterV1 = {
  id: 'pk-hero',
  slot: 0,
  name: 'Marina',
  job: 'swordsman',
  look: { gender: 'f', cloth: 0, hair: 1, hairColor: 0 },
  record: {},
};

const fakeManifest = {
  items: {
    10013: { name: 'Backpack', icon: 'items/10013.png' },
    10007: { name: 'Silk Ribbon', icon: 'items/10007.png' },
    10012: { name: 'Tiny Egg Shell', icon: 'items/10012.png' },
    10015: { name: 'Green Lace', icon: 'items/10015.png' },
    10003: { name: 'Transparent Head Protector', icon: 'items/10003.png' },
    10014: { name: 'Rocker Glasses', icon: 'items/10014.png' },
    10031: { name: 'Ring of Death', icon: 'items/10031.png' },
  },
} as unknown as AssetManifest;

afterEach(() => sessionStorage.clear());

describe('PetKeeperComponent', () => {
  it('zh-TW 下以名稱字典翻譯寵物配件，未擁有寵物顯示「未解鎖」而非購買按鈕', async () => {
    const storage = createBrowserStorage(() => sessionStorage);
    storage.write(CHARACTER_STORAGE_KEY, JSON.stringify([hero]));
    storage.write(ACCOUNT_STASH_STORAGE_KEY, JSON.stringify({ kafra: 256 }));
    storage.write(PET_STORAGE_KEY, JSON.stringify({ pets: {} }));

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
    const fixture = TestBed.createComponent(PetKeeperComponent);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const text = el.querySelector('#pk-list')?.textContent ?? '';
    expect(text).toContain('寵物書包');
    expect(text).toContain('寵物髮帶');
    expect(text).toContain('寵物蛋殼帽');
    expect(text).toContain('寵物圍兜兜');
    expect(text).toContain('潛水頭盔');
    expect(text).toContain('蝗蟲眼鏡');
    expect(text).toContain('死亡之扣環');

    // 未擁有寵物時顯示「未解鎖」文字，無停用的購買按鈕
    const lockedBadges = el.querySelectorAll('#pk-list .pk-locked');
    expect(lockedBadges.length).toBeGreaterThan(5);
    expect(lockedBadges[0]?.textContent?.trim()).toBe('未解鎖');
    expect(el.querySelectorAll('#pk-list button').length).toBe(0);
    expect(el.querySelector('#pk-kafra')?.classList.contains('kafra')).toBe(true);
  });
});
