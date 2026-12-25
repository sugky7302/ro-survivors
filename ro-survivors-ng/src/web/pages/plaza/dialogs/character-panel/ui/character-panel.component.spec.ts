import type { ComponentFixture } from '@angular/core/testing';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';

import { createCharacter, initialStats, isCharacterV1, type Character } from '@game/characters';
import { captureLoadoutPreset, ForgeQuality, rollForgePilot } from '@game/equipment';
import { ACHIEVEMENT_STORAGE_KEY, isAccountStashV1, normalizeAccountStash, type AccountStashV1 } from '@game/inventory';
import { getJobTalents } from '@game/skills';
import { LocalPresetRepository } from '@web/adapters/loadout-presets';
import { TranslateService } from '@web/adapters/locale';
import { useLocaleFixtures } from '@web/adapters/locale/testing';
import { LOCAL_STORAGE_PORT } from '@web/adapters/storage';
import { OverlayService } from '@web/ui/controls';
import { AchievementsComponent } from '../../achievements';
import { BlacksmithDialogComponent } from '../../blacksmith';
import { CharacterPanelComponent } from '../index';
import type { CharacterPanelChangeEvent } from '../model/character-panel.types';

useLocaleFixtures();

/** 建立角色視窗測試環境，只預載角色功能使用的語系領域。 */
async function createFixture(overrides?: Partial<Character>, savedStash?: AccountStashV1) {
  const created = createCharacter(
    {
      name: 'Nova',
      slot: 0,
      job: 'swordsman',
      look: { gender: 'f', hair: 1, hairColor: 0, cloth: 0 },
      stats: initialStats(),
    },
    { id: 'c-ui-1', createdAt: 1000, characters: [] },
  );
  const character = { ...created, level: 10, jobLevel: 10, ...overrides };
  const stash = normalizeAccountStash(savedStash ?? {
    inventory: [
      { uid: 'w1', itemId: 1104, quality: 2, tier: 1, cards: [null, null], isNew: true },
    ],
    cards: { 4001: 2 },
    kafra: 500,
  });

  const values = new Map<string, string>();
  TestBed.configureTestingModule({ providers: [{ provide: LOCAL_STORAGE_PORT, useValue: {
    keys: () => [...values.keys()],
    read: (key: string) => values.get(key) ?? null,
    write: (key: string, value: string) => values.set(key, value),
    remove: (key: string) => values.delete(key),
  } }] });
  const i18n = TestBed.inject(TranslateService);
  await i18n.setLocale('es');
  await i18n.preloadDomains(['character', 'equipment', 'attribute', 'card', 'job', 'talent', 'skill', 'pet', 'monster', 'npc']);
  const fixture = TestBed.createComponent(CharacterPanelComponent);
  fixture.componentRef.setInput('character', character);
  fixture.componentRef.setInput('stash', stash);
  fixture.detectChanges();
  return { fixture, character, stash };
}

function bindChanges(fixture: ComponentFixture<CharacterPanelComponent>) {
  const events: CharacterPanelChangeEvent[] = [];
  fixture.componentInstance.stateChanged.subscribe((change) => {
    events.push(change);
    fixture.componentRef.setInput('character', change.character);
    fixture.componentRef.setInput('stash', change.stash);
    if (change.wornCosmetics) fixture.componentRef.setInput('wornCosmetics', change.wornCosmetics);
  });
  return events;
}

/** 在目前視窗觸發按鈕並更新畫面。 */
function click(fixture: ComponentFixture<CharacterPanelComponent | BlacksmithDialogComponent>, selector: string): void {
  const root: HTMLElement = fixture.nativeElement;
  root.querySelector<HTMLElement>(selector)!.click();
  fixture.detectChanges();
}

function selectTab(fixture: ComponentFixture<CharacterPanelComponent>, index: number): void {
  const root: HTMLElement = fixture.nativeElement;
  root.querySelectorAll<HTMLButtonElement>('[role="tab"]')[index].click();
  fixture.detectChanges();
}

/** 透過角色面板職業選單切換天賦池。 */
function selectTalentJob(fixture: ComponentFixture<CharacterPanelComponent>, value: string): HTMLSelectElement {
  const root: HTMLElement = fixture.nativeElement;
  const job = root.querySelector<HTMLSelectElement>('[data-testid="talent-job"]')!;
  job.value = value;
  job.dispatchEvent(new Event('change'));
  fixture.detectChanges();
  return job;
}

/** 回覆角色面板目前的確認對話框。 */
async function answer(fixture: ComponentFixture<CharacterPanelComponent>, action: string): Promise<void> {
  const overlay = fixture.debugElement.injector.get(OverlayService);
  expect(overlay.activeDialog()?.request.actions.some(({ id }) => id === action)).toBe(true);
  overlay.closeTopDialog(action);
  await fixture.whenStable();
  fixture.detectChanges();
}

