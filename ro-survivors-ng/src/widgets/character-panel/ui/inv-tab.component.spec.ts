import { TranslateService } from '@shared/lib/i18n';
import { TestBed } from '@angular/core/testing';
import { normalizeAccountStash, type AccountStashV1 } from '@entities/account-stash';
import { normalizeCharacter } from '@entities/character';
import { EQUIPMENT_CATALOG } from '@entities/item';
import { expect, it } from 'vitest';
import { InvTabComponent } from './inv-tab.component';
import { useLocaleFixtures } from '@shared/lib/i18n/testing';

useLocaleFixtures();

async function setup(account: AccountStashV1, equipped: Record<string, string> = {}) {
  const i18n = TestBed.inject(TranslateService);
  await i18n.setLocale('es');
  await i18n.preloadDomains(['character', 'equipment', 'attribute', 'card', 'skill', 'npc']);
  const fixture = TestBed.createComponent(InvTabComponent);
  fixture.componentRef.setInput('character', normalizeCharacter({
    id: 'hero', name: 'Hero', job: 'swordsman', slot: 0, record: {},
    look: { gender: 'f', hair: 1, hairColor: 0, cloth: 0 },
    equipped,
  }));
  fixture.componentRef.setInput('stash', normalizeAccountStash(account));
  fixture.detectChanges();
  const root: HTMLElement = fixture.nativeElement;
  const click = (selector: string) => {
    root.querySelector<HTMLButtonElement>(selector)!.click();
    fixture.detectChanges();
  };
  return { fixture, root, click };
}

it('C5 九個分類顯示正確數量，素材顯示礦石和轉蛋球並隱藏排序', async () => {
  const lookup = Object.values(EQUIPMENT_CATALOG);
  const inventory = ['weapon', 'head_top', 'head_mid', 'armor', 'shield', 'garment', 'shoes', 'acc']
    .map((slot) => ({ uid: slot, itemId: lookup.find((def) => def.slot === slot)!.id, cards: [] }));
  const { root, click } = await setup({
    inventory: [...inventory, { ...inventory[0], uid: 'other', owner: 'other-hero' }],
    materials: { 1010: 3, 6481: 2, 501: 9 },
  });
  const counts = Array.from(root.querySelectorAll('[data-category]'), (button) =>
    [button.getAttribute('data-category'), Number(button.querySelector('small')?.textContent)]);
  expect(counts).toEqual([['all', 8], ['weapon', 1], ['head', 2], ['armor', 1], ['shield', 1],
    ['garment', 1], ['shoes', 1], ['acc', 1], ['mats', 2]]);
  click('[data-category="mats"]');
  expect(Array.from(root.querySelectorAll('.mat-cell .badge'), (badge) => badge.textContent?.trim())).toEqual(['×3', '×2']);
  expect(root.querySelector('.inv-controls')).toBeNull();
});

it('C5 四種排序正常運作，並保留階級、本職與僅新裝備篩選', async () => {
  const gear = { itemId: 1104, cards: [] };
  const otherJobWeapon = Object.values(EQUIPMENT_CATALOG).find((def) =>
    def.slot === 'weapon' && def.jobs?.length === 1 && def.jobs[0] === 'mage')!;
  const { fixture, root, click } = await setup({ inventory: [
    { ...gear, uid: 'score', tier: 1, quality: 1, affixes: [{ stat: 'str', value: 500 }] },
    { ...gear, uid: 'quality', tier: 1, quality: 5 },
    { ...gear, uid: 'tier', tier: 3, quality: 2, isNew: true },
    { ...gear, uid: 'newest', tier: 1, quality: 0 },
    { ...gear, uid: 'mage', itemId: otherJobWeapon.id, tier: 1, quality: 0 },
  ] });
  const uids = () => Array.from(root.querySelectorAll('[data-uid]'), (button) => button.getAttribute('data-uid'));
  click('.inv-filters input');
  expect(uids()).not.toContain('mage');
  for (const [sort, first] of [['gs', 'score'], ['quality', 'quality'], ['tier', 'tier'], ['new', 'newest']]) {
    click('[data-sort="' + sort + '"]');
    expect(uids()[0]).toBe(first);
  }
  fixture.componentInstance.tierFilter.set(1);
  fixture.detectChanges();
  expect(uids()).toEqual(['newest', 'quality', 'score']);
  fixture.componentInstance.tierFilter.set(null);
  fixture.detectChanges();
  click('.inv-sort input');
  expect(uids()).toEqual(['tier']);
});

