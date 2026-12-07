import { TestBed } from '@angular/core/testing';
import { normalizeAccountStash } from '@entities/account-stash';
import { CARD_CATALOG } from '@entities/card';
import { normalizeCharacter } from '@entities/character';
import { AssetManifestService } from '@shared/lib/assets';
import { expect, it } from 'vitest';
import { CardsTabComponent } from './cards-tab.component';

it('C6 卡片冊載入原作 110 張立繪路徑，詳細資料使用 assets/cards/<id>.png', () => {
  const cardsWithArt = Object.values(CARD_CATALOG).filter(({ image }) => !!image);
  expect(cardsWithArt).toHaveLength(110);
  const cards = Object.fromEntries(cardsWithArt.map(({ id, name, image }) => [id, { name, image, description: [] }]));
  TestBed.configureTestingModule({ providers: [{
    provide: AssetManifestService, useValue: { manifest: () => ({ cards }) },
  }] });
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

it('卡片冊 8 種部位篩選顯示張數且停用空分類；插卡覆蓋層只列出相符且庫存大於 0 的卡片', () => {
  TestBed.configureTestingModule({
    providers: [{ provide: AssetManifestService, useValue: { manifest: () => null } }],
  });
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