describe('CharacterPanelComponent', () => {
  it('舊裝備寶石保留在原檔且不再顯示操作入口', async () => {
    const { fixture } = await createFixture(undefined, {
      inventory: [{ uid: 'sword', itemId: 1104, tier: 3, quality: 3, cards: [], jewels: ['g.str.2'] }],
      jewels: { 'g.str.0': 1 },
    });
    const changes = bindChanges(fixture);
    expect(fixture.nativeElement.querySelector('[data-open-gear-socket="sword"]')).toBeNull();
    expect(fixture.componentInstance.stash().inventory[0]?.jewels).toEqual(['g.str.2']);
    expect(changes).toHaveLength(0);
  });

  it.each([
    { from: '背包', tab: 2 },
    { from: '卡片頁', tab: 3 },
  ])('$from：插入波利卡片到尚未寫入存檔的空卡槽', async ({ tab }) => {
    const { fixture } = await createFixture({ equipped: { armor: 'armor' } }, {
      inventory: [{ uid: 'armor', itemId: 2355, quality: 2, cards: [] }],
      cards: { 4001: 3, 4004: 2 },
    });
    const root: HTMLElement = fixture.nativeElement;
    const i18n = TestBed.inject(TranslateService);
    bindChanges(fixture);
    selectTab(fixture, tab);
    click(fixture, tab === 2 ? '[data-uid="armor"]' : '[data-card-id="4001"]');
    if (tab === 3) {
      expect(root.querySelector('.cp-cards .ro-title-text')?.textContent).toContain(fixture.componentInstance.panelTitle());
      expect(root.querySelector('.cp-cards .ro-title .cp-header')).toBeTruthy();
      expect(root.querySelector('.cp-cards .cp-close')).toBeTruthy();
    }
    const opener = [...root.querySelectorAll<HTMLButtonElement>('button')].find(
      (button) => button.textContent?.trim() === i18n.t('card.socket.title'),
    );
    expect(opener).toBeDefined();
    opener!.click();
    fixture.detectChanges();

    const cardName = i18n.t('card.4001.name');
    const row = [...root.querySelectorAll<HTMLButtonElement>('.sock-cand')].find(
      (button) => button.textContent?.includes(cardName),
    );
    expect(row).toBeDefined();
    row!.click();
    fixture.detectChanges();
    expect(fixture.componentInstance.stash().inventory[0]?.cards).toEqual([4001]);
    expect(fixture.componentInstance.stash().cards[4001]).toBe(2);
    expect(root.querySelector('ro-gear-socket-row [data-state="socketed"]')?.textContent).toContain(cardName);
    expect(row?.textContent).toContain('×2');
    expect(root.querySelector('.sock-overlay')).toBeNull();
    expect(root.querySelector('ro-card-socket-panel')?.closest(tab === 2 ? 'ro-inv-tab' : 'ro-cards-tab')).toBeTruthy();
    if (tab === 3) {
      expect(root.querySelector('.card-cell[data-card-id="4001"] .qty-badge')?.textContent).toContain('×2');
      click(fixture, '.sock-row button');
      expect(root.querySelector('.sock-remove-bar b')?.textContent).toContain(cardName);
      click(fixture, '.sock-remove-bar button');
      expect(fixture.componentInstance.stash().cards[4001]).toBe(3);
      expect(root.querySelector('.card-cell[data-card-id="4001"] .qty-badge')?.textContent).toContain('×3');
      click(fixture, '.sock-heading button');
      expect(root.querySelector('.card-title')?.textContent).toContain(cardName);
    }
  });

  it('裝備頁開關插卡時保留比較與候選欄，並可在插卡時比較裝備', async () => {
    const { fixture } = await createFixture({ equipped: { armor: 'worn' } }, {
      inventory: [
        { uid: 'worn', itemId: 2355, quality: 2, cards: [] },
        { uid: 'spare', itemId: 2357, quality: 3, cards: [] },
      ],
      cards: { 4001: 1 },
    });
    bindChanges(fixture);
    click(fixture, '[data-slot="armor"]');
    const root: HTMLElement = fixture.nativeElement;
    const columns = root.querySelector('.eq-work')!.children;
    const [details, comparison, candidates] = Array.from(columns);
    const candidate = candidates.querySelector<HTMLElement>('[data-uid="spare"]')!;
    click(fixture, '[data-open-card-socket="worn"]');
    expect(details.querySelector('ro-card-socket-panel')).toBeTruthy();
    expect(columns[1]).toBe(comparison);
    expect(columns[2]).toBe(candidates);
    candidate.dispatchEvent(new MouseEvent('mouseenter'));
    fixture.detectChanges();
    expect(comparison.querySelector('.cmp-head .diff-pill')).toBeTruthy();
    click(fixture, '.sock-cand[data-card-id="4001"]');
    expect(fixture.componentInstance.stash().inventory[0]?.cards).toEqual([4001]);
    click(fixture, '.sock-heading button');
    expect(details.querySelector('ro-card-socket-panel')).toBeNull();
    expect(columns[1]).toBe(comparison);
    expect(columns[2]).toBe(candidates);
    expect(comparison.querySelector('.cmp-head .diff-pill')).toBeTruthy();
  });

  it('插卡面板預選第一個空槽，並可選第 1 槽免費替換與退回舊卡', async () => {
    const { fixture } = await createFixture({ equipped: { armor: 'armor' } }, {
      inventory: [{ uid: 'armor', itemId: 2355, quality: 4, cards: [4001] }],
      cards: { 4001: 3, 4003: 2, 4004: 2 },
    });
    const root: HTMLElement = fixture.nativeElement;
    const i18n = TestBed.inject(TranslateService);
    const overlay = fixture.debugElement.injector.get(OverlayService);
    bindChanges(fixture);
    selectTab(fixture, 2);
    click(fixture, '[data-uid="armor"]');
    click(fixture, '[data-open-card-socket="armor"]');

    expect(root.querySelector('ro-gear-socket-row [aria-pressed="true"]')?.getAttribute('data-state')).toBe('empty');
    expect(root.querySelector('.sock-cand[data-card-id="4004"]')).toBeNull();

    const row = root.querySelector<HTMLButtonElement>('.sock-cand[data-card-id="4001"]')!;
    const expectedEffect = i18n.t('card.4001.effect.1');
    row.dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse' }));
    fixture.detectChanges();
    expect(overlay.tooltip()?.body?.lines).toContain(expectedEffect);
    row.dispatchEvent(new PointerEvent('pointerleave', { pointerType: 'mouse' }));
    const occupied = root.querySelector<HTMLButtonElement>('ro-gear-socket-row button[data-state="socketed"]')!;
    occupied.focus();
    fixture.detectChanges();
    expect(overlay.tooltip()?.body?.lines).toContain(expectedEffect);
    expect(occupied.getAttribute('aria-describedby')).toBe(overlay.tooltip()?.id);

    click(fixture, '.sock-cand[data-card-id="4001"]');
    expect(fixture.componentInstance.stash().inventory[0]?.cards).toEqual([4001, 4001]);
    expect(fixture.componentInstance.stash().cards[4001]).toBe(2);
    click(fixture, 'ro-gear-socket-row:first-child button');
    click(fixture, '.sock-cand[data-card-id="4003"]');
    expect(fixture.componentInstance.stash().inventory[0]?.cards).toEqual([4003, 4001]);
    expect(fixture.componentInstance.stash().cards[4001]).toBe(3);
  });

  it('從背包卸下實際穿戴欄位，並可穿上另一件同款飾品', async () => {
    const ring = { itemId: 2607, cards: [] };
    const { fixture } = await createFixture({ equipped: { acc2: 'worn', weapon: 'weapon' } }, {
      inventory: [
        { ...ring, uid: 'worn' }, { ...ring, uid: 'same-item' },
        { itemId: 1104, uid: 'weapon', cards: [] },
      ],
    });
    const events = bindChanges(fixture);
    selectTab(fixture, 2);
    click(fixture, '[data-uid="worn"]');
    click(fixture, '[data-gear-primary]');
    expect(events.at(-1)?.character.equipped).toEqual({ weapon: 'weapon' });

    click(fixture, '[data-uid="same-item"]');
    click(fixture, '[data-gear-primary]');
    expect(events.at(-1)?.character.equipped).toEqual({ acc1: 'same-item', weapon: 'weapon' });
  });

  it('使用實際裝備元件顯示詳細提示，並於切換或離開時關閉', async () => {
    const { fixture } = await createFixture({ equipped: { armor: 'worn', weapon: 'weapon' } }, { inventory: [
      { uid: 'worn', itemId: 2355, tier: 2, quality: 1, cards: [null], affixes: [{ stat: 'int', value: 4 }] },
      { uid: 'spare', itemId: 2357, tier: 3, quality: 3, cards: [], affixes: [{ stat: 'str', value: 6 }] },
      { uid: 'weapon', itemId: 1104, tier: 1, quality: 2, cards: [null] },
    ] });
    const i18n = TestBed.inject(TranslateService);
    await i18n.setLocale('zh-TW');
    fixture.detectChanges();
    const overlay = fixture.debugElement.injector.get(OverlayService);
    const root: HTMLElement = fixture.nativeElement;
    const armor = root.querySelector<HTMLButtonElement>('[data-slot="armor"]')!;
    const emptySlot = root.querySelector<HTMLButtonElement>('[data-slot="head_mid"]')!;

    // 預設選取武器時，護甲提示仍要顯示護甲欄的資料。
    armor.dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse' }));
    fixture.detectChanges();
    expect(overlay.tooltip()).toMatchObject({
      anchor: armor,
      title: '智力之天使之守護',
      quality: 1,
      body: {
        subtitle: '優良 · 護甲',
        lines: expect.arrayContaining(['DEF 8', '◆ +2% 傷害減免', '◇ +4 INT']),
      },
    });
    expect(root.querySelector('.eq-info > .muted')?.textContent).toContain('稀有 · 武器');
    expect(armor.getAttribute('aria-describedby')).toBe(overlay.tooltip()?.id);
    armor.focus();
    armor.click();
    fixture.detectChanges();
    armor.dispatchEvent(new PointerEvent('pointerleave', { pointerType: 'mouse' }));
    fixture.detectChanges();
    expect(overlay.tooltip()).toBeNull();
    expect(armor.hasAttribute('aria-describedby')).toBe(false);

    const candidate = root.querySelector<HTMLElement>('.cand')!;
    candidate.focus();
    fixture.detectChanges();
    expect(overlay.tooltip()).toMatchObject({
      anchor: candidate,
      title: expect.stringContaining('巴基力的鎧甲'),
      quality: 3,
      body: {
        subtitle: expect.stringContaining('史詩 · 護甲'),
        lines: expect.arrayContaining([expect.stringMatching(/^DEF \d+$/u), '◇ +6 STR']),
      },
    });
    candidate.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    fixture.detectChanges();
    expect(overlay.tooltip()).toBeNull();
    expect(document.activeElement).toBe(candidate);

    emptySlot.focus();
    expect(overlay.tooltip()).toBeNull();
    candidate.focus();
    selectTab(fixture, 2);
    expect(overlay.tooltip()).toBeNull();
    expect(candidate.isConnected).toBe(false);
  });

  it('天賦儲存副本，出征可取消選擇或連同核心一起套用', async () => {
    const talents = { 'mage.0.meteor': 5 };
    const { fixture } = await createFixture({ job: 'mage', talents });
    const changes = bindChanges(fixture);
    const root: HTMLElement = fixture.nativeElement;
    selectTab(fixture, 7);
    expect(root.querySelector('ro-talents-tab .loadouts input')).toBeNull();
    click(fixture, '[data-testid="toggle-talent-loadouts"]');
    const name = root.querySelector<HTMLInputElement>('ro-talents-tab .loadouts input')!;
    name.value = '流星';
    name.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    click(fixture, 'ro-talents-tab .loadouts button');
    expect(changes[0].character.talentLoadouts).toEqual([{ name: '流星', talents }]);
    expect(root.querySelector('[data-testid="toggle-talent-loadouts"]')?.textContent).toContain('流星');
    fixture.componentRef.setInput('character', { ...changes[0].character, talents: {} });
    fixture.detectChanges();
    selectTab(fixture, 1);
    const choice = root.querySelector<HTMLSelectElement>('ro-expedition-tab select')!;
    choice.value = '流星';
    choice.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(root.querySelector('.cp-pending')).toBeTruthy();
    click(fixture, '.cp-foot .cp-actions button');
    expect(root.querySelector('.cp-pending')).toBeNull();
    expect(choice.value).toBe('');
    expect(changes).toHaveLength(1);
    choice.value = '流星';
    choice.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    click(fixture, '[data-core="firebolt"]');
    click(fixture, '.cp-foot .cp-actions button:last-child');
    expect(changes[1].character.expedition).toEqual({ talentLoadout: '流星', core: 'firebolt', banished: [] });
    expect(changes[1].character.talents).toEqual({});
  });

  it('未解鎖可選核心，跨頁保留草稿，關閉預覽、取消與套用各自獨立', async () => {
    const { fixture, character } = await createFixture({ job: 'mage' });
    const changes = bindChanges(fixture);
    const root: HTMLElement = fixture.nativeElement;
    selectTab(fixture, 1);
    click(fixture, '[data-core="coldbolt"]');
    expect(root.querySelector<HTMLButtonElement>('.pool .ban')?.disabled).toBe(true);
    expect(fixture.componentInstance.expeditionDraft()).toEqual({ core: 'coldbolt', banished: [] });
    selectTab(fixture, 6);
    selectTab(fixture, 1);
    expect(root.querySelector('[data-core="coldbolt"]')?.getAttribute('aria-pressed')).toBe('true');
    click(fixture, 'ro-expedition-tab .summary button');
    expect(root.querySelector('ro-loadout-presets-dialog')).toBeTruthy();
    click(fixture, '.preset-backdrop');
    expect(changes).toHaveLength(0);
    click(fixture, '.cp-foot .cp-actions button');
    expect(root.querySelector('[data-core][aria-pressed=true]')).toBeNull();
    click(fixture, '[data-core="firebolt"]');
    click(fixture, '.cp-foot .cp-actions button:last-child');
    expect(changes.map(change => change.character.expedition)).toEqual([{ core: 'firebolt', banished: [] }]);
    expect(character.expedition).toBeUndefined();
  });

  it('放逐與核心互斥，額滿後可解除或重設且保留核心', async () => {
    const { fixture } = await createFixture({ job: 'mage' });
    const root: HTMLElement = fixture.nativeElement;
    vi.spyOn(fixture.componentInstance, 'banishUnlocked').mockReturnValue(true);
    selectTab(fixture, 1);
    click(fixture, '[data-core="coldbolt"]');
    expect(root.querySelector<HTMLButtonElement>('.pool .main .ban')?.disabled).toBe(true);
    expect(fixture.componentInstance.expeditionDraft()?.banished).toHaveLength(0);
    click(fixture, '.pool .ban');
    expect(root.querySelector<HTMLButtonElement>('[data-core="firebolt"]')?.disabled).toBe(true);
    for (const button of root.querySelectorAll<HTMLButtonElement>('.pool .ban:not([aria-pressed=true])')) {
      button.click();
      fixture.detectChanges();
    }
    expect(fixture.componentInstance.expeditionDraft()?.banished).toHaveLength(4);
    click(fixture, 'ro-expedition-tab .summary:nth-of-type(2) button');
    expect(fixture.componentInstance.expeditionDraft()).toEqual({ core: 'coldbolt', banished: [] });
  });

  it('C3 預設裝備並切換八個分頁，兩種未分配點數保持可見', async () => {
    const { fixture } = await createFixture();
    const el = fixture.nativeElement as HTMLElement;
    await TestBed.inject(TranslateService).setLocale('zh-TW');
    fixture.detectChanges();

    const tabs = el.querySelectorAll('[role="tab"]');
    expect(tabs.length).toBe(8);
    expect(fixture.componentInstance.activeTab()).toBe('equip');
    expect(el.querySelector('.cp-tabrow .gs-total')).toBeNull();
    expect(el.querySelector('.ro-title .gs-total')?.textContent).toContain('GS ');

    const tabsByContent = [
      'ro-equip-tab', 'ro-expedition-tab', 'ro-inv-tab', 'ro-cards-tab', 'ro-pet-roster',
      'ro-cosmetic-wardrobe', 'ro-stats-tab', 'ro-talents-tab',
    ];
    for (const [index, selector] of tabsByContent.entries()) {
      selectTab(fixture, index);
      expect(el.querySelector(selector)).toBeTruthy();
      expect(el.querySelectorAll('.avatar-gs, .gs-total')).toHaveLength(1);
      expect(el.querySelectorAll('[role="tab"]')[index].getAttribute('aria-selected')).toBe('true');
      expect(el.querySelector('[data-points="stats"]')?.textContent?.trim()).toBe('剩餘點數 80');
      expect(el.querySelector('[data-points="talents"]')?.textContent?.trim()).toBe('剩餘天賦 10');
    }
  });

  it('共用浮起式分頁可用鍵盤首尾循環，切換時沿用同一個角色標頭', async () => {
    const { fixture } = await createFixture();
    const root: HTMLElement = fixture.nativeElement;
    const header = root.querySelector('ro-character-header')!;
    const tabs = header.querySelectorAll<HTMLButtonElement>('.tabs.raised [role="tab"]');
    expect(tabs).toHaveLength(8);
    for (const [key, index] of [['ArrowLeft', 7], ['ArrowRight', 0], ['End', 7], ['Home', 0]] as const) {
      header.querySelector('[aria-selected="true"]')!.dispatchEvent(new KeyboardEvent('keydown', { key }));
      fixture.detectChanges();
      expect(root.querySelector('ro-character-header')).toBe(header);
      expect(header.querySelectorAll('[tabindex="0"]')).toHaveLength(1);
      expect(tabs[index].getAttribute('aria-selected')).toBe('true');
      expect(document.activeElement).toBe(tabs[index]);
    }
  });

  it('各自依點數隱藏零值，八個分頁均顯示剩餘點數', async () => {
    const { fixture, character } = await createFixture();
    const root: HTMLElement = fixture.nativeElement;
    await TestBed.inject(TranslateService).setLocale('zh-TW');
    const firstTalent = getJobTalents('swordsman').find((node) => node.row === 0 && !node.req)!;
    const spentStats = { ...initialStats(), str: 9, agi: 9, vit: 9 };
    const availableStats = { ...initialStats(), str: 16, dex: 6 };
    const cases = [
      { stats: spentStats, talents: { [firstTalent.id]: 1 }, visible: [] },
      { stats: spentStats, talents: {}, visible: ['剩餘天賦 1'] },
      { stats: availableStats, talents: { [firstTalent.id]: 1 }, visible: ['剩餘點數 3'] },
      { stats: availableStats, talents: {}, visible: ['剩餘點數 3', '剩餘天賦 1'] },
    ];

    for (const { stats, talents, visible } of cases) {
      fixture.componentRef.setInput('character', { ...character, level: 1, jobLevel: 1, stats, talents });
      fixture.detectChanges();
      for (let tab = 0; tab < 8; tab++) {
        selectTab(fixture, tab);
        expect([...root.querySelectorAll('.cp-header .points-pill')].map((pill) => pill.textContent?.trim())).toEqual(visible);
      }
    }
  });

  it('點選標頭的素質與天賦點數會切換到對應分頁', async () => {
    const { fixture } = await createFixture();
    const root: HTMLElement = fixture.nativeElement;
    click(fixture, '[data-points="stats"]');
    expect(fixture.componentInstance.activeTab()).toBe('stats');
    expect(root.querySelector('ro-stats-tab')).toBeTruthy();
    click(fixture, '[data-points="talents"]');
    expect(fixture.componentInstance.activeTab()).toBe('talents');
    expect(root.querySelector('ro-talents-tab')).toBeTruthy();
  });

  it('C3 裝備與背包標記本職未讀裝備，查看單件才清除其標記', async () => {
    const { fixture } = await createFixture(undefined, { inventory: [
      { uid: 'w1', itemId: 1104, cards: [], isNew: true },
      { uid: 'w2', itemId: 1104, cards: [], isNew: true },
      { uid: 'other', itemId: 1104, cards: [], isNew: true, owner: 'other-character' },
    ] });
    const events = bindChanges(fixture);
    const root: HTMLElement = fixture.nativeElement;
    expect(root.querySelectorAll('[role="tab"].has-new')).toHaveLength(2);
    selectTab(fixture, 2);
    expect(events).toHaveLength(0);
    click(fixture, '[data-uid="w1"]');
    expect(events.at(-1)?.stash.inventory[1].isNew).toBe(true);
    expect(root.querySelectorAll('[role="tab"].has-new')).toHaveLength(2);
    click(fixture, '[data-uid="w2"]');
    expect(root.querySelectorAll('[role="tab"].has-new')).toHaveLength(0);
    expect(events.at(-1)?.stash.inventory[2].isNew).toBe(true);
  });

  it('裝備詳情只移除本件卡片，取消時保留所有卡槽', async () => {
    const { fixture } = await createFixture({ equipped: { armor: 'a1', weapon: 'w1' } }, {
      inventory: [
        { uid: 'a1', itemId: 2357, cards: [4001] },
        { uid: 'w1', itemId: 1104, cards: [4004] },
      ],
      cards: {},
    });
    const events = bindChanges(fixture);
    click(fixture, '[data-strip-gear-cards]');
    await answer(fixture, 'cancel');
    expect(events).toHaveLength(0);
    click(fixture, '[data-strip-gear-cards]');
    await answer(fixture, 'confirm');
    expect(events[0].stash.inventory.map(gear => gear.cards)).toEqual([[4001], [null]]);
    expect(events[0].stash.cards).toEqual({ 4004: 1 });
  });

  it('C4 確認後拔除身上全部卡片並退回帳號卡冊，產出合法存檔結構', async () => {
    const { fixture } = await createFixture({ equipped: { armor: 'a1', weapon: 'w1' } }, {
      inventory: [
        { uid: 'a1', itemId: 2357, cards: [4001, null, 4001] },
        { uid: 'w1', itemId: 1104, cards: [4004] },
        { uid: 'spare', itemId: 2357, cards: [4001] },
      ],
      cards: { 4001: 2 },
    });
    const events = bindChanges(fixture);
    click(fixture, '[data-testid="strip-equipped-cards"]');
    await answer(fixture, 'cancel');
    expect(events).toHaveLength(0);
    click(fixture, '[data-testid="strip-equipped-cards"]');
    await answer(fixture, 'confirm');
    const { character, stash } = events[0];
    expect(character.equipped).toEqual({ armor: 'a1', weapon: 'w1' });
    expect(stash.cards).toEqual({ 4001: 4, 4004: 1 });
    expect(stash.inventory.map(({ cards }) => cards)).toEqual([[null, null, null], [null], [4001]]);
    expect(isCharacterV1(character)).toBe(true);
    expect(isAccountStashV1(stash)).toBe(true);
    expect((fixture.nativeElement as HTMLElement).querySelector('[data-testid="strip-equipped-cards"]')).toBeNull();
  });

  it('背包選擇第二個飾品及刺客副手，卡片可取消、移轉或留在原裝備', async () => {
    const { fixture } = await createFixture({
      job: 'assassin', promotion: 'assassin', equipped: { weapon: 'main', shield: 'off', acc1: 'left', acc2: 'right' },
    }, { inventory: [
      { uid: 'left', itemId: 2609, cards: [] }, { uid: 'right', itemId: 2608, cards: [4079] },
      { uid: 'ring', itemId: 2607, cards: [null] }, { uid: 'main', itemId: 1207, cards: [] },
      { uid: 'off', itemId: 1216, cards: [4115] }, { uid: 'dagger', itemId: 1219, cards: [null] },
      { uid: 'sword', itemId: 1105, cards: [null] }, { uid: 'shield', itemId: 2104, cards: [4322] },
      { uid: 'katar', itemId: 1252, cards: [null] },
    ] });
    const root: HTMLElement = fixture.nativeElement;
    const events = bindChanges(fixture);
    selectTab(fixture, 2);
    click(fixture, '[data-uid="ring"]');
    expect(root.querySelectorAll('[data-equip-slot]')).toHaveLength(2);
    click(fixture, '[data-equip-slot="acc2"]');
    await answer(fixture, 'move');
    expect(events.at(-1)?.character.equipped).toMatchObject({ acc1: 'left', acc2: 'ring' });
    expect(events.at(-1)?.stash.inventory.find(item => item.uid === 'ring')?.cards).toEqual([4079]);
    expect(root.querySelectorAll('[data-equip-slot]')).toHaveLength(0);
    click(fixture, '[data-category="shield"]');
    expect(root.querySelector('[data-uid="katar"]')).toBeNull();
    expect(root.querySelector('[data-category="shield"] small')?.textContent?.trim()).toBe('5');
    click(fixture, '[data-uid="dagger"]');
    click(fixture, '[data-equip-slot="shield"]');
    await answer(fixture, 'cancel');
    expect(fixture.componentInstance.character().equipped['shield']).toBe('off');
    click(fixture, '[data-equip-slot="shield"]');
    await answer(fixture, 'move');
    expect(events.at(-1)?.character.equipped).toMatchObject({ weapon: 'main', shield: 'dagger' });
    expect(events.at(-1)?.stash.inventory.find(item => item.uid === 'dagger')?.cards).toEqual([4115]);
    click(fixture, '[data-uid="sword"]');
    click(fixture, '[data-equip-slot="shield"]');
    await answer(fixture, 'keep');
    expect(events.at(-1)?.stash.inventory.find(item => item.uid === 'dagger')?.cards).toEqual([4115]);
    click(fixture, '[data-uid="shield"]');
    click(fixture, '[data-equip-slot="shield"]');
    click(fixture, '[data-uid="sword"]');
    click(fixture, '[data-equip-slot="shield"]');
    expect(events.at(-1)?.stash.inventory.find(item => item.uid === 'shield')?.cards).toEqual([4322]);
    expect(events.at(-1)?.character.equipped['shield']).toBe('sword');
    click(fixture, '[data-category="weapon"]');
    click(fixture, '[data-uid="katar"]');
    expect(root.querySelectorAll('[data-equip-slot]')).toHaveLength(1);
    click(fixture, '[data-equip-slot="weapon"]');
    expect(events.at(-1)?.character.equipped['shield']).toBeUndefined();
  });

  it('C6 換裝只移至空孔，插卡、替換與拔卡往返後逐種卡片數量守恆', async () => {
    const { fixture, stash } = await createFixture({ equipped: { armor: 'old' } }, { inventory: [
      { uid: 'old', itemId: 2357, cards: [4001, 4001] },
      { uid: 'new', itemId: 2357, cards: [null] },
    ], cards: { 4001: 1, 4002: 1 } });
    const events = bindChanges(fixture);
    const panel = fixture.componentInstance;
    const equip = panel.onEquipToSlot('new', 'armor');
    await answer(fixture, 'move');
    await equip;
    expect(events.at(-1)?.stash.inventory.map(({ cards }) => cards)).toEqual([[null, 4001], [4001]]);
    panel.onSocketCard('new', 0, 4002);
    fixture.detectChanges();
    panel.onUnsocketCard('new', 0);
    fixture.detectChanges();
    panel.onSocketCard('new', 0, 4001);
    fixture.detectChanges();

    const total = (account: typeof stash) => {
      const counts = { ...account.cards };
      for (const card of account.inventory.flatMap(({ cards }) => cards)) {
        if (card) counts[card] = (counts[card] ?? 0) + 1;
      }
      return counts;
    };
    expect(events).toHaveLength(4);
    for (const { stash: updated } of events) expect(total(updated)).toEqual(total(stash));
  });

  it('在素質分頁可配點並在天賦分頁可投資天賦點數', async () => {
    const { fixture } = await createFixture();
    const emitted: unknown[] = [];
    fixture.componentInstance.stateChanged.subscribe((ev) => emitted.push(ev));

    fixture.componentInstance.onTabChange('stats');
    fixture.detectChanges();
    fixture.componentInstance.onAdjustStat('str', 1);
    expect(emitted.length).toBeGreaterThan(0);

    fixture.componentInstance.onTabChange('talents');
    fixture.detectChanges();
    const row0 = getJobTalents('swordsman').find((n) => n.row === 0 && !n.req)!;
    const prevCount = emitted.length;
    fixture.componentInstance.onAllocateTalent(row0.id);
    expect(emitted.length).toBe(prevCount + 1);
  });

  it('C7 加減點立即更新雷達圖', async () => {
    const { fixture } = await createFixture();
    bindChanges(fixture);
    selectTab(fixture, 6);
    const root: HTMLElement = fixture.nativeElement;
    const points = () => root.querySelector('.radar-fill')?.getAttribute('points');
    const before = points();
    click(fixture, '#cp-prim button[aria-label="+ STR"]');
    expect(points()).not.toBe(before);
    click(fixture, '#cp-prim button[aria-label="− STR"]');
    expect(points()).toBe(before);
  });

  it('狀態分頁顯示雷達頂點、配點按鈕、四組共 24 項能力值、重置鈕與頁尾進度', async () => {
    const { fixture } = await createFixture({ level: 2, equipped: { weapon: 'w1' } }, {
      inventory: [{ uid: 'w1', itemId: 1104, cards: [], affixes: [{ stat: 'str', value: 3 }] }],
    });
    const root: HTMLElement = fixture.nativeElement;
    selectTab(fixture, 6);

    const radar = root.querySelector('#cp-radar')!;
    const compactText = (node: Element | null) => node?.textContent?.replace(/\s+/g, ' ').trim();
    expect(radar.querySelectorAll('.radar-label')).toHaveLength(6);
    const str = radar.querySelector('.radar-label[data-stat="str"]')!;
    expect(compactText(str)).toBe('STR');
    expect(compactText(root.querySelector('.radar-scale'))).toContain('0–20');
    expect(compactText(root.querySelector('.status-left b'))).toBe('51');

    const row = root.querySelector('#cp-prim [data-stat="str"]')!;
    expect(Array.from(row.querySelectorAll('button.small'), compactText)).toEqual(['−', '+']);
    expect(compactText(row.querySelector('.prim-val'))).toBe('1');
    expect(compactText(row.querySelector('.prim-bonus'))).toBe('+3');
    expect(compactText(row.querySelector('.prim-cost'))).toMatch(/ 2$/);
    expect(root.querySelectorAll('#cp-derived .derived-item:has(> dt + dd)')).toHaveLength(24);
    expect(root.querySelectorAll('#cp-derived .stat-group')).toHaveLength(4);
    const labels = Array.from(root.querySelectorAll('#cp-derived dt'), compactText);
    expect(new Set(labels).size).toBe(24);

    const reset = root.querySelector('.status-foot')!;
    expect(reset.querySelector('.hint-mouse')?.textContent).toContain('10');
    expect(reset.querySelector('.hint-touch')?.textContent).toContain('10');
    expect(reset.querySelector('#cp-stat-reset')).toBeTruthy();
    expect(root.querySelector('.panel-window.cp-fixed-actions > .cp-foot')).toBeTruthy();
  });

  it('一轉天賦樹上方顯示花費與鎖定原因，重置放在職業工具列', async () => {
    const { fixture } = await createFixture({ jobLevel: 3, talents: { 'swordsman.0.tempered': 1, 'swordsman.0.coup': 1 } });
    const root: HTMLElement = fixture.nativeElement;
    selectTab(fixture, 7);

    const job = root.querySelector<HTMLSelectElement>('[data-testid="talent-job"]')!;
    expect(job.value).toBe('swordsman');
    expect(job.options[1].disabled).toBe(true);
    expect(root.querySelector('.job-detail')?.textContent).toMatch(/1\s*[／/]\s*3/);
    expect(root.querySelector('.job-note:not(.loadout-dirty)')?.textContent)
      .toContain(TestBed.inject(TranslateService).t('talent.panel.promotionHint'));
    expect(root.querySelector('[data-talent-id="swordsman.0.tempered"]')).toBeNull();
    expect(root.querySelector('[data-talent-id="swordsman.0.coup"]')?.getAttribute('aria-pressed')).toBe('true');
    expect(root.querySelector<HTMLButtonElement>('.job-toolbar [data-testid="reset-talents"]')?.disabled).toBe(false);
    expect(root.querySelector('ro-character-header .cp-job-close')).toBeTruthy();
  });

  it('重置素質可以點擊，且只在已配點時更新角色', async () => {
    const { fixture } = await createFixture();
    const root: HTMLElement = fixture.nativeElement;
    const events = bindChanges(fixture);
    selectTab(fixture, 6);

    expect(root.querySelector<HTMLButtonElement>('#cp-stat-reset')?.disabled).toBe(false);
    click(fixture, '#cp-stat-reset');
    expect(events).toHaveLength(0);

    click(fixture, '#cp-prim button[aria-label="+ STR"]');
    expect(events[0].character.stats.str).toBe(2);
    click(fixture, '#cp-stat-reset');
    expect(events[1].character.stats).toEqual(initialStats());
  });

  it('二轉可直接跨分類配點，沒有選擇專精的步驟', async () => {
    const { fixture } = await createFixture({ promotion: 'knight', jobLevel: 50 });
    const events = bindChanges(fixture);
    selectTab(fixture, 7);
    const root: HTMLElement = fixture.nativeElement;
    expect(root.querySelector<HTMLSelectElement>('[data-testid="talent-job"]')?.value).toBe('knight');
    expect(root.querySelector('.spec-btn')).toBeNull();
    for (const branch of [0, 1, 2]) {
      const node = getJobTalents('knight').find(n => n.branch === branch && n.row === 0)!;
      click(fixture, '[data-talent-id="' + node.id + '"]');
      expect(events.at(-1)?.character.talents[node.id]).toBe(1);
    }
    expect(events.at(-1)?.character.spec).toBeUndefined();
  });

  it('同一角色在前職配點及退點後保留選擇，換角後預選現職', async () => {
    const { fixture, character } = await createFixture({ promotion: 'knight', jobLevel: 20, talents: {} });
    const events = bindChanges(fixture);
    const root: HTMLElement = fixture.nativeElement;
    selectTab(fixture, 7);
    const job = selectTalentJob(fixture, 'swordsman');

    const node = root.querySelector<HTMLElement>('[data-talent-id="swordsman.0.coup"]')!;
    node.click();
    fixture.detectChanges();
    expect(events.at(-1)?.character.talents['swordsman.0.coup']).toBeGreaterThan(0);
    expect(job.value).toBe('swordsman');

    node.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
    fixture.detectChanges();
    expect(events).toHaveLength(2);
    expect(events.at(-1)?.character.talents['swordsman.0.coup'] ?? 0).toBe(0);
    expect(job.value).toBe('swordsman');

    fixture.componentRef.setInput('character', { ...character, id: 'c-ui-2' });
    fixture.detectChanges();
    expect(job.value).toBe('knight');
  });

  it('舊進階角色不需購買第二專精即可投入螺旋擊刺', async () => {
    const { fixture } = await createFixture({
      job: 'knight', promotion: 'knight', advancedJob: 'lord_knight', spec: 0, jobLevel: 50,
    }, { kafra: 200 });
    const events = bindChanges(fixture);
    selectTab(fixture, 7);
    selectTalentJob(fixture, 'knight');
    const root: HTMLElement = fixture.nativeElement;
    expect(root.querySelector('[data-testid=reset-specialization]')).toBeNull();
    click(fixture, '[data-talent-id="advanced_spiral.mastery"]');
    expect(events.at(-1)?.character.talents['advanced_spiral.mastery']).toBe(1);
    expect(events.at(-1)?.stash.kafra).toBe(200);
  });

  it('一轉與二轉天賦均可免費重置', async () => {
    const first = getJobTalents('swordsman').find((node) => node.row === 0 && !node.req)!;
    const second = getJobTalents('knight').find((node) => node.branch === 0 && node.row === 0 && !node.req)!;
    const { fixture } = await createFixture({ promotion: 'knight', spec: 0, jobLevel: 50,
      talents: { [first.id]: 2, [second.id]: 1 } }, { kafra: 199 });
    const events = bindChanges(fixture);
    selectTab(fixture, 7);
    selectTalentJob(fixture, 'swordsman');
    click(fixture, '[data-testid="reset-talents"]');
    await answer(fixture, 'confirm');
    expect(events.at(-1)?.character.talents).toEqual({ [second.id]: 1 });
    expect(events.at(-1)?.stash.kafra).toBe(199);
    selectTalentJob(fixture, 'knight');
    click(fixture, '[data-testid="reset-talents"]');
    await answer(fixture, 'confirm');
    expect(events.at(-1)?.stash.kafra).toBe(199);
    expect(events.at(-1)?.character.talents).toEqual({});
    expect((fixture.nativeElement as HTMLElement).querySelectorAll('.spec-btn')).toHaveLength(0);
  });

  it('重置確認列出所選職業與點數，換角後捨棄原操作', async () => {
    const { fixture, character } = await createFixture({
      promotion: 'knight', jobLevel: 20, talents: { 'swordsman.0.coup': 2 },
    });
    const events = bindChanges(fixture);
    const i18n = TestBed.inject(TranslateService);
    selectTab(fixture, 7);
    selectTalentJob(fixture, 'swordsman');
    click(fixture, '[data-testid="reset-talents"]');
    const message = fixture.debugElement.injector.get(OverlayService).activeDialog()?.request.message;
    expect(message).toContain(i18n.t('job.swordsman.name'));
    expect(message).toContain('2');
    expect(message).toContain('48');
    expect(message).toContain('50');
    fixture.componentRef.setInput('character', { ...character, id: 'c-ui-2' });
    fixture.detectChanges();
    await answer(fixture, 'confirm');
    expect(events).toHaveLength(0);
  });

  it('C10 角色面板連接五格本機方案，可儲存、確認覆寫、改名、載入與清空', async () => {
    const { fixture, character, stash } = await createFixture();
    const root: HTMLElement = fixture.nativeElement;
    const events = bindChanges(fixture);
    const repo = TestBed.inject(LocalPresetRepository);
    fixture.componentInstance.presetsOpen.set(true);
    fixture.detectChanges();
    expect(root.querySelectorAll('.ps-card')).toHaveLength(5);
    click(fixture, '.ps-card[data-slot="4"] [data-action="save"]');
    expect(repo.listForCharacter(character.id)[4]?.data).toEqual(captureLoadoutPreset(character, stash));

    fixture.componentRef.setInput('character', { ...character, stats: { ...character.stats, str: 4 } });
    fixture.detectChanges();
    click(fixture, '.ps-card[data-slot="4"] [data-action="save"]');
    expect(root.querySelector('ro-overlay-host dialog')).toBeTruthy();
    await answer(fixture, 'cancel');
    expect(repo.listForCharacter(character.id)[4]?.data.s[0]).toBe(1);
    click(fixture, '.ps-card[data-slot="4"] [data-action="save"]');
    await answer(fixture, 'save');
    expect(repo.listForCharacter(character.id)[4]?.data.s[0]).toBe(4);

    click(fixture, '.ps-card[data-slot="4"] .ps-pen');
    const name = root.querySelector<HTMLInputElement>('.ps-name-input')!;
    name.value = 'Nova A';
    name.dispatchEvent(new Event('input'));
    name.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    fixture.detectChanges();
    expect(root.querySelector('[data-slot="4"] .ps-title')?.textContent).toBe('Nova A');

    fixture.componentRef.setInput('character', character);
    fixture.detectChanges();
    click(fixture, '.ps-card[data-slot="4"] [data-action="load"]');
    expect(events.at(-1)?.character.stats.str).toBe(4);
    click(fixture, '.ps-card[data-slot="4"] [data-action="clear"]');
    expect(repo.listForCharacter(character.id)[4]).toBeNull();
  });

  it('C10 方案標記遺失裝備，載入時略過欄位並保留底部提醒', async () => {
    const { fixture, character } = await createFixture();
    const root: HTMLElement = fixture.nativeElement;
    const events = bindChanges(fixture);
    const repo = TestBed.inject(LocalPresetRepository);
    const missing = { ...character, equipped: { armor: 'sold' } };
    repo.saveSlot(character.id, 0, captureLoadoutPreset(missing, normalizeAccountStash({
      inventory: [{ uid: 'sold', itemId: 2357, cards: [4001] }],
    })));
    fixture.componentInstance.presetsOpen.set(true);
    fixture.detectChanges();
    expect(root.querySelector('.ps-gear-item.gone')).toBeTruthy();
    click(fixture, '.ps-card[data-slot="0"] [data-action="load"]');
    expect(events.at(-1)?.character.equipped['armor']).toBeUndefined();
    expect(root.querySelector('.ps-note')?.textContent?.trim()).toBeTruthy();
  });

  it('異動裝備與點數時角色總 GS 與點數即時重算；素質加減停用邊界與衍生屬性 ▲/▼ 及天賦鎖定提示生效', async () => {
    const { fixture, character } = await createFixture({ level: 1, jobLevel: 10 });
    const root: HTMLElement = fixture.nativeElement;
    bindChanges(fixture);

    // 1. 人物下方的總 GS 隨穿戴裝備即時重算。
    const gsBefore = root.querySelector('.ro-title .gs-total')?.textContent?.trim();
    fixture.componentInstance.onEquipToSlot('w1', 'weapon');
    fixture.detectChanges();
    const gsAfter = root.querySelector('.ro-title .gs-total')?.textContent?.trim();
    expect(gsAfter).not.toBe(gsBefore);
    expect(gsAfter).toContain(String(fixture.componentInstance.totalGearScore()));

    // 2. 素質分頁：數值為 1 時 − 按鈕停用；+ STR 後剩餘點數減少且受影響的衍生屬性顯示 ▲，− STR 後顯示 ▼
    selectTab(fixture, 6);
    const statPillBefore = root.querySelector('[data-points="stats"]')?.textContent;
    const minusStr = () => root.querySelector<HTMLButtonElement>('#cp-prim button[aria-label="− STR"]')!;
    const plusStr = () => root.querySelector<HTMLButtonElement>('#cp-prim button[aria-label="+ STR"]')!;
    expect(minusStr().disabled).toBe(true);
    expect(plusStr().disabled).toBe(false);

    click(fixture, '#cp-prim button[aria-label="+ STR"]');
    expect(root.querySelector('[data-points="stats"]')?.textContent).not.toBe(statPillBefore);
    expect(minusStr().disabled).toBe(false);
    expect(root.querySelector('#cp-derived .derived-item.hit.up dd')?.textContent).toContain('▲');

    click(fixture, '#cp-prim button[aria-label="− STR"]');
    expect(root.querySelector('#cp-derived .derived-item.hit.down dd')?.textContent).toContain('▼');

    // 數值達 99（或點數不足）時 + 按鈕停用
    fixture.componentRef.setInput('character', { ...character, level: 99, stats: { ...character.stats, str: 99 } });
    fixture.detectChanges();
    expect(plusStr().disabled).toBe(true);

    // 直接解鎖先前有連線的卡片，第二次點按會全額退點。
    selectTab(fixture, 7);
    const talentPillBefore = root.querySelector('[data-points="talents"]')?.textContent;
    const former = getJobTalents('swordsman').find(n => !!n.req)!;
    const selector = `[data-talent-id="${former.id}"]`;
    click(fixture, selector);
    expect(root.querySelector(selector)?.getAttribute('aria-pressed')).toBe('true');
    click(fixture, selector);
    expect(root.querySelector('[data-points="talents"]')?.textContent).toBe(talentPillBefore);
    const openNode = getJobTalents('swordsman').find((n) => n.row === 0 && !n.req)!;
    click(fixture, `[data-talent-id="${openNode.id}"]`);
    expect(root.querySelector('[data-points="talents"]')?.textContent).not.toBe(talentPillBefore);
  });
});

