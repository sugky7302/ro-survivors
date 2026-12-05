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
