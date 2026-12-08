import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ACCOUNT_STASH_STORAGE_KEY } from '@entities/account-stash';
import { CHARACTER_STORAGE_KEY, type CharacterV1 } from '@entities/character';
import { PET_CATALOG, PET_STORAGE_KEY, petSignature } from '@entities/pet';
import { AssetManifestService, type AssetManifest } from '@shared/lib/assets';
import { supportedLocales, TranslateService } from '@shared/lib/i18n';
import { createBrowserStorage, LOCAL_STORAGE_PORT } from '@shared/lib/storage';
import { PetKeeperComponent } from './petkeeper.component';
import englishPet from '../../../../public/locales/en-us/pet.json';
import japanesePet from '../../../../public/locales/ja-jp/pet.json';
import portuguesePet from '../../../../public/locales/pt-br/pet.json';
import spanishPet from '../../../../public/locales/es-es/pet.json';
import chinesePet from '../../../../public/locales/zh-tw/pet.json';

const petFiles = new Map<string, unknown>([
  ['locales/en-us/pet.json', englishPet], ['locales/es-es/pet.json', spanishPet],
  ['locales/ja-jp/pet.json', japanesePet], ['locales/pt-br/pet.json', portuguesePet],
  ['locales/zh-tw/pet.json', chinesePet],
]);

const hero: CharacterV1 = {
  id: 'pk-hero',
  slot: 0,
  name: 'Marina',
  job: 'swordsman',
  look: { gender: 'f', cloth: 0, hair: 1, hairColor: 0 },
  record: {},
};

