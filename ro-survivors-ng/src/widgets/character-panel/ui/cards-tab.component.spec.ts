import { TestBed } from '@angular/core/testing';
import { normalizeAccountStash } from '@entities/account-stash';
import { CARD_CATALOG, listExpandedCards } from '@entities/card';
import { normalizeCharacter } from '@entities/character';
import { ExpandedContentSetting } from '@features/settings';
import { AssetManifestService } from '@shared/lib/assets';
import { TranslateService } from '@shared/lib/i18n';
import { LOCAL_STORAGE_PORT } from '@shared/lib/storage';
import { expect, it } from 'vitest';
import { CardsTabComponent } from './cards-tab.component';

function memoryStorage() {
  const map = new Map<string, string>();
  return {
    keys: () => [...map.keys()],
    read: (key: string) => map.get(key) ?? null,
    write: (key: string, value: string) => { map.set(key, value); },
    remove: (key: string) => { map.delete(key); },
  };
}

it('C6 卡片冊載入原作 110 張立繪路徑，詳細資料使用 assets/cards/<id>.png', () => {
  const cardsWithArt = Object.values(CARD_CATALOG).filter(({ image }) => !!image);
  expect(cardsWithArt).toHaveLength(110);
  const cards = Object.fromEntries(cardsWithArt.map(({ id, name, image }) => [id, { name, image, description: [] }]));
  TestBed.configureTestingModule({ providers: [
    { provide: LOCAL_STORAGE_PORT, useValue: memoryStorage() },
    { provide: AssetManifestService, useValue: { manifest: () => ({ cards }) } },
  ] });
  TestBed.inject(ExpandedContentSetting).setEnabled(false);
  const fixture = TestBed.createComponent(CardsTabComponent);
  fixture.componentRef.setInput('character', normalizeCharacter({
    id: 'cards-test', name: 'Cards Test', slot: 0, job: 'swordsman', record: {},
    look: { gender: 'm', hair: 1, hairColor: 0, cloth: 0 },
  }));
  const account = (ids: readonly number[]) => normalizeAccountStash({
    cards: Object.fromEntries(ids.map((id) => [id, 1])),
  });
  fixture.componentRef.setInput('stash', account(cardsWithArt.map(({ id }) => id)));
  fixture.detectChanges();
  const root: HTMLElement = fixture.nativeElement;
  const urls = Array.from(root.querySelectorAll('.card-cell img'), (image) => image.getAttribute('src')).sort();
  expect(urls).toEqual(cardsWithArt.map(({ id }) => 'assets/cards/' + id + '.png').sort());
  root.querySelector<HTMLButtonElement>('.card-cell')!.click();
  fixture.detectChanges();
  expect(urls).toContain(root.querySelector('.card-art')?.getAttribute('src'));

  fixture.componentRef.setInput('stash', account([94147, 94148, 95061, 95062, 95063, 95064, 95065, 95092, 95093]));
  fixture.detectChanges();
  const aliasUrls = Array.from(root.querySelectorAll('.card-cell img'), (image) => image.getAttribute('src')).sort();
  expect(aliasUrls).toEqual([
    ...Array<string>(5).fill('assets/cards/4060.png'), ...Array<string>(2).fill('assets/cards/4091.png'),
    ...Array<string>(2).fill('assets/cards/4147.png'),
  ]);
});

