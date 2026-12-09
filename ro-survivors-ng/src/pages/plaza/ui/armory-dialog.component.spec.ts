import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useLocaleFixtures } from '@shared/lib/i18n/testing';

useLocaleFixtures();

import {
  ACCOUNT_STASH_STORAGE_KEY,
  normalizeAccountStash,
  readAccountStash,
} from '@entities/account-stash';
import {
  CHARACTER_STORAGE_KEY,
  normalizeCharacter,
  type CharacterV1,
} from '@entities/character';
import { COSMETICS_STORAGE_KEY } from '@entities/cosmetics';
import { RunProgress } from '@features/run-progress';
import { MenuAudio } from '@features/settings';
import { TranslateService } from '@shared/lib/i18n';
import { createBrowserStorage, LOCAL_STORAGE_PORT } from '@shared/lib/storage';
import {
  ARMORY_STARTER_WEAPON_IDS,
  ARMORY_WEAPON_PRICE,
  buyArmoryStarterWeapon,
  countOwnedStarterWeapon,
  listArmoryWeaponsForCharacter,
} from '../model/armory.rules';
import { ArmoryDialogComponent } from './armory-dialog.component';
import { TownComponent } from './town.component';

function makeChar(overrides: Partial<CharacterV1> = {}): CharacterV1 {
  return {
    id: 'c1',
    slot: 0,
    name: 'Arthus',
    job: 'swordsman',
    look: { gender: 'm', cloth: 0, hair: 1, hairColor: 0 },
    record: {},
    ...overrides,
  };
}

afterEach(() => {
  sessionStorage.clear();
  TestBed.resetTestingModule();
});

describe('armory.rules（原作 VU / k_ / Ml = 60）', () => {
  it('常數與原作一致：7 把新手武器清單、價格 60 卡普拉點數', () => {
    expect(ARMORY_STARTER_WEAPON_IDS).toEqual([1101, 1601, 1701, 1501, 1201, 1301, 13101]);
    expect(ARMORY_WEAPON_PRICE).toBe(60);
  });

  it('依角色職業（含二轉血統）篩選可裝備的新手武器', () => {
    expect(listArmoryWeaponsForCharacter(normalizeCharacter(makeChar({ job: 'swordsman' }))).map((w) => w.id))
      .toEqual([1101]);
    expect(listArmoryWeaponsForCharacter(normalizeCharacter(makeChar({ job: 'swordsman', promotion: 'knight' }))).map((w) => w.id))
      .toEqual([1101]);
    expect(listArmoryWeaponsForCharacter(normalizeCharacter(makeChar({ job: 'acolyte' }))).map((w) => w.id))
      .toEqual([1601, 1501]);
    expect(listArmoryWeaponsForCharacter(normalizeCharacter(makeChar({ job: 'merchant' }))).map((w) => w.id))
      .toEqual([1501, 1301]);
    expect(listArmoryWeaponsForCharacter(normalizeCharacter(makeChar({ job: 'thief' }))).map((w) => w.id))
      .toEqual([1201]);
    expect(listArmoryWeaponsForCharacter(normalizeCharacter(makeChar({ job: 'archer' }))).map((w) => w.id))
      .toEqual([1701]);
    expect(listArmoryWeaponsForCharacter(normalizeCharacter(makeChar({ job: 'gunslinger' }))).map((w) => w.id))
      .toEqual([13101]);
  });

  it('只計算目前角色擁有的數量，購買時扣除 60 卡普拉並標記 owner 與 isNew', () => {
    const hero = normalizeCharacter(makeChar({ id: 'hero-a', job: 'swordsman' }));
    const stash = normalizeAccountStash({
      kafra: 120,
      inventory: [
        { uid: 'other-sword', itemId: 1101, cards: [], owner: 'hero-b' },
        { uid: 'mine-sword', itemId: 1101, cards: [], owner: 'hero-a' },
      ],
    });

    expect(countOwnedStarterWeapon(stash, 'hero-a', 1101)).toBe(1);

    // 無法裝備其他職業武器
    const wrong = buyArmoryStarterWeapon(stash, hero, 1701);
    expect(wrong).toEqual({ ok: false, reason: 'cannot_equip' });

    // 非新手武器不可買
    const invalid = buyArmoryStarterWeapon(stash, hero, 1104);
    expect(invalid).toEqual({ ok: false, reason: 'invalid_item' });

    // 正常購買
    const bought = buyArmoryStarterWeapon(stash, hero, 1101, 'new-sword-uid');
    expect(bought.ok).toBe(true);
    if (!bought.ok) return;
    expect(bought.stash.kafra).toBe(60);
    expect(bought.item).toEqual({
      uid: 'new-sword-uid',
      itemId: 1101,
      affixPoolRules: 1,
      cards: [],
      owner: 'hero-a',
      isNew: true,
    });
    expect(countOwnedStarterWeapon(bought.stash, 'hero-a', 1101)).toBe(2);

    // 餘額不足 60 時禁止購買
    const broke = buyArmoryStarterWeapon({ ...bought.stash, kafra: 59 }, hero, 1101);
    expect(broke).toEqual({ ok: false, reason: 'insufficient_kafra' });
  });
});