const fakeManifest = {
  icons: {},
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

/** 開啟使用繁體中文與獨立存檔的寵物管理員。 */
async function showPetKeeper(storage: ReturnType<typeof createBrowserStorage>) {
  vi.stubGlobal('fetch', vi.fn((url: string) => Promise.resolve(Response.json(petFiles.get(url) ?? {}))));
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
  await i18n.preloadDomains(['pet']);
  const fixture = TestBed.createComponent(PetKeeperComponent);
  fixture.detectChanges();
  return fixture;

}

afterEach(() => {
  sessionStorage.clear();
  vi.unstubAllGlobals();
});

describe('PetKeeperComponent', () => {
  it('zh-TW 下以名稱字典翻譯寵物配件，未擁有寵物顯示「未解鎖」而非購買按鈕', async () => {
    const storage = createBrowserStorage(() => sessionStorage);
    storage.write(CHARACTER_STORAGE_KEY, JSON.stringify([hero]));
    storage.write(ACCOUNT_STASH_STORAGE_KEY, JSON.stringify({ kafra: 256 }));
    storage.write(PET_STORAGE_KEY, JSON.stringify({ pets: {} }));

    const fixture = await showPetKeeper(storage);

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
  it('五個語系都載入完整的寵物技能名稱、效果、操作及提示', async () => {
    const storage = createBrowserStorage(() => sessionStorage);
    storage.write(CHARACTER_STORAGE_KEY, JSON.stringify([hero]));
    storage.write(ACCOUNT_STASH_STORAGE_KEY, JSON.stringify({ zeny: 3000 }));
    storage.write(PET_STORAGE_KEY, JSON.stringify({
      pets: Object.fromEntries(PET_CATALOG.map(({ id }) => [id, { intimacy: 250 }])),
      training: { shared: { gather: 1, leash: 1, instinct: 1 }, signatures: { poring: 1 } },
    }));
    const fixture = await showPetKeeper(storage);
    const root: HTMLElement = fixture.nativeElement;
    const i18n = TestBed.inject(TranslateService);
    const skills = PET_CATALOG.map(({ id }) => petSignature(id));
    const signatures = skills.map(({ name }) => name);
    const effects = [...new Set(skills.map(({ kind }) => `effect.${kind}`))];
    const shared = ['gather', 'leash', 'paws', 'crystal', 'gold', 'instinct'];
    const keys = [
      ...[
        'title', 'categories', 'section.gather', 'section.preference', 'section.signature', 'damage',
        'zeny', 'rank', 'max', 'plus', 'minus', 'reset', 'refund', 'needPet', 'prerequisite', 'exclusive',
        'dependent', 'needZeny', 'saved', ...effects, ...shared.flatMap((id) => [`${id}.name`, `${id}.desc`]),
      ].map((key) => `pet.training.${key}`),
      ...signatures,
    ];
    expect(signatures).toHaveLength(27);
    expect(keys).toHaveLength(63);
    await i18n.setLocale('en');
    const english = new Map(keys.map((key) => [key, i18n.translate(key)]));
    root.querySelectorAll<HTMLButtonElement>('[role=tab]')[2].click();
    fixture.detectChanges();

    for (const locale of supportedLocales) {
      await i18n.setLocale(locale);
      fixture.detectChanges();
      for (const key of keys) {
        const translated = i18n.translate(key).trim();
        expect(translated, `${locale} /${key}`).toBeTruthy();
        expect(translated, `${locale} /${key}`).not.toBe(key);
        if (locale !== 'en' && key !== 'pet.training.zeny') {
          expect(translated, `${locale} /${key}`).not.toBe(english.get(key));
        }
      }

      const categories = root.querySelectorAll<HTMLButtonElement>('ro-pet-training-panel nav button');
      for (let index = 0; index < 3; index++) {
        categories[index].click();
        fixture.detectChanges();
        const panel = root.querySelector('ro-pet-training-panel')!;
        expect(panel.textContent).not.toMatch(/pet\.training\.|世界單位|world units|250 unidades|ワールド単位|\{\w+\}/i);
      }
      const cards = [...root.querySelectorAll('.training-card')];
      expect(cards).toHaveLength(28);
      expect(cards.slice(1).map((card) => card.querySelector('b')?.textContent?.trim())).toEqual(
        signatures.map((key) => i18n.translate(key)),
      );
      expect(cards.every((card) => card.querySelector('p')?.textContent?.trim())).toBe(true);
    }
  });

  it('退階提示指向實際依賴技能及正確階級，並連結到停用的退階按鈕', async () => {
    const storage = createBrowserStorage(() => sessionStorage);
    storage.write(CHARACTER_STORAGE_KEY, JSON.stringify([hero]));
    storage.write(ACCOUNT_STASH_STORAGE_KEY, JSON.stringify({ zeny: 1 }));
    storage.write(PET_STORAGE_KEY, JSON.stringify({
      pets: { poring: { intimacy: 250 }, lunatic: { intimacy: 250 } },
      training: { shared: { gather: 1, leash: 1, paws: 2, instinct: 1 }, signatures: { poring: 1 } },
    }));
    const fixture = await showPetKeeper(storage);
    const root: HTMLElement = fixture.nativeElement;
    root.querySelectorAll<HTMLButtonElement>('[role=tab]')[2].click();
    fixture.detectChanges();
    const cards = () => [...root.querySelectorAll<HTMLLIElement>('.training-card')];
    const firstHint = () => cards()[0].querySelector('.training-hint')!;
    const minus = () => cards()[0].querySelector<HTMLButtonElement>('.training-actions button')!;
    expect(firstHint().textContent).toBe('先把長繩和快爪降到 0 階，才能退回寵物撿結晶。');
    expect(minus().disabled).toBe(true);
    expect(minus().getAttribute('aria-describedby')).toBe(firstHint().id);
    expect(cards()[1].querySelector('.training-hint')?.textContent).toBe('還差 319 金幣才能升級。');

    root.querySelectorAll<HTMLButtonElement>('ro-pet-training-panel nav button')[2].click();
    fixture.detectChanges();
    expect(firstHint().textContent).toBe('先把柔軟療癒降到 1 階，才能退回寵物本能。');
    expect(minus().getAttribute('aria-describedby')).toBe(firstHint().id);
  });

  it('技能分頁依互斥規則更新可用選項，退款保留寵物及原有貨幣', async () => {
    const storage = createBrowserStorage(() => sessionStorage);
    storage.write(CHARACTER_STORAGE_KEY, JSON.stringify([hero]));
    storage.write(ACCOUNT_STASH_STORAGE_KEY, JSON.stringify({ kafra: 256, zeny: 1500 }));
    storage.write(PET_STORAGE_KEY, JSON.stringify({ pets: { poring: { intimacy: 250, acc: true } } }));
    const fixture = await showPetKeeper(storage);
    const el = fixture.nativeElement as HTMLElement;
    const tabs = el.querySelectorAll<HTMLButtonElement>('[role=tab]');
    tabs[2].click();
    fixture.detectChanges();
    const cards = () => [...el.querySelectorAll<HTMLLIElement>('.training-card')];
    const plus = (card: HTMLLIElement) => card.querySelector<HTMLButtonElement>('.training-actions button:last-child')!;
    expect(tabs[2].getAttribute('aria-selected')).toBe('true');
    expect(cards()).toHaveLength(3);
    expect(plus(cards()[1]).disabled).toBe(true);
    expect(cards()[1].querySelector('.training-hint')?.textContent).toBe('先解鎖寵物撿結晶，才能升級這項技能。');
    plus(cards()[0]).click();
    fixture.detectChanges();
    plus(cards()[1]).click();
    fixture.detectChanges();
    const preferences = el.querySelectorAll<HTMLButtonElement>('ro-pet-training-panel nav button');
    preferences[1].click();
    fixture.detectChanges();
    expect(cards()).toHaveLength(2);
    plus(cards()[0]).click();
    fixture.detectChanges();
    expect(plus(cards()[1]).disabled).toBe(true);
    expect(cards()[1].querySelector('.training-hint')?.textContent).toBe('先把結晶牧者降到 0 階，才能解鎖這項技能。');
    expect(JSON.parse(storage.read(ACCOUNT_STASH_STORAGE_KEY)!).zeny).toBe(570);
    el.querySelector<HTMLButtonElement>('ro-pet-training-panel .reset')!.click();
    fixture.detectChanges();
    expect(JSON.parse(storage.read(ACCOUNT_STASH_STORAGE_KEY)!)).toMatchObject({ kafra: 256, zeny: 1500 });
    expect(JSON.parse(storage.read(PET_STORAGE_KEY)!)).toMatchObject({
      pets: { poring: { intimacy: 250, acc: true } }, training: { shared: {}, signatures: {} },
    });
  });
});