describe('CharacterPanel 分頁視窗與返回操作', () => {
  it('八個分頁共用角色等級、即時餘額與唯一的關閉操作', async () => {
    const { fixture, stash, character } = await createFixture();
    const root: HTMLElement = fixture.nativeElement;
    await TestBed.inject(TranslateService).setLocale('zh-TW');
    const close = vi.fn();
    fixture.componentInstance.closed.subscribe(close);
    for (let index = 0; index < 8; index++) {
      selectTab(fixture, index);
      const title = root.querySelector('ro-character-header .ro-title-text')?.textContent;
      expect(title).toContain(character.name);
      expect(title).toContain(`Base Lv ${character.level} / Job Lv ${character.jobLevel}`);
      expect(root.querySelector('.ro-title .cp-wallet')?.textContent).toContain('卡普拉點數 500');
      expect(root.querySelector('.ro-window-close, .cp-exp')).toBeNull();
      expect(root.querySelectorAll('.cp-foot .cp-close, .cp-job-close')).toHaveLength(1);
      expect(root.querySelectorAll('.cp-foot .cp-actions')).toHaveLength(index === 1 ? 1 : 0);
    }
    fixture.componentRef.setInput('stash', { ...stash, kafra: 700 });
    fixture.detectChanges();
    expect(root.querySelector('.cp-wallet')?.textContent).toContain('卡普拉點數 700');
    click(fixture, '.cp-job-close');
    expect(close).toHaveBeenCalledOnce();
  });
});