describe('ArmoryDialogComponent 與廣場接線', () => {
  it('顯示繁體中文介面、擁有數、卡普拉餘額不足時停用按鈕，點擊購買發出更新並顯示成功訊息', async () => {
    TestBed.configureTestingModule({});
    const i18n = TestBed.inject(TranslateService);
    await i18n.setLocale('zh-TW');
    await i18n.preloadDomains(['npc']);

    const hero = normalizeCharacter(makeChar({ id: 'dlg-1', name: '索爾', job: 'merchant' }));
    const stash = normalizeAccountStash({
      kafra: 100,
      inventory: [{ uid: 'm1', itemId: 1301, cards: [], owner: 'dlg-1' }],
    });

    const fixture = TestBed.createComponent(ArmoryDialogComponent);
    fixture.componentRef.setInput('character', hero);
    fixture.componentRef.setInput('stash', stash);
    const purchases: { kafra: number; itemId: number }[] = [];
    fixture.componentInstance.purchased.subscribe((ev) => {
      purchases.push({ kafra: ev.stash.kafra, itemId: ev.itemId });
      fixture.componentRef.setInput('stash', ev.stash);
    });
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('武器商人');
    expect(el.textContent).toContain('初始武器');
    expect(el.querySelectorAll('.armory-row')).toHaveLength(2); // Club (1501) + Axe (1301)

    const axeRow = el.querySelector('[data-weapon-id="1301"]') as HTMLElement;
    expect(axeRow.textContent).toContain('你有 1 個');

    // 點擊購買 Axe (1301)
    const buyBtn = axeRow.querySelector('.armory-buy-btn') as HTMLButtonElement;
    expect(buyBtn.disabled).toBe(false);
    buyBtn.click();
    fixture.detectChanges();

    expect(purchases).toEqual([{ kafra: 40, itemId: 1301 }]);
    expect(axeRow.textContent).toContain('你有 2 個');
    expect(el.querySelector('.armory-feedback')?.textContent).toContain('索爾');
    // 剩下 40 卡普拉點數 < 60，按鈕應自動停用
    expect(buyBtn.disabled).toBe(true);
  });

  it('TownComponent 互動 armory 開啟武器商視窗，購買後寫入倉庫並播放音效', () => {
    const hero = makeChar({ id: 'town-armory', job: 'swordsman' });
    const storage = createBrowserStorage(() => sessionStorage);
    storage.write(CHARACTER_STORAGE_KEY, JSON.stringify([hero]));
    storage.write(ACCOUNT_STASH_STORAGE_KEY, JSON.stringify({ kafra: 120, inventory: [] }));
    storage.write(COSMETICS_STORAGE_KEY, JSON.stringify({ owned: [], worn: {} }));
    const playUi = vi.fn();

    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: LOCAL_STORAGE_PORT, useValue: storage },
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap({ characterId: hero.id }) } } },
        { provide: MenuAudio, useValue: { playUi } },
        { provide: RunProgress, useValue: { read: vi.fn(() => null), discard: vi.fn(() => null) } },
      ],
    });

    const fixture = TestBed.createComponent(TownComponent);
    const town = fixture.componentInstance;
    town['interactNpc']('armory');
    expect(town['activeWindow']()).toBe('armory');

    const res = buyArmoryStarterWeapon(town['stash'](), town['activeCharacter']()!, 1101, 'bought-1');
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    town['onArmoryPurchased'](res.stash);

    expect(playUi).toHaveBeenCalled();
    const persisted = readAccountStash(storage, [hero]);
    expect(persisted.kafra).toBe(60);
    expect(persisted.inventory.some((g) => g.uid === 'bought-1' && g.itemId === 1101 && g.owner === hero.id && g.isNew)).toBe(true);
  });
});