it('C5 不預選物品、已裝備 E 徽章、卡普拉文字與詞綴明細', async () => {
  const i18n = TestBed.inject(TranslateService);
  await i18n.setLocale('es');
  await i18n.preloadDomains(['character', 'equipment', 'attribute', 'card', 'skill', 'npc']);
  const fixture = TestBed.createComponent(InvTabComponent);
  fixture.componentRef.setInput('character', normalizeCharacter({
    id: 'hero', name: 'Hero', job: 'swordsman', slot: 0, record: {},
    look: { gender: 'f', hair: 1, hairColor: 0, cloth: 0 },
    equipped: { weapon: 'w1' },
  }));
  fixture.componentRef.setInput('stash', normalizeAccountStash({ inventory: [
    { uid: 'w1', itemId: 1104, refine: 3, cards: [null, null], affixes: [{ stat: 'str', value: 3 }] },
    { uid: 'w2', itemId: 1105, cards: [] },
  ] }));
  fixture.detectChanges();
  const root: HTMLElement = fixture.nativeElement;
  // 不預選
  expect(fixture.componentInstance.selectedGear()).toBeNull();
  expect(root.querySelector('.browse-detail')?.textContent).toContain('Selecciona un objeto');
  // 卡普拉文字
  expect(root.querySelector('.kafra')?.textContent).toContain('Puntos Kafra');
  // E 徽章
  expect(root.querySelector('[data-uid="w1"] .eq-tag')?.textContent).toBe('E');
  // 選取已裝備武器
  root.querySelector<HTMLButtonElement>('[data-uid="w1"]')!.click();
  fixture.detectChanges();
  expect(root.querySelector('.detail-actions .danger')?.hasAttribute('disabled')).toBe(true);
  const lines = root.querySelectorAll('.bonus-list li');
  expect(Array.from(lines, (li) => li.textContent?.trim()).some((t) => t?.includes('★'))).toBe(true);
});

it('裝備丟棄：一般裝備一段確認、貴重裝備兩段確認、取消不變、穿戴中停用', async () => {
  const { fixture, root, click } = await setup({
    inventory: [
      { uid: 'plain', itemId: 2301, cards: [] },
      { uid: 'rich', itemId: 2357, cards: [4001], refine: 1, quality: 3 },
      { uid: 'worn', itemId: 2357, cards: [] },
    ],
  });
  const discarded: string[] = [];
  fixture.componentInstance.discardItem.subscribe((uid) => discarded.push(uid));
  const select = (uid: string) => click(`[data-uid="${uid}"]`);
  const dialog = () => root.querySelector<HTMLDialogElement>('.discard-dialog');

  // 一般裝備：按一次就送出。
  select('plain');
  click('[data-discard]');
  expect(dialog()?.open).toBe(true);
  expect(root.querySelector('[data-discard-warning]')).toBeNull();
  click('[data-discard-confirm]');
  expect(discarded).toEqual(['plain']);
  expect(dialog()?.open).toBe(false);

  // 貴重裝備（稀有 + 精煉 + 鑲嵌）：先「仍要丟棄」再「確定丟棄」。
  select('rich');
  click('[data-discard]');
  expect(root.querySelector('[data-discard-warning]')).not.toBeNull();
  expect(root.querySelector('[data-discard-confirm]')).toBeNull();
  click('[data-discard-arm]');
  expect(root.querySelector('[data-discard-armed]')).not.toBeNull();
  click('[data-discard-confirm]');
  expect(discarded).toEqual(['plain', 'rich']);

  // 取消不會送出，狀態也回到未解鎖。
  select('plain');
  click('[data-discard]');
  click('ro-window .ro-window-close');
  expect(discarded).toEqual(['plain', 'rich']);
  expect(dialog()?.open).toBe(false);
});

it('裝備丟棄：穿戴中的裝備按鈕停用並顯示原因', async () => {
  const { root, click } = await setup(
    { inventory: [{ uid: 'worn', itemId: 2357, cards: [] }] },
    { armor: 'worn' },
  );
  click('[data-uid="worn"]');
  expect(root.querySelector<HTMLButtonElement>('[data-discard]')!.disabled).toBe(true);
  expect(root.querySelector('[data-discard-reason]')?.textContent?.trim()).toBeTruthy();
  // 點下去也不會開視窗。
  root.querySelector<HTMLButtonElement>('[data-discard]')!.click();
  expect(root.querySelector<HTMLDialogElement>('.discard-dialog')?.open).toBeFalsy();
});