it('卡片冊 8 種部位篩選顯示張數且停用空分類；插卡覆蓋層只列出相符且庫存大於 0 的卡片', async () => {
  TestBed.configureTestingModule({
    providers: [
      { provide: LOCAL_STORAGE_PORT, useValue: memoryStorage() },
      { provide: AssetManifestService, useValue: { manifest: () => null } },
    ],
  });
  await TestBed.inject(TranslateService).setLocale('es');
  TestBed.inject(ExpandedContentSetting).setEnabled(false);
  const fixture = TestBed.createComponent(CardsTabComponent);
  const character = normalizeCharacter({
    id: 'cards-filter', name: 'Cards Filter', slot: 0, job: 'swordsman', record: {},
    look: { gender: 'm', hair: 1, hairColor: 0, cloth: 0 },
    equipped: { armor: 'arm-1' },
  });
  // 4001 = Poring Card (armor), 4004 = Drops Card (weapon), 4002 = Fabre Card (weapon, 0 stock)
  const stash = normalizeAccountStash({
    inventory: [{ uid: 'arm-1', itemId: 2357, quality: 2, cards: [null] }],
    cards: { 4001: 2, 4004: 1, 4002: 0 },
  });
  fixture.componentRef.setInput('character', character);
  fixture.componentRef.setInput('stash', stash);
  fixture.detectChanges();

  const root: HTMLElement = fixture.nativeElement;
  const filterBtns = Array.from(root.querySelectorAll<HTMLButtonElement>('.inv-filters button'));
  expect(filterBtns).toHaveLength(8);
  // all (2 種)、weapon (1)、armor (1) 啟用；其餘為 0 之部位按鈕呈停用狀態（對齊原作 cp-card-filters）
  expect(filterBtns[0]?.disabled).toBe(false);
  expect(filterBtns[0]?.textContent).toContain('2');
  const armorBtn = filterBtns.find((b) => b.textContent?.includes('Armadura'))!;
  const shieldBtn = filterBtns.find((b) => b.textContent?.includes('Escudo'))!;
  expect(armorBtn.disabled).toBe(false);
  expect(armorBtn.textContent).toContain('1');
  expect(shieldBtn.disabled).toBe(true);
  expect(shieldBtn.textContent).toContain('0');

  // 開啟護甲插卡覆蓋層：僅列出相符護甲且庫存 > 0 的 Poring Card (4001)，不含武器卡 4004
  fixture.componentRef.setInput('socketTargetUid', 'arm-1');
  fixture.detectChanges();
  const candidates = Array.from(root.querySelectorAll('.sock-cand'));
  expect(candidates).toHaveLength(1);
  expect(candidates[0]?.textContent).toContain('Poring');
  expect(candidates[0]?.textContent).toContain('×2');
});