it('事蹟記錄者確認購買後重新開啟角色頁即可放逐，卸盾後重驗草稿', async () => {
  const { fixture, character, stash } = await createFixture({ equipped: { shield: 'guard' } },
    normalizeAccountStash({ inventory: [{ uid: 'guard', itemId: 2101, quality: 1, tier: 1, cards: [] }] }));
  expect(fixture.componentInstance.banishUnlocked()).toBe(false);
  fixture.destroy();
  TestBed.inject(LOCAL_STORAGE_PORT).write(ACHIEVEMENT_STORAGE_KEY, JSON.stringify({ stages: ['prontera', 'sewer'] }));
  const npc = TestBed.createComponent(AchievementsComponent);
  npc.componentRef.setInput('initialTab', 'perks');
  npc.detectChanges();
  await npc.whenStable();
  npc.detectChanges();
  const shop: HTMLElement = npc.nativeElement;
  for (const selector of ['[data-perk="banish"] button', '[data-confirm-banish]']) {
    shop.querySelector<HTMLButtonElement>(selector)!.click();
    npc.detectChanges();
  }
  npc.destroy();
  const panel = TestBed.createComponent(CharacterPanelComponent);
  panel.componentRef.setInput('character', character);
  panel.componentRef.setInput('stash', stash);
  panel.detectChanges();
  selectTab(panel, 1);
  expect(panel.componentInstance.banishUnlocked()).toBe(true);
  click(panel, '.pool .ban');
  expect(panel.componentInstance.expeditionDraft()?.banished).toHaveLength(1);
  const root: HTMLElement = panel.nativeElement;
  expect(root.querySelector('ro-expedition-tab select')).toBeNull();
  click(panel, '[data-core="shield_bash"]');
  panel.detectChanges();
  expect(panel.componentInstance.expeditionDraft()?.core).toBe('shield_bash');
  panel.componentRef.setInput('character', { ...character, equipped: {} });
  panel.detectChanges();
  expect(root.querySelector('[data-core][aria-pressed=true]')).toBeNull();
  expect(root.querySelector('ro-expedition-tab [role=alert]')).toBeTruthy();
});

