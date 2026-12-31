import { TranslateService } from '@web/adapters/locale';
import { TestBed } from '@angular/core/testing';
import { normalizeAccountStash, type AccountStashV1 } from '@game/inventory';
import { normalizeCharacter } from '@game/characters';
import { EQUIPMENT_CATALOG } from '@game/equipment';
import { expect, it } from 'vitest';
import { InvTabComponent } from './inv-tab.component';
import { useLocaleFixtures } from '@web/adapters/locale/testing';

useLocaleFixtures();

/** 建立背包，載入指定語系的正式文字。 */
async function setup(account: AccountStashV1, equipped: Record<string, string> = {}, locale = 'es') {
  const i18n = TestBed.inject(TranslateService);
  await i18n.setLocale(locale);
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

it('C5 九個分類顯示正確數量，素材顯示礦石和節慶碎片並隱藏排序', async () => {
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
    { ...gear, uid: 'score', tier: 1, quality: 4, refine: 15, affixes: [{ stat: 'str', value: 500 }] },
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

it('C5 不預選物品、已裝備 E 徽章、背包標題與詞綴明細', async () => {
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
  expect(root.querySelector('.box-title h2')?.textContent).toContain('Mi inventario');
  expect(root.querySelector('.box-title .inv-count')?.textContent).toBe('2');
  const slot = root.querySelector('[data-uid="w1"] ro-gear-icon')!;
  expect(slot.querySelector('img')?.getAttribute('src')).toContain('1104.webp');
  expect(slot.querySelector('.badge.equipped')?.textContent).toBe('E');
  expect(slot.querySelector('.badge.refine')?.textContent).toBe('+3');
  // 選取已裝備武器
  root.querySelector<HTMLButtonElement>('[data-uid="w1"]')!.click();
  fixture.detectChanges();
  expect(root.querySelector('.detail-actions .danger')?.hasAttribute('disabled')).toBe(true);
  const lines = root.querySelector('.bonus-list')?.textContent;
  expect(lines).toContain('◆ +1.1%');
  expect(lines).toContain('◇ +3 STR');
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

it('穿戴中只在 GS 左側顯示標籤，停用丟棄且不顯示額外提示', async () => {
  const { root, click } = await setup(
    { inventory: [{ uid: 'worn', itemId: 2357, cards: [] }] },
    { armor: 'worn' }, 'zh-TW',
  );
  click('[data-uid="worn"]');
  expect(root.querySelector<HTMLButtonElement>('[data-discard]')!.disabled).toBe(true);
  const tag = root.querySelector<HTMLElement>('.detail-head [data-discard-reason]')!;
  expect(tag.textContent?.trim()).toBe('穿戴中');
  expect(tag.hasAttribute('title')).toBe(false);
  expect(tag.hasAttribute('aria-label')).toBe(false);
  expect(root.querySelector('[data-discard][title]')).toBeNull();
  expect(root.textContent).not.toContain('請先卸下再丟棄');
  expect(tag.nextElementSibling?.classList.contains('detail-badge')).toBe(true);
  expect(root.querySelectorAll('[data-discard-reason]')).toHaveLength(1);
  // 點下去也不會開視窗。
  root.querySelector<HTMLButtonElement>('[data-discard]')!.click();
  expect(root.querySelector<HTMLDialogElement>('.discard-dialog')?.open).toBeFalsy();
});

it('不同丟棄限制只顯示當前標籤，改選一般物品後清除', async () => {
  const { fixture, root, click } = await setup({
    inventory: [
      { uid: 'locked', itemId: 2357, cards: [], safe: true },
      { uid: 'other', itemId: 2357, cards: [] },
      { uid: 'full', itemId: 2357, cards: [4001] },
      { uid: 'free', itemId: 2357, cards: [] },
    ],
    cards: { 4001: Number.MAX_SAFE_INTEGER },
  }, {}, 'zh-TW');
  fixture.componentRef.setInput('otherCharacters', [{ id: 'ally', name: '隊友', equipped: { armor: 'other' } }]);
  fixture.detectChanges();
  for (const [uid, label] of [['locked', /保護/], ['other', /其他|他人/], ['full', /滿/]] as const) {
    click(`[data-uid="${uid}"]`);
    expect(root.querySelector('.detail-head [data-discard-reason]')?.textContent).toMatch(label);
    expect(root.querySelectorAll('[data-discard-reason]')).toHaveLength(1);
    expect(root.querySelector('[data-discard-reason][title], [data-discard][title]')).toBeNull();
    expect(root.querySelector<HTMLButtonElement>('[data-discard]')?.disabled).toBe(true);
  }
  click('[data-uid="free"]');
  expect(root.querySelector('[data-discard-reason]')).toBeNull();
  expect(root.querySelector<HTMLButtonElement>('[data-discard]')?.disabled).toBe(false);
});

it('雙飾品保留兩個穿戴目標與物品分數，不列出換裝比較', async () => {
  const { root, click } = await setup({ inventory: [
    { uid: 'left', itemId: 2609, cards: [] },
    { uid: 'right', itemId: 2608, cards: [] },
    { uid: 'candidate', itemId: 2607, cards: [] },
  ] }, { acc1: 'left', acc2: 'right' }, 'zh-TW');
  click('[data-uid="candidate"]');
  expect(root.querySelector('.browse-detail .detail-badge')?.textContent).toContain('GS');
  expect(Array.from(root.querySelectorAll('[data-equip-slot]'), button => button.getAttribute('data-equip-slot')))
    .toEqual(['acc1', 'acc2']);
  const buttons = [...root.querySelectorAll<HTMLButtonElement>('.detail-actions button:not([data-open-conversion])')];
  expect(buttons.map(button => button.textContent?.trim())).toEqual([
    expect.stringContaining('飾品 1'), expect.stringContaining('飾品 2'),
    '保護', '丟棄', expect.stringContaining('販賣'),
  ]);
  expect(buttons[0].parentElement).toBe(buttons[1].parentElement);
  expect(buttons[2].parentElement).toBe(buttons[3].parentElement);
  expect(buttons[3].parentElement).toBe(buttons[4].parentElement);
  expect(root.querySelector('[data-gear-comparison], [data-build-change]')).toBeNull();
});

it('精煉鐵盾的背包詳情與格子提示都顯示傳說與盾牌', async () => {
  const { fixture, root, click } = await setup({
    inventory: [{ uid: 'shield', itemId: 2101, tier: 1, quality: 4, refine: 11, cards: [] }],
  }, {}, 'zh-TW');
  click('[data-uid="shield"]');
  const gear = fixture.componentInstance.selectedGear()!;
  expect(root.querySelector('.gear-meta')?.textContent?.trim()).toBe('傳說 · 盾牌');
  expect(fixture.componentInstance.gearTooltip(gear).body?.subtitle).toBe('傳說 · 盾牌');
});

it.each([
  ['zh-TW', '史詩 · 頭部（上）'],
  ['en', 'Epic · Head (top)'],
  ['es', 'Épico · Cabeza (arriba)'],
  ['pt-BR', 'Épico · Cabeça (topo)'],
  ['ja', 'エピック · 頭（上段）'],
])('背包詳情在 %s 與格子提示顯示相同的稀有度與部位', async (locale, subtitle) => {
  const { fixture, root, click } = await setup({
    inventory: [{ uid: 'ribbon', itemId: 2250, tier: 3, quality: 3, cards: [] }],
  }, {}, locale);
  click('[data-uid="ribbon"]');
  const gear = fixture.componentInstance.selectedGear()!;
  expect(root.querySelector('.gear-meta')?.textContent?.trim()).toBe(subtitle);
  expect(fixture.componentInstance.gearTooltip(gear).body?.subtitle).toBe(subtitle);
  expect(root.querySelector('.base-stats')?.textContent).toMatch(/DEF \d+/u);
});

it.each(['zh-TW', 'en'])('背包在 %s 將孔位與 GS 同步至提示及右側詳情', async (locale) => {
  const { fixture, root, click } = await setup({
    inventory: [{ uid: 'armor', itemId: 2357, tier: 3, quality: 3, cards: [4001] }],
  }, {}, locale);
  click('[data-uid="armor"]');
  const gear = fixture.componentInstance.selectedGear()!;
  const detail = root.querySelector('.browse-detail ro-detail-footer')!;
  expect(detail.querySelector('[data-shape="card"][data-filled="true"]')).toBeTruthy();
  expect(root.querySelector('.detail-head .detail-badge')?.textContent).toBe(fixture.componentInstance.gearTooltip(gear).body?.detailFooter?.badge);
});

it.each([
  { title: '已穿戴', equippedUid: 'selected', expected: 'Unequip', worn: true },
  { title: '未穿戴', equippedUid: null, expected: 'Equip', worn: false },
  { title: '同款另一件已穿戴', equippedUid: 'other-copy', expected: 'Equip', worn: false },
])('背包依 UID 判斷「$title」的主按鈕和丟棄限制', async ({ equippedUid, expected, worn }) => {
  const gear = { itemId: 2250, quality: 3, cards: [] };
  const { fixture, root, click } = await setup({
    inventory: [{ ...gear, uid: 'selected' }, { ...gear, uid: 'other-copy' }],
  }, equippedUid ? { head_top: equippedUid } : {}, 'en');
  const equips: string[] = [];
  const unequips: string[] = [];
  fixture.componentInstance.equipItem.subscribe(({ uid }) => equips.push(uid));
  fixture.componentInstance.unequipItem.subscribe((uid) => unequips.push(uid));

  click('[data-uid="selected"]');
  const primary = root.querySelector<HTMLButtonElement>('[data-gear-primary]')!;
  expect(root.querySelector('[data-gear-comparison], [data-build-change]')).toBeNull();
  expect(primary.textContent?.trim()).toBe(expected);
  expect(primary.disabled).toBe(false);
  expect(root.querySelector<HTMLButtonElement>('[data-discard]')?.disabled).toBe(worn);
  expect(Boolean(root.querySelector('[data-discard-reason]'))).toBe(worn);
  click('[data-gear-primary]');
  expect(equips).toEqual(worn ? [] : ['selected']);
  expect(unequips).toEqual(worn ? ['selected'] : []);
});

it('六千件背包每頁最多 48 件，改篩選回首頁，切到末頁只建剩下的格子', async () => {
  const inventory = Array.from({ length: 6000 }, (_, i) => ({
    uid: 'large-' + i, itemId: 1105, tier: i < 100 ? 2 : 1, quality: 4, cards: [],
  }));
  const { root, click, fixture } = await setup({ inventory });
  expect(root.querySelectorAll('[data-uid]')).toHaveLength(48);
  expect(root.querySelectorAll('ro-item-pages option')).toHaveLength(125);
  click('[data-next]');
  root.querySelector<HTMLButtonElement>('[data-uid]')!.click();
  fixture.detectChanges();
  expect(root.querySelectorAll('.gear-cell.sel')).toHaveLength(1);
  expect(root.querySelector<HTMLSelectElement>('ro-item-pages select')?.selectedIndex).toBe(1);
  const tier = root.querySelector<HTMLSelectElement>('.inv-tier')!;
  tier.value = '2';
  tier.dispatchEvent(new Event('change', { bubbles: true }));
  fixture.detectChanges();
  expect(root.querySelector<HTMLSelectElement>('ro-item-pages select')?.selectedIndex).toBe(0);
  const select = root.querySelector<HTMLSelectElement>('ro-item-pages select')!;
  select.selectedIndex = 2;
  select.dispatchEvent(new Event('change', { bubbles: true }));
  fixture.detectChanges();
  expect(root.querySelectorAll('[data-uid]')).toHaveLength(4);
  fixture.componentRef.setInput('stash', normalizeAccountStash({ inventory: inventory.slice(6) }));
  fixture.detectChanges();
  expect(root.querySelector<HTMLSelectElement>('ro-item-pages select')?.selectedIndex).toBe(1);
  expect(root.querySelectorAll('[data-uid]')).toHaveLength(46);
});

it('頭飾依上中下與階級交叉查詢，不縮減整個頭部的分類計數', async () => {
  const inventory = ['head_top', 'head_mid', 'head_low'].flatMap(slot => [1, 2].map(tier => ({
    itemId: Object.values(EQUIPMENT_CATALOG).find(def => def.slot === slot)!.id,
    uid: slot + tier, cards: [], tier,
  })));
  const { root, click, fixture } = await setup({ inventory });
  click('[data-category="head"]');
  const tier = root.querySelector<HTMLSelectElement>('.inv-tier')!;
  tier.value = '2';
  tier.dispatchEvent(new Event('change', { bubbles: true }));
  fixture.detectChanges();
  for (const slot of ['head_top', 'head_mid', 'head_low']) {
    click('[data-head="' + slot + '"]');
    expect(root.querySelectorAll('[data-uid]')).toHaveLength(1);
    expect(root.querySelector('[data-uid]')?.getAttribute('data-uid')).toBe(slot + '2');
    expect(root.querySelector('[data-category="head"] small')?.textContent?.trim()).toBe('3');
  }
  click('[data-category="all"]');
  click('[data-category="head"]');
  expect(root.querySelectorAll('[data-uid]')).toHaveLength(3);
});

it('背包詳情保留物品詞綴與卡槽，不顯示已裝備屬性或換裝差異', async () => {
  const { root, click } = await setup({ inventory: [
    { uid: 'old', itemId: 1104, cards: [4142] },
    { uid: 'new', itemId: 1104, cards: [99001], affixes: [{ stat: 'luk', value: 10 }] },
  ] }, { weapon: 'old' }, 'zh-TW');
  click('[data-uid="new"]');
  const detail = root.querySelector('.browse-detail')!;
  expect(detail.querySelector('.bonus-list')?.textContent).toContain('10');
  expect(detail.querySelector('ro-gear-socket-row')).toBeTruthy();
  expect(detail.textContent).not.toMatch(/換裝差異|已裝備 ·|獲得 ·|失去 ·|GS [+-]/);
  expect(detail.querySelector('details, [data-gear-comparison]')).toBeNull();
});

it('材料格提供名稱、持有數量、說明與用途的提示', async () => {
  const { fixture, root, click } = await setup({ inventory: [], materials: { 1010: 3, 6481: 2 } }, {}, 'zh-tw');
  click('[data-category="mats"]');
  const cells = root.querySelectorAll('.mat-cell');
  expect(cells.length).toBe(2);
  expect(cells[0]?.getAttribute('aria-label')).toContain('×3');
  const ore = fixture.componentInstance.materialTooltip(1010, 3);
  expect(ore.title).toBe('強化武器金屬-級數一');
  expect(ore.body?.subtitle).toBe('礦石');
  expect(ore.body?.quantity).toBe(3);
  expect(ore.body?.lines).toContain('精煉武器 **+1** 至 **+4**');
  const armor = fixture.componentInstance.materialTooltip(985, 1);
  expect(armor.title).toBe('鋁');
  expect(armor.body?.lines?.join('')).toContain('所有可精煉等級都使用鋁');
  expect(ore.body?.lines?.length).toBe(2);
  const fragment = fixture.componentInstance.materialTooltip(6481, 2);
  expect(fragment.body?.lines?.at(-1)).toContain('燈籠節');
});

it('目前職業不能穿的裝備：格子蓋禁止圖示，提示最下方有紅字說明', async () => {
  const { fixture, root } = await setup({ inventory: [
    { uid: 'thief-only', itemId: 1210, cards: [] },
    { uid: 'anyone', itemId: 1104, cards: [] },
  ] });
  expect(root.querySelector('[data-uid="thief-only"] .blocked')).not.toBeNull();
  expect(root.querySelector('[data-uid="anyone"] .blocked')).toBeNull();
  const gear = (uid: string) => fixture.componentInstance.stash().inventory.find(item => item.uid === uid)!;
  expect(fixture.componentInstance.gearTooltip(gear('thief-only')).body?.restriction).toBeTruthy();
  expect(fixture.componentInstance.gearTooltip(gear('anyone')).body?.restriction).toBeUndefined();
});

it('批量出售可跨頁全選，排除受保護與穿戴裝備，貴重裝備須再次確認', async () => {
  const itemId = Object.values(EQUIPMENT_CATALOG).find(def => !def.starter && def.slot === 'weapon')!.id;
  const inventory = Array.from({ length: 52 }, (_, index) => ({
    itemId, uid: 'bulk-' + index, safe: index === 0, refine: index === 2 ? 1 : 0, cards: [],
  }));
  const { fixture, root, click } = await setup({ inventory }, { weapon: 'bulk-1' });
  click('[data-bulk-mode="sell"]');
  click('[data-bulk-all]');
  expect(fixture.componentInstance.picked()).toHaveLength(50);
  click('[data-bulk-review]');
  expect(root.querySelector<HTMLButtonElement>('[data-bulk-confirm]')!.disabled).toBe(true);
  click('[data-bulk-arm]');
  let count = 0;
  fixture.componentInstance.bulkAction.subscribe(event => { count = event.items.length; });
  click('[data-bulk-confirm]');
  expect(count).toBe(50);
});

it('批量丟棄確認期間鎖定裝備會取消整批操作', async () => {
  const { fixture, click } = await setup({ inventory: [{ uid: 'test', itemId: 1104, cards: [] }] });
  click('[data-bulk-mode="discard"]');
  click('[data-bulk-all]');
  click('[data-bulk-review]');
  fixture.componentRef.setInput('stash', normalizeAccountStash({ inventory: [
    { uid: 'test', itemId: 1104, cards: [], safe: true },
  ] }));
  fixture.detectChanges();
  let emitted = false;
  fixture.componentInstance.bulkAction.subscribe(() => { emitted = true; });
  click('[data-bulk-confirm]');
  expect(emitted).toBe(false);
});
