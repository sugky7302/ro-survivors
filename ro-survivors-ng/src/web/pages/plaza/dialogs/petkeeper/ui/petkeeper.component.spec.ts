import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';
import { ACCOUNT_STASH_STORAGE_KEY, ACHIEVEMENT_STORAGE_KEY, PET_CATALOG, PET_STORAGE_KEY, petSignature } from '@game/inventory';
import { CHARACTER_STORAGE_KEY, type CharacterV1 } from '@game/characters';
import { AssetManifestService, type AssetManifest } from '@web/adapters/assets';
import { supportedLocales, TranslateService } from '@web/adapters/locale';
import { createBrowserStorage, LOCAL_STORAGE_PORT } from '@web/adapters/storage';
import { PetKeeperComponent } from './petkeeper.component';
import { useLocaleFixtures } from '@web/adapters/locale/testing';

useLocaleFixtures();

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
  await i18n.preloadDomains(['pet', 'npc', 'equipment']);
  const fixture = TestBed.createComponent(PetKeeperComponent);
  fixture.detectChanges();
  return fixture;

}

afterEach(() => {
  sessionStorage.clear();
});

describe('PetKeeperComponent', () => {
  it('空收藏仍能查看飾品條件，未解鎖時不提供購買操作', async () => {
    const storage = createBrowserStorage(() => sessionStorage);
    storage.write(CHARACTER_STORAGE_KEY, JSON.stringify([hero]));
    storage.write(PET_STORAGE_KEY, JSON.stringify({ pets: {} }));

    const fixture = await showPetKeeper(storage);
    const root: HTMLElement = fixture.nativeElement;
    const picker = root.querySelector<HTMLSelectElement>('#pk-pet-select')!;
    expect(picker.getAttribute('aria-label')).toBe('選擇寵物');
    picker.value = 'poring';
    picker.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    const card = root.querySelector('#pk-accessory')!;
    expect(card.textContent).toContain('寵物書包');
    expect(card.textContent).toContain('未解鎖');
    expect(card.querySelector('button')).toBeNull();
  });

  it('同一隻寵物可以購買飾品與進化，滿足進化條件時進度條填滿', async () => {
    const storage = createBrowserStorage(() => sessionStorage);
    storage.write(CHARACTER_STORAGE_KEY, JSON.stringify([hero]));
    storage.write(ACCOUNT_STASH_STORAGE_KEY, JSON.stringify({ kafra: 200 }));
    storage.write(ACHIEVEMENT_STORAGE_KEY, JSON.stringify({ kills: { mastering: 5 } }));
    storage.write(PET_STORAGE_KEY, JSON.stringify({ pets: { poring: { intimacy: 960 } } }));

    const fixture = await showPetKeeper(storage);
    const root: HTMLElement = fixture.nativeElement;
    expect(root.querySelector('[role=tab][aria-selected=true]')?.textContent?.trim()).toBe('培育');

    const buy = root.querySelector<HTMLButtonElement>('#pk-accessory button')!;
    expect(buy.textContent).toContain('購買波利飾品');
    buy.click();
    fixture.detectChanges();
    expect(root.querySelector('#pk-accessory')?.textContent).toContain('已穿戴');
    expect(JSON.parse(storage.read(ACCOUNT_STASH_STORAGE_KEY)!).kafra).toBe(0);

    const evolution = root.querySelector('#pk-evolution-mastering')!;
    const progress = evolution.querySelector('progress')!;
    expect(progress.max).toBe(100);
    expect(progress.value).toBe(100);
    const evolve = evolution.querySelector<HTMLButtonElement>('.pk-result button')!;
    expect(evolve.textContent).toContain('進化為波利之王');
    evolve.click();
    fixture.detectChanges();
    expect(evolution.textContent).toContain('已取得');
    expect(JSON.parse(storage.read(PET_STORAGE_KEY)!).pets).toMatchObject({
      poring: { intimacy: 960, acc: true },
      mastering: { intimacy: 250 },
    });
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
        'kafra', 'rank', 'max', 'plus', 'minus', 'reset', 'refund', 'needPet', 'prerequisite', 'exclusive',
        'dependent', 'needKafra', 'saved', ...effects, ...shared.flatMap((id) => [`${id}.name`, `${id}.desc`]),
      ].map((key) => `pet.training.${key}`),
      ...signatures,
    ];
    expect(signatures).toHaveLength(31);
    expect(keys).toHaveLength(67);
    await i18n.setLocale('en');
    const english = new Map(keys.map((key) => [key, i18n.translate(key)]));
    root.querySelectorAll<HTMLButtonElement>('[role=tab]')[1].click();
    fixture.detectChanges();

    for (const locale of supportedLocales) {
      await i18n.setLocale(locale);
      fixture.detectChanges();
      for (const key of keys) {
        const translated = i18n.translate(key).trim();
        expect(translated, `${locale} /${key}`).toBeTruthy();
        expect(translated, `${locale} /${key}`).not.toBe(key);
        if (locale !== 'en' && key !== 'pet.training.kafra') {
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
      expect(cards).toHaveLength(32);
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
    root.querySelectorAll<HTMLButtonElement>('[role=tab]')[1].click();
    fixture.detectChanges();
    const cards = () => [...root.querySelectorAll<HTMLLIElement>('.training-card')];
    const firstHint = () => cards()[0].querySelector('.training-hint')!;
    const minus = () => cards()[0].querySelector<HTMLButtonElement>('.training-actions button')!;
    expect(firstHint().textContent).toBe('先把長繩和快爪降到 0 階，才能退回寵物撿結晶。');
    expect(minus().disabled).toBe(true);
    expect(minus().getAttribute('aria-describedby')).toBe(firstHint().id);
    expect(cards()[1].querySelector('.training-hint')?.textContent).toBe('還差 39 卡普拉點數才能升級。');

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
    tabs[1].click();
    fixture.detectChanges();
    const cards = () => [...el.querySelectorAll<HTMLLIElement>('.training-card')];
    const plus = (card: HTMLLIElement) => card.querySelector<HTMLButtonElement>('.training-actions button:last-child')!;
    expect(tabs[1].getAttribute('aria-selected')).toBe('true');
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
    expect(JSON.parse(storage.read(ACCOUNT_STASH_STORAGE_KEY)!).kafra).toBe(326);
    const reset = el.querySelector<HTMLButtonElement>('ro-pet-training-panel .reset')!;
    reset.click();
    fixture.detectChanges();
    expect(JSON.parse(storage.read(ACCOUNT_STASH_STORAGE_KEY)!).kafra).toBe(326);
    const confirmation = el.querySelector('#pk-reset-confirmation')!;
    expect(confirmation.textContent).toContain('118');
    confirmation.querySelector<HTMLButtonElement>('button')!.click();
    fixture.detectChanges();
    expect(JSON.parse(storage.read(ACCOUNT_STASH_STORAGE_KEY)!).kafra).toBe(326);
    reset.click();
    fixture.detectChanges();
    el.querySelector<HTMLButtonElement>('#pk-reset-confirmation button:last-child')!.click();
    fixture.detectChanges();
    expect(JSON.parse(storage.read(ACCOUNT_STASH_STORAGE_KEY)!)).toMatchObject({ kafra: 444 });
    expect(JSON.parse(storage.read(PET_STORAGE_KEY)!)).toMatchObject({
      pets: { poring: { intimacy: 250, acc: true } }, training: { shared: {}, signatures: {} },
    });
  });
});