it.each(['sell', 'discard'] as const)('批量 %s 只更新一次倉庫，歸還卡片並依操作結算售價', async mode => {
  const { fixture } = await createFixture({ equipped: {} }, {
    inventory: [
      { uid: 'first', itemId: 1104, tier: 1, quality: 0, cards: [4001] },
      { uid: 'second', itemId: 1104, tier: 1, quality: 0, cards: [] },
      { uid: 'safe', itemId: 1104, safe: true, cards: [] },
    ],
    kafra: 500, cards: { 4001: 1 },
  });
  selectTab(fixture, 2);
  const events = bindChanges(fixture);
  click(fixture, '[data-bulk-mode="' + mode + '"]');
  click(fixture, '[data-bulk-all]');
  click(fixture, '[data-bulk-review]');
  expect(events).toHaveLength(0);
  click(fixture, '[data-bulk-arm]');
  click(fixture, '[data-bulk-confirm]');
  expect(events).toHaveLength(1);
  const stash = fixture.componentInstance.stash();
  expect(stash.inventory.map(gear => gear.uid)).toEqual(['safe']);
  expect(stash.cards[4001]).toBe(2);
  expect(stash.kafra).toBe(mode === 'sell' ? 520 : 500);
});

it('出征配置呈現鎖定提示、配額進度條、核心與放逐徽章及可折疊計時摘要', async () => {
  const { fixture } = await createFixture({ job: 'mage' });
  await TestBed.inject(TranslateService).setLocale('zh-TW');
  const root: HTMLElement = fixture.nativeElement;
  selectTab(fixture, 1);

  expect(root.querySelector('ro-expedition-tab .locked-pill')).toBeTruthy();
  expect(root.querySelector('ro-expedition-tab .status-banner.locked')).toBeTruthy();
  expect(root.querySelector('ro-expedition-tab .banish-bar')).toBeNull();
  expect(root.querySelector('ro-expedition-tab .timing-summary')?.textContent?.trim().length).toBeGreaterThan(0);

  vi.spyOn(fixture.componentInstance, 'banishUnlocked').mockReturnValue(true);
  fixture.detectChanges();
  click(fixture, '[data-core="firebolt"]');
  click(fixture, '.pool .ban:not(:disabled)');

  expect(root.querySelector('ro-expedition-tab .locked-pill')).toBeNull();
  expect(root.querySelector('ro-expedition-tab .banish-bar-fill')?.getAttribute('style')).toContain('width: 25%');
  expect(root.querySelector('ro-expedition-tab article.main .badge.core')?.textContent?.trim()).toBe('★ 核心');
  expect(root.querySelector('ro-expedition-tab article.banned .badge.banned-badge')?.textContent?.trim()).toBe('已放逐');

  const details = root.querySelector<HTMLDetailsElement>('ro-expedition-tab details.timing-card')!;
  details.open = true;
  details.dispatchEvent(new Event('toggle'));
  fixture.detectChanges();
  expect(root.querySelector('ro-expedition-tab .timing-action')?.textContent?.trim()).toBe('收合詳情');
});
