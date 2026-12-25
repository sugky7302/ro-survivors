import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';
import { ACCOUNT_STASH_STORAGE_KEY } from '@game/inventory';
import { CHARACTER_STORAGE_KEY, type CharacterV1 } from '@game/characters';
import { TranslateService } from '@web/adapters/locale';
import { createBrowserStorage, LOCAL_STORAGE_PORT } from '@web/adapters/storage';
import { NpcShopComponent } from './npc-shop.component';
import { useLocaleFixtures } from '@web/adapters/locale/testing';

useLocaleFixtures();

const hero: CharacterV1 = {
  id: 'shop-hero',
  slot: 0,
  name: 'Legacy Marina',
  job: 'swordsman',
  look: { gender: 'f', cloth: 0, hair: 2, hairColor: 0 },
  equipped: { weapon: 'eq-1' },
  record: {},
};

afterEach(() => sessionStorage.clear());

describe('NpcShopComponent', () => {
  it.each([
    { destination: '購買', button: '#shop-tabs [role=tab]:last-child', panel: '#shop-buy' },
    { destination: '確認販賣', button: '#shop-sell-btn', panel: '#shop-confirm-title' },
  ])('進入 $destination 時清除販賣選取提示', async ({ button, panel }) => {
    const storage = createBrowserStorage(() => sessionStorage);
    storage.write(CHARACTER_STORAGE_KEY, JSON.stringify([hero]));
    storage.write(ACCOUNT_STASH_STORAGE_KEY, JSON.stringify({ kafra: 90, cards: { 4001: 4 } }));
    TestBed.configureTestingModule({ providers: [{ provide: LOCAL_STORAGE_PORT, useValue: storage }] });
    const i18n = TestBed.inject(TranslateService);
    await i18n.setLocale('zh-TW');
    await i18n.preloadDomains(['npc', 'card', 'equipment']);
    const fixture = TestBed.createComponent(NpcShopComponent);
    fixture.componentRef.setInput('characterId', hero.id);
    fixture.detectChanges();

    const root: HTMLElement = fixture.nativeElement;
    const card = root.querySelector<HTMLButtonElement>('[data-card="4001"]')!;
    card.click();
    card.click();
    fixture.detectChanges();
    expect(root.querySelector('#shop-info')?.textContent).toContain('販賣 2／擁有 4');

    root.querySelector<HTMLButtonElement>(button)!.click();
    fixture.detectChanges();
    expect(root.querySelector(panel)).not.toBeNull();
    expect(root.querySelector('#shop-info')?.textContent).toBe('');
    if (panel === '#shop-buy') {
      root.querySelector<HTMLButtonElement>('#shop-tabs [role=tab]:first-child')!.click();
      fixture.detectChanges();
      expect(root.querySelector('[data-card="4001"] .qty')?.textContent).toBe('2/4');
      expect(root.querySelector('#shop-info')?.textContent).toBe('');
    }
  });

  it('同一筆購礦操作只扣一次點數，更新報價後仍可購買', async () => {
    const storage = createBrowserStorage(() => sessionStorage);
    storage.write(CHARACTER_STORAGE_KEY, JSON.stringify([hero]));
    storage.write(ACCOUNT_STASH_STORAGE_KEY, JSON.stringify({ kafra: 90 }));
    TestBed.configureTestingModule({ providers: [{ provide: LOCAL_STORAGE_PORT, useValue: storage }] });
    const i18n = TestBed.inject(TranslateService);
    await i18n.setLocale('zh-TW');
    await i18n.preloadDomains(['npc', 'equipment']);
    const fixture = TestBed.createComponent(NpcShopComponent);
    fixture.componentRef.setInput('characterId', hero.id);
    fixture.componentRef.setInput('initialTab', 'buy');
    fixture.detectChanges();
    await fixture.whenStable();
    const root: HTMLElement = fixture.nativeElement;
    const buy = root.querySelector<HTMLButtonElement>('[data-buy-ore="1011"][data-quantity="1"]')!;
    buy.click();
    buy.click();
    fixture.detectChanges();
    buy.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 2 }));
    expect(JSON.parse(storage.read(ACCOUNT_STASH_STORAGE_KEY)!)).toMatchObject({
      kafra: 50, materials: { 1011: 1 },
    });
    buy.click();
    fixture.detectChanges();
    expect(JSON.parse(storage.read(ACCOUNT_STASH_STORAGE_KEY)!)).toMatchObject({
      kafra: 10, materials: { 1011: 2 },
    });
    expect(root.querySelector('[data-ore-shortage="1011-1"]')?.textContent).toContain('30');
  });

  it('篩選與品質按鈕含數量與全部選取、卡片顯示賣價、選取後底部顯示總計', async () => {
    const storage = createBrowserStorage(() => sessionStorage);
    storage.write(CHARACTER_STORAGE_KEY, JSON.stringify([hero]));
    storage.write(
      ACCOUNT_STASH_STORAGE_KEY,
      JSON.stringify({
        kafra: 256,
        inventory: [
          { uid: 'eq-1', itemId: 1104, tier: 1, quality: 2, refine: 3, cards: [] },
          { uid: 'bag-1', itemId: 1210, tier: 1, quality: 0, refine: 0, cards: [] },
        ],
        cards: { 4001: 2 },
      }),
    );

    TestBed.configureTestingModule({
      providers: [{ provide: LOCAL_STORAGE_PORT, useValue: storage }],
    });
    const i18n = TestBed.inject(TranslateService);
    await i18n.setLocale('zh-TW');
    await i18n.preloadDomains(['npc']);
    const fixture = TestBed.createComponent(NpcShopComponent);
    fixture.componentRef.setInput('characterId', hero.id);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    // 劍士不能穿戴的短劍仍可出售。已穿戴的劍不可出售，但不應標示職業限制。
    expect(el.querySelector('.shop-cell:not(.worn) ro-gear-icon .blocked')).not.toBeNull();
    expect(el.querySelector('.shop-cell.worn ro-gear-icon .blocked')).toBeNull();
    const filters = Array.from(el.querySelectorAll('#shop-filters .inv-chip')).map((b) =>
      b.textContent?.replace(/\s+/g, ' ').trim(),
    );
    expect(filters[0]).toBe('全部 3');
    expect(filters.some((t) => t === '武器 2')).toBe(true);
    expect(filters.some((t) => t === '卡片 1')).toBe(true);

    const selectAll = el.querySelector<HTMLButtonElement>('#shop-quality [data-q="all"]');
    expect(selectAll?.textContent?.replace(/\s+/g, ' ').trim()).toBe('全部選取 1');

    // 卡片格底部顯示賣價（150），右側顯示數量（2）
    const cardCell = el.querySelector<HTMLButtonElement>('#shop-items [data-card="4001"]');
    expect(cardCell?.querySelector('.price')?.textContent?.trim()).toBe('150');
    expect(cardCell?.querySelector('.qty')?.textContent?.trim()).toBe('2');

    // 點擊卡片標記 1 張後，底部 #shop-total 顯示已選件數與賣價，數量變 1/2
    cardCell?.click();
    fixture.detectChanges();
    expect(cardCell?.querySelector('.qty')?.textContent?.trim()).toBe('1/2');
    expect(el.querySelector('#shop-total')?.textContent).toContain('已選 1 件');
    expect(el.querySelector('#shop-total')?.textContent).toContain('150');
    const receipt = el.querySelector('#shop-details .sale-totals')?.textContent;
    expect(receipt).toContain('150');
    expect(receipt).toContain('406');
    expect(receipt).toContain('256');
    expect(el.querySelector('.shop-cell.worn')?.textContent).toContain('穿戴中');

    // 點擊全部選取會一併標記可賣裝備
    selectAll?.click();
    fixture.detectChanges();
    expect(el.querySelector('#shop-total')?.textContent).toContain('已選 2 件');
  });
});
