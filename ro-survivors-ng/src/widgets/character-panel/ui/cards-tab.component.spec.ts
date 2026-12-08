import { TestBed } from '@angular/core/testing';
import { normalizeAccountStash } from '@entities/account-stash';
import { CARD_CATALOG } from '@entities/card';
import { normalizeCharacter } from '@entities/character';
import { ExpandedContentSetting } from '@features/settings';
import { AssetManifestService } from '@shared/lib/assets';
import { TranslateService } from '@shared/lib/i18n';
import { LOCAL_STORAGE_PORT } from '@shared/lib/storage';
import { expect, it } from 'vitest';
import { CardsTabComponent } from './cards-tab.component';
import { useLocaleFixtures } from '@shared/lib/i18n/testing';

useLocaleFixtures();

function memoryStorage() {
  const map = new Map<string, string>();
  return {
    keys: () => [...map.keys()],
    read: (key: string) => map.get(key) ?? null,
    write: (key: string, value: string) => { map.set(key, value); },
    remove: (key: string) => { map.delete(key); },
  };
}

it('C6 卡片冊載入原作 110 張立繪路徑，詳細資料使用 assets/cards/<id>.png', async () => {
  const cardsWithArt = Object.values(CARD_CATALOG).filter(({ image }) => !!image);
  expect(cardsWithArt).toHaveLength(110);
  const cards = Object.fromEntries(cardsWithArt.map(({ id, name, image }) => [id, { name, image, description: [] }]));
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
  await TestBed.inject(TranslateService).preloadDomains(['card', 'character', 'equipment']);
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

it('卡片冊只列出已獲得的擴充卡片，未獲得的卡片不預先列出、也不標「擴充」', async () => {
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
      { provide: AssetManifestService, useValue: { manifest: () => null } },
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
      { provide: AssetManifestService, useValue: { manifest: () => null } },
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
