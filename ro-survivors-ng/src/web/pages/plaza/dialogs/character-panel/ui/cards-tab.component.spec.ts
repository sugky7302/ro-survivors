import { TestBed } from '@angular/core/testing';
import { normalizeAccountStash } from '@game/inventory';
import { CARD_CATALOG } from '@game/items';
import { normalizeCharacter } from '@game/characters';
import { ExpandedContentSetting } from '@web/adapters/settings';
import { AssetManifestService } from '@web/adapters/assets';
import { TranslateService } from '@web/adapters/locale';
import { LOCAL_STORAGE_PORT } from '@web/adapters/storage';
import { expect, it } from 'vitest';
import { CardsTabComponent } from './cards-tab.component';
import { useLocaleFixtures } from '@web/adapters/locale/testing';

useLocaleFixtures();

/** 建立不寫入瀏覽器儲存區的測試用儲存埠。 */
function memoryStorage() {
  const map = new Map<string, string>();
  return {
    keys: () => [...map.keys()],
    read: (key: string) => map.get(key) ?? null,
    write: (key: string, value: string) => { map.set(key, value); },
    remove: (key: string) => { map.delete(key); },
  };
}

it('C6 卡片冊載入原作 163 張立繪路徑，詳細資料使用 assets/cards/<id>.png', async () => {
  const cardsWithArt = Object.values(CARD_CATALOG).filter(({ image }) => !!image);
  expect(cardsWithArt).toHaveLength(163);
  expect(CARD_CATALOG[4168]?.image).toBe('cards/4168.png');
  // 雪夜祭與玩具工廠的卡片編號不同，素材清單依共用圖檔編號索引。
  const cards = Object.fromEntries(cardsWithArt.map(({ name, image }) => [
    image!.slice('cards/'.length, -4), { name, image, description: [] },
  ]));
  TestBed.configureTestingModule({ providers: [
    { provide: LOCAL_STORAGE_PORT, useValue: memoryStorage() },
    { provide: AssetManifestService, useValue: { manifest: () => ({ cards }) } },
  ] });
  TestBed.inject(ExpandedContentSetting).setEnabled(false);
  await TestBed.inject(TranslateService).preloadDomains(['card', 'character', 'equipment']);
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
  const aliases: Readonly<Record<number, number>> = { 95101: 4060, 95102: 4066, 94318: 4318, 94324: 4324 };
  expect(urls).toEqual(cardsWithArt.map(({ id }) => 'assets/cards/' + (aliases[id] ?? id) + '.png').sort());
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

it('卡片冊 8 種部位篩選顯示張數且停用空分類', async () => {
  TestBed.configureTestingModule({
    providers: [
      { provide: LOCAL_STORAGE_PORT, useValue: memoryStorage() },
      { provide: AssetManifestService, useValue: { manifest: () => null, resolveUrl: (path: string) => path, base: () => '' } },
    ],
  });
  await TestBed.inject(TranslateService).setLocale('es');
  TestBed.inject(ExpandedContentSetting).setEnabled(false);
  await TestBed.inject(TranslateService).preloadDomains(['card', 'character', 'equipment']);
  const fixture = TestBed.createComponent(CardsTabComponent);
  const character = normalizeCharacter({
    id: 'cards-filter', name: 'Cards Filter', slot: 0, job: 'swordsman', record: {},
    look: { gender: 'm', hair: 1, hairColor: 0, cloth: 0 },
    equipped: { armor: 'arm-1' },
  });
  // 波利卡片與綠棉蟲卡片適用護甲，土波利卡片適用飾品。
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
  // 數量為 0 的部位按鈕呈停用狀態（對齊原作 cp-card-filters）。
  expect(filterBtns[0]?.disabled).toBe(false);
  expect(filterBtns[0]?.textContent).toContain('2');
  const armorBtn = filterBtns.find((b) => b.textContent?.includes('Armadura'))!;
  const shieldBtn = filterBtns.find((b) => b.textContent?.includes('Escudo'))!;
  expect(armorBtn.disabled).toBe(false);
  expect(armorBtn.textContent).toContain('1');
  expect(shieldBtn.disabled).toBe(true);
  expect(shieldBtn.textContent).toContain('0');
});

it('卡片冊只列出已獲得的擴充卡片，未獲得的卡片不預先列出、也不標「擴充」', async () => {
  TestBed.configureTestingModule({
    providers: [
      { provide: LOCAL_STORAGE_PORT, useValue: memoryStorage() },
      { provide: AssetManifestService, useValue: { manifest: () => null, resolveUrl: (path: string) => path, base: () => '' } },
    ],
  });
  const i18n = TestBed.inject(TranslateService);
  await i18n.setLocale('zh-TW');
  const expanded = TestBed.inject(ExpandedContentSetting);
  expect(expanded.enabled()).toBe(true);

  await TestBed.inject(TranslateService).preloadDomains(['card', 'character', 'equipment']);
  const fixture = TestBed.createComponent(CardsTabComponent);
  fixture.componentRef.setInput('character', normalizeCharacter({
    id: 'cards-exp', name: 'Cards Exp', slot: 0, job: 'swordsman', record: {},
    look: { gender: 'm', hair: 1, hairColor: 0, cloth: 0 },
  }));
  // 只有米洛斯（4126）一張擴充卡片；獸人腐屍（4071）、冰暴騎士（4318）、卡崙（4324）都沒擁有。
  fixture.componentRef.setInput('stash', normalizeAccountStash({ cards: { 4126: 1 } }));
  fixture.detectChanges();

  const root: HTMLElement = fixture.nativeElement;
  const cells = Array.from(root.querySelectorAll<HTMLButtonElement>('.card-cell'));
  expect(cells).toHaveLength(1);
  expect(cells.map((cell) => cell.dataset['cardId'])).toEqual(['4126']);

  // 已擁有的米洛斯卡片使用 expansion/cards/4126.png，且不再有「擴充」標籤
  const minorousCell = root.querySelector<HTMLButtonElement>('.card-cell[data-card-id="4126"]')!;
  expect(minorousCell.querySelector('img')?.getAttribute('src')).toBe('expansion/cards/4126.png');
  expect(minorousCell.querySelector('.qty-badge')?.textContent?.trim()).toBe('×1');
  expect(root.querySelector('.exp-badge')).toBeNull();
  expect(root.textContent).not.toContain('擴充');

  minorousCell.click();
  fixture.detectChanges();
  expect(root.querySelector('.card-title')?.textContent).toContain('米洛斯卡片');
  expect(root.querySelector('.card-title')?.textContent).not.toContain('擴充');

  // 未獲得的擴充卡片不會出現在卡片冊
  for (const id of ['4071', '4318', '4324']) {
    expect(root.querySelector(`.card-cell[data-card-id="${id}"]`)).toBeNull();
  }
  // 篩選列張數也只算已獲得的卡片（空的部位顯示 0 並停用）
  const counts = Array.from(root.querySelectorAll('.pill-btn small'), (el) => Number(el.textContent?.trim()));
  expect(counts[0]).toBe(1);
  expect(counts.every((count) => count <= 1)).toBe(true);

  // 關閉擴充內容後，擴充卡片完全隱藏
  expanded.setEnabled(false);
  fixture.detectChanges();
  expect(root.querySelectorAll('.card-cell')).toHaveLength(0);
});

it('沒有任何卡片時卡片冊與插卡清單顯示原作的空狀態文字', async () => {
  TestBed.configureTestingModule({
    providers: [
      { provide: LOCAL_STORAGE_PORT, useValue: memoryStorage() },
      { provide: AssetManifestService, useValue: { manifest: () => null, resolveUrl: (path: string) => path, base: () => '' } },
    ],
  });
  const i18n = TestBed.inject(TranslateService);
  await i18n.setLocale('zh-TW');

  await TestBed.inject(TranslateService).preloadDomains(['card', 'character', 'equipment']);
  const fixture = TestBed.createComponent(CardsTabComponent);
  fixture.componentRef.setInput('character', normalizeCharacter({
    id: 'cards-empty', name: 'Cards Empty', slot: 0, job: 'swordsman', record: {},
    look: { gender: 'm', hair: 1, hairColor: 0, cloth: 0 },
  }));
  fixture.componentRef.setInput('stash', normalizeAccountStash({ cards: {} }));
  fixture.detectChanges();

  const root: HTMLElement = fixture.nativeElement;
  expect(root.querySelectorAll('.card-cell')).toHaveLength(0);
  // 單元測試沒有靜態伺服器，`character` 領域的 JSON 不會載入，因此比對翻譯結果而不是字面；
  // 字面由 scripts/check-i18n-keys.mjs（五語系 key 檢查）與 1280×800 截圖確認。
  const emptyText = i18n.translate('character.cards.empty');
  expect(root.querySelector('.card-grid .muted-empty')?.textContent?.trim()).toBe(emptyText);
  expect(emptyText).not.toBe('—');
});

it('擴充內容開啟時，原作 #4024 浮游生物卡片於效果下方顯示睡眠說明（不標「擴充」），關閉時隱藏', async () => {
  TestBed.configureTestingModule({
    providers: [
      { provide: LOCAL_STORAGE_PORT, useValue: memoryStorage() },
      { provide: AssetManifestService, useValue: { manifest: () => null, resolveUrl: (path: string) => path, base: () => '' } },
    ],
  });
  const i18n = TestBed.inject(TranslateService);
  await i18n.setLocale('zh-TW');
  const expanded = TestBed.inject(ExpandedContentSetting);
  expanded.setEnabled(true);

  await TestBed.inject(TranslateService).preloadDomains(['card', 'character', 'equipment']);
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
  expect(extraLine?.textContent?.trim()).toBe('攻擊時 +5% 機率令目標睡眠');

  expanded.setEnabled(false);
  fixture.detectChanges();
  expect(root.querySelector('.bonus-list .exp-extra-line')).toBeNull();
});

it('標題顯示種類與總張數，相容裝備列出部位、卡槽並送出插卡事件', async () => {
  TestBed.configureTestingModule({ providers: [
    { provide: LOCAL_STORAGE_PORT, useValue: memoryStorage() },
    { provide: AssetManifestService, useValue: { manifest: () => null, resolveUrl: (path: string) => path, base: () => '' } },
  ] });
  const i18n = TestBed.inject(TranslateService);
  await i18n.setLocale('zh-TW');
  TestBed.inject(ExpandedContentSetting).setEnabled(false);
  await i18n.preloadDomains(['card', 'character', 'equipment']);
  const fixture = TestBed.createComponent(CardsTabComponent);
  fixture.componentRef.setInput('character', normalizeCharacter({
    id: 'cards-compat', name: 'Compat', slot: 0, job: 'swordsman', record: {},
    look: { gender: 'm', hair: 1, hairColor: 0, cloth: 0 },
    equipped: { armor: 'arm-1' },
  }));
  fixture.componentRef.setInput('stash', normalizeAccountStash({
    inventory: [{ uid: 'arm-1', itemId: 2357, quality: 2, cards: [4001, null] }],
    cards: { 4001: 2, 4004: 3 },
  }));
  fixture.detectChanges();

  const root: HTMLElement = fixture.nativeElement;
  const component = fixture.componentInstance;
  expect(component.ownedCopies()).toBe(5);
  expect(root.querySelector('.album .heading')?.textContent)
    .toContain(i18n.t('character.cards.owned', { count: 5 }));
  // 依卡片分數排序，先明確選取護甲卡來驗證相容裝備。
  root.querySelector<HTMLButtonElement>('[data-card-id="4001"]')!.click();
  fixture.detectChanges();
  const [row] = component.compatibleRows();
  expect(row?.slotLabelKey).toBeTruthy();
  expect(row?.sockets.startsWith('◆◇')).toBe(true);
  expect(root.querySelector('.sockets')?.getAttribute('aria-label')).toBe(`1 / ${row?.total}`);

  const opened: string[] = [];
  component.openSocketForGear.subscribe((uid) => opened.push(uid));
  root.querySelector<HTMLButtonElement>('[data-open-card-socket="arm-1"]')!.click();
  expect(opened).toEqual(['arm-1']);
});