it('擴充內容開啟時卡片冊顯示 6 張擴充卡片（未擁有呈未擁有樣式）與標籤，關閉時完全隱藏', async () => {
  TestBed.configureTestingModule({
    providers: [
      { provide: LOCAL_STORAGE_PORT, useValue: memoryStorage() },
      { provide: AssetManifestService, useValue: { manifest: () => null } },
    ],
  });
  const i18n = TestBed.inject(TranslateService);
  await i18n.setLocale('zh-TW');
  const expanded = TestBed.inject(ExpandedContentSetting);
  expect(expanded.enabled()).toBe(true);

  const fixture = TestBed.createComponent(CardsTabComponent);
  fixture.componentRef.setInput('character', normalizeCharacter({
    id: 'cards-exp', name: 'Cards Exp', slot: 0, job: 'swordsman', record: {},
    look: { gender: 'm', hair: 1, hairColor: 0, cloth: 0 },
  }));
  fixture.componentRef.setInput('stash', normalizeAccountStash({ cards: { 4126: 1 } }));
  fixture.detectChanges();

  const root: HTMLElement = fixture.nativeElement;
  const cells = Array.from(root.querySelectorAll<HTMLButtonElement>('.card-cell'));
  expect(cells).toHaveLength(listExpandedCards().length);

  // 已擁有的米洛斯卡片（4126）非未擁有樣式，使用 expansion/cards/4126.png
  const minorousCell = root.querySelector<HTMLButtonElement>('.card-cell[data-card-id="4126"]')!;
  expect(minorousCell.classList.contains('unowned')).toBe(false);
  expect(minorousCell.querySelector('img')?.getAttribute('src')).toBe('expansion/cards/4126.png');
  expect(minorousCell.querySelector('.exp-badge')?.textContent?.trim()).toBe('擴充');
  expect(minorousCell.querySelector('.qty-badge')?.textContent?.trim()).toBe('×1');

  // 未擁有的獸人腐屍卡片（4071）呈 .unowned 樣式並顯示 ×0 與中文效果說明
  const orcZombieCell = root.querySelector<HTMLButtonElement>('.card-cell[data-card-id="4071"]')!;
  expect(orcZombieCell.classList.contains('unowned')).toBe(true);
  expect(orcZombieCell.querySelector('img')?.getAttribute('src')).toBe('expansion/cards/4071.png');
  expect(orcZombieCell.querySelector('.qty-badge')?.textContent?.trim()).toBe('×0');

  orcZombieCell.click();
  fixture.detectChanges();
  expect(root.querySelector('.card-title')?.textContent).toContain('獸人腐屍卡片');
  expect(root.querySelector('.card-title')?.textContent).toContain('擴充');
  expect(root.querySelector('.bonus-list')?.textContent).toContain('受到不死屬性傷害 -30%');

  // 玩具工廠兩張頭目擴充卡片（4318 冰暴騎士、4324 卡崙）皆帶「擴充」標記、正確圖檔與 RO 原效果中文說明
  const skCell = root.querySelector<HTMLButtonElement>('.card-cell[data-card-id="4318"]')!;
  expect(skCell).toBeTruthy();
  expect(skCell.querySelector('img')?.getAttribute('src')).toBe('expansion/cards/4318.png');
  expect(skCell.querySelector('.exp-badge')?.textContent?.trim()).toBe('擴充');
  skCell.click();
  fixture.detectChanges();
  expect(root.querySelector('.card-title')?.textContent).toContain('冰暴騎士卡片');
  expect(root.querySelector('.bonus-list')?.textContent).toContain('攻擊時 +20% 機率令目標冰凍');
  expect(root.querySelector('.bonus-list')?.textContent).not.toContain('範圍');

  const garmCell = root.querySelector<HTMLButtonElement>('.card-cell[data-card-id="4324"]')!;
  expect(garmCell).toBeTruthy();
  expect(garmCell.querySelector('img')?.getAttribute('src')).toBe('expansion/cards/4324.png');
  expect(garmCell.querySelector('.exp-badge')?.textContent?.trim()).toBe('擴充');
  garmCell.click();
  fixture.detectChanges();
  expect(root.querySelector('.card-title')?.textContent).toContain('卡崙卡片');
  expect(root.querySelector('.bonus-list')?.textContent).toContain('受到近戰攻擊時 +50% 機率令攻擊者冰凍');
  expect(root.querySelector('.bonus-list')?.textContent).not.toContain('護甲');

  // 關閉擴充內容後，擴充卡片完全隱藏
  expanded.setEnabled(false);
  fixture.detectChanges();
  expect(root.querySelectorAll('.card-cell')).toHaveLength(0);
});

it('擴充內容開啟時，原作 #4024 浮游生物卡片於效果下方顯示帶「擴充」標籤的睡眠說明，關閉時隱藏', async () => {
  TestBed.configureTestingModule({
    providers: [
      { provide: LOCAL_STORAGE_PORT, useValue: memoryStorage() },
      { provide: AssetManifestService, useValue: { manifest: () => null } },
    ],
  });
  const i18n = TestBed.inject(TranslateService);
  await i18n.setLocale('zh-TW');
  const expanded = TestBed.inject(ExpandedContentSetting);
  expanded.setEnabled(true);

  const fixture = TestBed.createComponent(CardsTabComponent);
  fixture.componentRef.setInput('character', normalizeCharacter({
    id: 'cards-plankton', name: 'Plankton Test', slot: 0, job: 'swordsman', record: {},
    look: { gender: 'm', hair: 1, hairColor: 0, cloth: 0 },
  }));
  fixture.componentRef.setInput('stash', normalizeAccountStash({ cards: { 4024: 1 } }));
  fixture.detectChanges();

  const root: HTMLElement = fixture.nativeElement;
  const planktonCell = root.querySelector<HTMLButtonElement>('.card-cell[data-card-id="4024"]')!;
  expect(planktonCell).toBeTruthy();
  planktonCell.click();
  fixture.detectChanges();

  const extraLine = root.querySelector('.bonus-list .exp-extra-line');
  expect(extraLine).toBeTruthy();
  expect(extraLine?.textContent).toContain('擴充');
  expect(extraLine?.textContent).toContain('攻擊時 +5% 機率令目標睡眠');

  expanded.setEnabled(false);
  fixture.detectChanges();
  expect(root.querySelector('.bonus-list .exp-extra-line')).toBeNull();
});
