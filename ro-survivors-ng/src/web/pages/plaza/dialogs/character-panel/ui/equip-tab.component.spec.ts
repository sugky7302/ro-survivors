import { TranslateService } from '@web/adapters/locale';
import { TestBed } from '@angular/core/testing';
import { normalizeAccountStash } from '@game/inventory';
import { createCharacter, initialStats } from '@game/characters';
import { AssetManifestService } from '@web/adapters/assets';
import { describe, expect, it } from 'vitest';
import { EquipTabComponent } from './equip-tab.component';
import { useLocaleFixtures } from '@web/adapters/locale/testing';

useLocaleFixtures();

function makeChar() {
  return createCharacter(
    {
      name: 'Knightly',
      slot: 0,
      job: 'swordsman',
      look: { gender: 'm', hair: 1, hairColor: 0, cloth: 0 },
      stats: initialStats(),
    },
    { id: 'c1', createdAt: 1000, characters: [] },
  );
}

/** 建立含穿戴中武器與可替換裝備的西班牙語測試環境。 */
async function setup() {
  TestBed.configureTestingModule({
    providers: [{
      provide: AssetManifestService,
      useValue: { resolveUrl: (path: string) => `assets/${path}`, manifest: () => null, load: () => Promise.reject(new Error('no manifest')), base: () => '' },
    }],
  });
  const i18n = TestBed.inject(TranslateService);
  await i18n.setLocale('es');
  await i18n.preloadDomains(['equipment', 'attribute', 'card', 'skill', 'npc', 'character']);
  const fixture = TestBed.createComponent(EquipTabComponent);
  const character = { ...makeChar(), equipped: { weapon: 'w1' } };
  const stash = normalizeAccountStash({
    inventory: [
      { uid: 'w1', itemId: 1104, refine: 3, cards: [4001, null], quality: 2,
        affixes: [{ stat: 'str', value: 3 }, { stat: 'crit', value: 0.02 }] },
      { uid: 'w2', itemId: 1105, refine: 0, cards: [], quality: 0 },
      { uid: 'a1', itemId: 2302, refine: 0, cards: [], quality: 0 },
    ],
  });
  fixture.componentRef.setInput('character', character);
  fixture.componentRef.setInput('stash', stash);
  fixture.detectChanges();
  return { fixture, character, stash };
}

describe('ro-equip-tab 原作裝備分頁', () => {
  it('欄位順序：左 5 格與右 5 格與原作 z() 一致', async () => {
    const { fixture } = await setup();
    const component = fixture.componentInstance;
    expect(component.leftSlots().map((s) => s.id)).toEqual([
      'head_top', 'head_mid', 'armor', 'garment', 'acc1',
    ]);
    expect(component.rightSlots().map((s) => s.id)).toEqual([
      'head_low', 'weapon', 'shield', 'shoes', 'acc2',
    ]);
  });

  it('未選取時比較欄顯示提示文字', async () => {
    const { fixture } = await setup();
    const root: HTMLElement = fixture.nativeElement;
    expect(fixture.componentInstance.comparedCandidate()).toBeNull();
    expect(root.querySelector('.cmp-hint')?.textContent).toContain(
      'Pasa el ratón por un objeto de la lista (o tócalo) para ver qué ganas y qué pierdes.',
    );
  });

  it('「此欄位」標題帶數量，且只列出可裝進目前欄位、未裝備的物品', async () => {
    const { fixture } = await setup();
    const component = fixture.componentInstance;
    component.selectedSlot.set('weapon');
    fixture.detectChanges();

    const candidates = component.candidates();
    expect(candidates.length).toBe(1); // w1 已裝備被排除、a1 是護甲也被排除
    expect(candidates[0]?.gear.uid).toBe('w2');

    const root: HTMLElement = fixture.nativeElement;
    const listTitle = root.querySelector('.candidate-box .box-title');
    const i18n = TestBed.inject(TranslateService);
    expect(listTitle?.textContent).toContain(i18n.t('equipment.panel.replaceable', {
      slot: i18n.t(component.selectedSlotLabelKey()),
    }));
    expect(listTitle?.querySelector('.count-badge')?.textContent).toBe('1');
  });

  it('詳細欄順序：主要數值在詞綴清單之前（原作 p(P) → Ri()）', async () => {
    const { fixture } = await setup();
    const component = fixture.componentInstance;
    component.selectedSlot.set('weapon');
    fixture.detectChanges();

    const root: HTMLElement = fixture.nativeElement;
    const detail = root.querySelector('.attr-box')!;
    const baseIndex = Array.from(detail.children).findIndex((el) => el.classList.contains('base-stats'));
    const listIndex = Array.from(detail.children).findIndex((el) => el.classList.contains('bon-list'));
    expect(baseIndex).toBeGreaterThanOrEqual(0);
    expect(listIndex).toBeGreaterThan(baseIndex);
  });

  it('詳細欄分開標示固定與隨機屬性，並顯示卡槽狀態', async () => {
    const { fixture } = await setup();
    const component = fixture.componentInstance;
    component.selectedSlot.set('weapon');
    fixture.detectChanges();

    const gear = component.currentEquippedGear()!;
    expect(gear.uid).toBe('w1');

    const lines = component.affixLines(gear);
    expect(lines.some((l) => l.source === 'fixed' && l.text === '+1.1% Área')).toBe(true);
    expect(lines.some((l) => l.source === 'random' && l.text.includes('+3 STR'))).toBe(true);
    expect(lines.some((l) => l.source === 'random' && l.text.includes('+2.2%') && l.text.includes('Crítico'))).toBe(true);

    const slots = component.gearDetail(gear).rows;
    expect(slots).toHaveLength(2);
    expect(slots[0]?.filled).toBe(true);
    expect(slots[1]?.filled).toBe(false);

    const root: HTMLElement = fixture.nativeElement;
    expect(root.querySelector('.bon-list')?.textContent).toContain('◆ +1.1% Área');
    expect(root.querySelector('.bon-list')?.textContent).toContain('◇ +3 STR');
    expect(root.querySelectorAll('.socket-area [data-shape="card"][data-filled="true"]')).toHaveLength(1);
    expect(root.querySelector('.empty-sockets')?.textContent).toContain('× 1');
    expect(root.querySelectorAll('.equipped-box .score-badge')).toHaveLength(1);
    expect(root.querySelector('.equipped-box .score-badge')?.textContent).toBe(`GS ${component.scoreOf(gear)}`);
  });

  it('以整套配裝比較實際採計的掉落尋寶，超出上限時不顯示收益', async () => {
    const { fixture, character } = await setup();
    const i18n = TestBed.inject(TranslateService);
    const tab = fixture.componentInstance;
    fixture.componentRef.setInput('character', { ...character, equipped: { acc1: 'one', acc2: 'two' } });
    fixture.componentRef.setInput('stash', normalizeAccountStash({ inventory: [
      { uid: 'one', itemId: 2614, cards: [], affixes: [{ stat: 'discovery', value: 0.12 }] },
      { uid: 'two', itemId: 2614, cards: [], affixes: [{ stat: 'discovery', value: 0.10 }] },
      { uid: 'over', itemId: 2614, cards: [], affixes: [{ stat: 'discovery', value: 0.28 }] },
      { uid: 'under', itemId: 2614, cards: [], affixes: [{ stat: 'discovery', value: 0.05 }] },
    ] }));
    tab.selectSlot('acc2');
    fixture.detectChanges();
    const title = i18n.t('character.stats.dropDiscovery.title');
    tab.onCandidateClick(tab.visibleCandidates().find(c => c.gear.uid === 'over')!);
    expect(tab.comparisonRows()).toContainEqual({ current: '+20.2% ' + title, next: '+20.2% ' + title, delta: '—', up: undefined });
    tab.onCandidateClick(tab.visibleCandidates().find(c => c.gear.uid === 'under')!);
    expect(tab.comparisonRows()).toContainEqual({ current: '+20.2% ' + title, next: '+17.2% ' + title, delta: '−3%', up: false });
  });

  it('懸停或點選候選裝備時顯示 Gearscore 差值與 Ganas/Pierdes 屬性增減', async () => {
    const { fixture } = await setup();
    const component = fixture.componentInstance;
    component.selectedSlot.set('weapon');
    fixture.detectChanges();

    const root: HTMLElement = fixture.nativeElement;
    const cand = root.querySelector<HTMLElement>('.cand-list .cand')!;
    cand.dispatchEvent(new MouseEvent('mouseenter', { bubbles: true }));
    fixture.detectChanges();

    expect(component.comparedCandidate()?.gear.uid).toBe('w2');
    expect(root.querySelector('.cmp-head .diff-pill')).toBeTruthy();
    const rows = component.comparisonRows();
    expect(rows).toContainEqual({ current: '+2.2% Crítico', next: '+0% Crítico', delta: '−2.2%', up: false });
    expect(root.querySelectorAll('.cmp-rows li')).toHaveLength(rows.length);
    expect(root.querySelector('.cmp-rows li.down')).toBeTruthy();
  });
});

describe('ro-equip-tab 目前裝備操作', () => {
  it('屬性一行一條，插卡、拔卡與卸下送出對應事件', async () => {
    const { fixture } = await setup();
    const component = fixture.componentInstance;
    const root: HTMLElement = fixture.nativeElement;
    const events: unknown[] = [];
    component.openSocketCards.subscribe((uid) => events.push(['open', uid]));
    component.stripGearCards.subscribe((uid) => events.push(['strip', uid]));
    component.unequipSlot.subscribe((slot) => events.push(['unequip', slot]));

    const detail = component.equippedDetail()!;
    const attributes = root.querySelector<HTMLElement>('.attr-box')!;
    expect(attributes.tabIndex).toBe(0);
    expect(attributes.querySelectorAll('.base-stats > div, .bon-list li')).toHaveLength(detail.attributeCount);
    expect(attributes.querySelector('.socket-area, .gear-actions')).toBeNull();
    expect(detail.attributeCount).toBeLessThanOrEqual(7);
    expect(root.querySelector('.equipped-box .box-head')?.textContent).not.toContain('↕');

    const buttons = [...root.querySelectorAll<HTMLButtonElement>('.gear-actions button')];
    expect(buttons).toHaveLength(3);
    buttons.forEach((button) => button.click());
    expect(events).toEqual([['open', 'w1'], ['strip', 'w1'], ['unequip', 'weapon']]);
  });
});

describe('ro-equip-tab 裝備欄與角色摘要', () => {
  it('裝備欄只顯示圖示與精煉，品名留給無障礙名稱與提示', async () => {
    const { fixture } = await setup();
    const root: HTMLElement = fixture.nativeElement;
    const weapon = root.querySelector<HTMLElement>('[data-slot="weapon"]')!;
    expect(weapon.querySelector('ro-gear-icon')).toBeTruthy();
    expect(weapon.querySelector('.slot-refine')?.textContent).toBe('+3');
    expect(weapon.textContent?.trim()).toBe('+3');
    expect(weapon.getAttribute('aria-label')).toContain(fixture.componentInstance.rightSlots()[1]!.name);
    const empty = root.querySelector<HTMLElement>('[data-slot="armor"]')!;
    expect(empty.classList.contains('empty')).toBe(true);
    expect(empty.querySelector('ro-gear-icon, .slot-refine')).toBeNull();
  });

  it('角色區保留六項基本屬性並避免重複顯示總分', async () => {
    const { fixture, character } = await setup();
    const root: HTMLElement = fixture.nativeElement;
    expect(root.querySelector('.avatar-gs')).toBeNull();
    expect([...root.querySelectorAll('.stat-grid dd')].map((el) => el.textContent))
      .toEqual((['str', 'agi', 'vit', 'int', 'dex', 'luk'] as const).map((stat) => String(character.stats[stat])));
  });
});

it('大量換裝候選每頁只顯示 4 件，換部位後重設頁碼', async () => {
  const { fixture } = await setup();
  const inventory = Array.from({ length: 6000 }, (_, i) => ({
    uid: 'stock-' + i, itemId: 1105, quality: 4, cards: [],
  }));
  fixture.componentRef.setInput('stash', normalizeAccountStash({ inventory }));
  fixture.detectChanges();
  const root: HTMLElement = fixture.nativeElement;
  expect(root.querySelectorAll('.cand')).toHaveLength(4);
  const first = root.querySelector('.cand')?.getAttribute('data-uid');
  root.querySelector<HTMLButtonElement>('[data-next]')!.click();
  fixture.detectChanges();
  expect(root.querySelector('.cand')?.getAttribute('data-uid')).not.toBe(first);
  fixture.componentInstance.selectSlot('armor');
  fixture.detectChanges();
  expect(root.querySelector('ro-item-pages select')).toBeNull();
});
