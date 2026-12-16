import { TestBed } from '@angular/core/testing';
import type { ComponentFixture } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';

import { AchievementsComponent } from '../../achievements';
import { ACHIEVEMENT_STORAGE_KEY, isAccountStashV1, normalizeAccountStash, type AccountStashV1 } from '@game/inventory';
import { createCharacter, initialStats, isCharacterV1, type Character } from '@game/characters';
import { ForgeQuality, rollForgePilot, captureLoadoutPreset } from '@game/equipment';
import { getJobTalents } from '@game/skills';
import { LocalPresetRepository } from '@web/adapters/loadout-presets';
import { TranslateService } from '@web/adapters/locale';
import { LOCAL_STORAGE_PORT } from '@web/adapters/storage';
import { OverlayService } from '@web/ui/controls';
import { BlacksmithDialogComponent } from '../../blacksmith';
import { CharacterPanelComponent } from '../index';
import type { CharacterPanelChangeEvent } from '../model/character-panel.types';
import { useLocaleFixtures } from '@web/adapters/locale/testing';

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

async function answer(fixture: ComponentFixture<CharacterPanelComponent>, action: string): Promise<void> {
  const overlay = fixture.debugElement.injector.get(OverlayService);
  expect(overlay.activeDialog()?.request.actions.some(({ id }) => id === action)).toBe(true);
  overlay.closeTopDialog(action);
  await fixture.whenStable();
  fixture.detectChanges();
}

describe('CharacterPanelComponent', () => {
  it('從已穿戴裝備插卡、鑲嵌並確認拆卸，同步更新庫存和裝備欄', async () => {
    const gear = rollForgePilot({
      uid: 'shield', itemId: 2104, quality: ForgeQuality.Epic,
      cards: [null], jewels: [null], runes: [null],
    }, () => 0.3)!;
    const { fixture: panel } = await createFixture({ equipped: { shield: gear.uid } }, {
      inventory: [gear], kafra: 12, cards: { 4066: 1 }, jewels: { 'g.str.2': 1 }, runes: { poringGel: 1 },
    });
    const fixture = TestBed.createComponent(BlacksmithDialogComponent);
    fixture.componentRef.setInput('character', panel.componentInstance.character());
    fixture.componentRef.setInput('stash', panel.componentInstance.stash());
    panel.componentInstance.smithRequested.subscribe(uid => fixture.componentRef.setInput('socketUid', uid));
    fixture.componentInstance.socketChanged.subscribe(({ stash }) => fixture.componentRef.setInput('stash', stash));
    click(panel, '[data-slot="shield"]');
    click(panel, '[data-open-gear-socket="shield"]');
    fixture.detectChanges();
    expect(fixture.componentInstance.activeTab()).toBe('sockets');
    expect(fixture.componentInstance.selectedGear()?.uid).toBe('shield');
    const root: HTMLElement = fixture.nativeElement;
    const component = fixture.componentInstance;
    expect(root.querySelector('ro-gear-socket-panel')).toBeTruthy();

    click(fixture, '[data-socket-item="4066"]');
    expect(component.stash().cards[4066]).toBeUndefined();
    expect(root.querySelector('[data-forge-hole="jewel-0"]')).toBeNull();
    expect(component.stash().jewels?.['g.str.2']).toBe(1);
    click(fixture, '[data-forge-hole="rune-0"]');
    click(fixture, '[data-socket-item="poringGel"]');
    expect(component.stash().runes?.['poringGel']).toBeUndefined();
    expect(component.stash().inventory[0]).toMatchObject({
      cards: [4066], jewels: [null], runes: ['poringGel'],
    });

    click(fixture, '[data-forge-hole="card-0"]');
    click(fixture, '[data-forge-hole="card-0"]');
    expect(root.querySelector('[data-forge-remove]')).toBeNull();
    click(fixture, '[data-forge-hole="card-0"]');
    expect(root.querySelector<HTMLButtonElement>('[data-forge-remove]')?.disabled).toBe(true);
    fixture.componentRef.setInput('stash', { ...component.stash(), kafra: 80 });
    fixture.detectChanges();
    const dialog = root.querySelector<HTMLDialogElement>('.socket-confirmation')!;
    dialog.showModal = vi.fn();
    click(fixture, '[data-forge-remove]');
    expect(dialog.showModal).toHaveBeenCalledOnce();
    dialog.setAttribute('open', '');
    const escape = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    expect(dialog.dispatchEvent(escape)).toBe(true);
    expect(root.querySelector('ro-gear-socket-panel')).toBeTruthy();
    dialog.removeAttribute('open');
    const cancel = dialog.querySelector<HTMLButtonElement>('button[value="cancel"]');
    const before = component.stash();
    dialog.querySelector('form')!.dispatchEvent(new SubmitEvent('submit', { submitter: cancel }));
    fixture.detectChanges();
    expect(component.stash()).toBe(before);
    click(fixture, '[data-forge-remove]');
    const confirm = dialog.querySelector<HTMLButtonElement>('button[value="confirm"]');
    dialog.querySelector('form')!.dispatchEvent(new SubmitEvent('submit', { submitter: confirm }));
    fixture.detectChanges();
    expect(component.stash()).toMatchObject({
      kafra: 67, cards: { 4066: 1 }, inventory: [expect.objectContaining({ cards: [null] })],
    });

    const closed = vi.fn();
    component.closed.subscribe(closed);
    click(fixture, 'ro-gear-socket-panel header button');
    expect(closed).toHaveBeenCalledOnce();
  });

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
    { from: '背包', tab: 1 },
    { from: '卡片頁', tab: 2 },
  ])('$from：插入波利卡片到尚未寫入存檔的空卡槽', async ({ tab }) => {
    const { fixture } = await createFixture({ equipped: { armor: 'armor' } }, {
      inventory: [{ uid: 'armor', itemId: 2355, quality: 2, cards: [] }],
      cards: { 4001: 3, 4004: 2 },
    });
    const root: HTMLElement = fixture.nativeElement;
    const i18n = TestBed.inject(TranslateService);
    bindChanges(fixture);
    selectTab(fixture, tab);
    click(fixture, tab === 1 ? '[data-uid="armor"]' : '[data-card-id="4001"]');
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
    expect(root.querySelector('.sock.filled')?.textContent).toContain(cardName);
    expect(row?.textContent).toContain('×2');
    expect(root.querySelector('.sock-overlay')).toBeNull();
    expect(root.querySelector('ro-card-socket-panel')?.closest(tab === 1 ? 'ro-inv-tab' : 'ro-cards-tab')).toBeTruthy();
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
    selectTab(fixture, 1);
    click(fixture, '[data-uid="armor"]');
    click(fixture, '[data-open-card-socket="armor"]');

    expect(root.querySelector('.sock.sel')?.textContent?.trim()).toBe('#2');
    const incompatible = root.querySelector<HTMLButtonElement>('.sock-cand[data-card-id="4004"]')!;
    expect(incompatible.getAttribute('aria-disabled')).toBe('true');
    expect(incompatible.textContent).toContain(i18n.t('card.socket.incompatibleSlot', { slot: i18n.t('card.filter.accessory') }));
    incompatible.click();
    fixture.detectChanges();
    expect(fixture.componentInstance.stash().inventory[0]?.cards).toEqual([4001]);
    expect(fixture.componentInstance.stash().cards[4004]).toBe(2);

    const row = root.querySelector<HTMLButtonElement>('.sock-cand[data-card-id="4001"]')!;
    const expectedEffect = i18n.t('card.4001.effect.1');
    row.dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse' }));
    fixture.detectChanges();
    expect(overlay.tooltip()?.body?.lines).toContain(expectedEffect);
    row.dispatchEvent(new PointerEvent('pointerleave', { pointerType: 'mouse' }));
    const occupied = root.querySelector<HTMLButtonElement>('.sock.filled')!;
    occupied.focus();
    fixture.detectChanges();
    expect(overlay.tooltip()?.body?.lines).toContain(expectedEffect);
    expect(occupied.getAttribute('aria-describedby')).toBe(overlay.tooltip()?.id);

    click(fixture, '.sock-cand[data-card-id="4001"]');
    expect(fixture.componentInstance.stash().inventory[0]?.cards).toEqual([4001, 4001]);
    expect(fixture.componentInstance.stash().cards[4001]).toBe(2);
    click(fixture, '.sock:first-child');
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
    selectTab(fixture, 1);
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
    selectTab(fixture, 1);
    expect(overlay.tooltip()).toBeNull();
    expect(candidate.isConnected).toBe(false);
  });

  it('未解鎖可選核心，跨頁保留草稿，關閉預覽、取消與套用各自獨立', async () => {
    const { fixture, character } = await createFixture({ job: 'mage' });
    const changes = bindChanges(fixture);
    const root: HTMLElement = fixture.nativeElement;
    selectTab(fixture, 7);
    const core = root.querySelector('select')!;
    core.value = 'coldbolt';
    core.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    click(fixture, '.pool button');
    expect(fixture.componentInstance.expeditionDraft()).toEqual({ core: 'coldbolt', banished: [] });
    selectTab(fixture, 5);
    selectTab(fixture, 7);
    expect(root.querySelector('select')?.value).toBe('coldbolt');
    click(fixture, 'ro-expedition-tab .summary button');
    expect(root.querySelector('ro-loadout-presets-dialog')).toBeTruthy();
    click(fixture, '.preset-backdrop');
    expect(changes).toHaveLength(0);
    click(fixture, 'ro-expedition-tab .actions button');
    expect(root.querySelector('select')?.value).toBe('');
    const next = root.querySelector('select')!;
    next.value = 'firebolt';
    next.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    click(fixture, 'ro-expedition-tab .actions button:last-child');
    expect(changes.map(change => change.character.expedition)).toEqual([{ core: 'firebolt', banished: [] }]);
    expect(character.expedition).toBeUndefined();
  });

  it('放逐與核心互斥，額滿後可解除或重設且保留核心', async () => {
    const { fixture } = await createFixture({ job: 'mage' });
    const root: HTMLElement = fixture.nativeElement;
    vi.spyOn(fixture.componentInstance, 'banishUnlocked').mockReturnValue(true);
    selectTab(fixture, 7);
    const select = root.querySelector('select')!;
    select.value = 'coldbolt';
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    click(fixture, '.pool button.main');
    expect(fixture.componentInstance.expeditionDraft()?.banished).toHaveLength(0);
    click(fixture, '.pool button');
    expect(select.querySelector<HTMLOptionElement>('[value="firebolt"]')?.disabled).toBe(true);
    for (const button of root.querySelectorAll<HTMLButtonElement>('.pool button:not([aria-pressed=true])')) {
      button.click();
      fixture.detectChanges();
    }
    expect(fixture.componentInstance.expeditionDraft()?.banished).toHaveLength(3);
    click(fixture, 'ro-expedition-tab .summary:nth-of-type(2) button');
    expect(fixture.componentInstance.expeditionDraft()).toEqual({ core: 'coldbolt', banished: [] });
  });

  it('巫師使用測試符文一次分配及退還暗影天啟五點', async () => {
    const { fixture } = await createFixture({
      job: 'wizard', promotion: 'wizard', jobLevel: 6, spec: 0, talents: { 'wizard.0.s1': 1 }, equipped: { weapon: 'staff' },
    }, { inventory: [{ uid: 'staff', itemId: 1601, cards: [], runes: ['obsidian_disaster'] }] });
    const events = bindChanges(fixture);
    selectTab(fixture, 6);
    click(fixture, '.rare-node button');
    expect(events.at(-1)?.character.talents['wizard.shadow']).toBe(5);
    expect(fixture.componentInstance.talentPointsLeft()).toBe(0);
    click(fixture, '.rare-node button');
    expect(fixture.componentInstance.talentPointsLeft()).toBe(5);
  });

  it('C3 預設裝備並切換九個分頁，兩種未分配點數保持可見', async () => {
    const { fixture } = await createFixture();
    const el = fixture.nativeElement as HTMLElement;
    await TestBed.inject(TranslateService).setLocale('zh-TW');
    fixture.detectChanges();

    const tabs = el.querySelectorAll('[role="tab"]');
    expect(tabs.length).toBe(9);
    expect(fixture.componentInstance.activeTab()).toBe('equip');
    expect(el.querySelector('.gs-total')).toBeTruthy();

    const tabsByContent = [
      'ro-equip-tab', 'ro-inv-tab', 'ro-cards-tab', 'ro-pet-roster',
      'ro-cosmetic-wardrobe', 'ro-stats-tab', 'ro-talents-tab', 'ro-expedition-tab', 'ro-rune-board-tab',
    ];
    for (const [index, selector] of tabsByContent.entries()) {
      selectTab(fixture, index);
      expect(el.querySelector(selector)).toBeTruthy();
      expect(el.querySelectorAll('[role="tab"]')[index].getAttribute('aria-selected')).toBe('true');
      expect(el.querySelector('[data-points="stats"]')?.textContent?.trim()).toBe('剩餘點數： 80');
      expect(el.querySelector('[data-points="talents"]')?.textContent?.trim()).toBe('10 天賦點數');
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
      { stats: spentStats, talents: {}, visible: ['1 天賦點數'] },
      { stats: availableStats, talents: { [firstTalent.id]: 1 }, visible: ['剩餘點數： 3'] },
      { stats: availableStats, talents: {}, visible: ['剩餘點數： 3', '1 天賦點數'] },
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
    selectTab(fixture, 1);
    expect(events).toHaveLength(0);
    click(fixture, '[data-uid="w1"]');
    expect(events.at(-1)?.stash.inventory[1].isNew).toBe(true);
    expect(root.querySelectorAll('[role="tab"].has-new')).toHaveLength(2);
    click(fixture, '[data-uid="w2"]');
    expect(root.querySelectorAll('[role="tab"].has-new')).toHaveLength(0);
    expect(events.at(-1)?.stash.inventory[2].isNew).toBe(true);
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
    selectTab(fixture, 1);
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
    selectTab(fixture, 5);
    const root: HTMLElement = fixture.nativeElement;
    const points = () => root.querySelector('.radar-fill')?.getAttribute('points');
    const before = points();
    click(fixture, '#cp-prim button[aria-label="+ STR"]');
    expect(points()).not.toBe(before);
    click(fixture, '#cp-prim button[aria-label="− STR"]');
    expect(points()).toBe(before);
  });

  it('狀態分頁顯示雷達頂點、緊湊配點按鈕、兩欄清單及捲動區外的重置列', async () => {
    const { fixture } = await createFixture({ level: 2, equipped: { weapon: 'w1' } }, {
      inventory: [{ uid: 'w1', itemId: 1104, cards: [], affixes: [{ stat: 'str', value: 3 }] }],
    });
    const root: HTMLElement = fixture.nativeElement;
    selectTab(fixture, 5);

    const radar = root.querySelector('#cp-radar')!;
    const compactText = (node: Element | null) => node?.textContent?.replace(/\s+/g, ' ').trim();
    expect(radar.querySelectorAll('.radar-label')).toHaveLength(6);
    const str = radar.querySelector('.radar-label[data-stat="str"]')!;
    expect(compactText(str)).toMatch(/^STR\s*1\s*\+3$/);
    expect(compactText(radar.querySelector('.radar-scale'))).toContain('0–20');
    expect(compactText(root.querySelector('.status-left b'))).toBe('51');

    const row = root.querySelector('#cp-prim [data-stat="str"]')!;
    expect(Array.from(row.querySelectorAll('button.small'), compactText)).toEqual(['−', '+']);
    expect(compactText(row.querySelector('.prim-cost'))).toMatch(/ 2$/);
    expect(root.querySelectorAll('#cp-derived .derived-item:has(> dt + dd)')).toHaveLength(9);
    expect(root.querySelectorAll('#cp-stats.stat-strip .stat-chip')).toHaveLength(18);

    const reset = root.querySelector('.cp-tab-scroll + .cp-reset-row')!;
    expect(reset.querySelector('.muted')?.textContent).toContain('10');
    expect(reset.querySelector('#cp-stat-reset')).toBeTruthy();
    expect(root.querySelector('.panel-window.cp-fixed-actions > .cp-foot')).toBeTruthy();
  });

  it('一轉天賦樹上方顯示已花點數及鎖定的二轉按鈕，重置列放在捲動區外', async () => {
    const { fixture } = await createFixture({ jobLevel: 3, talents: { 'swordsman.0.tempered': 2 } });
    const root: HTMLElement = fixture.nativeElement;
    selectTab(fixture, 6);

    const [firstJob, secondJob] = root.querySelectorAll<HTMLButtonElement>('.tree-jobs > button');
    expect(firstJob.getAttribute('aria-pressed')).toBe('true');
    expect(firstJob.querySelector('.pts-tag')?.textContent?.trim()).toBe('2/3');
    expect(secondJob.disabled).toBe(true);
    expect(secondJob.querySelector('.tree-lock')?.textContent).toBe('🔒');
    expect(firstJob.parentElement?.nextElementSibling?.tagName).toBe('RO-TALENT-TREE-BOARD');

    const reset = root.querySelector('.cp-tab-scroll + .cp-reset-row')!;
    expect(reset.querySelector('.muted')?.textContent?.trim()).toBeTruthy();
    expect(reset.querySelector<HTMLButtonElement>('#cp-reset')?.disabled).toBe(false);
    expect(root.querySelector('.panel-window.cp-fixed-actions > .cp-foot')).toBeTruthy();
  });

  it('重置素質可以點擊，且只在已配點時更新角色', async () => {
    const { fixture } = await createFixture();
    const root: HTMLElement = fixture.nativeElement;
    const events = bindChanges(fixture);
    selectTab(fixture, 5);

    expect(root.querySelector<HTMLButtonElement>('#cp-stat-reset')?.disabled).toBe(false);
    click(fixture, '#cp-stat-reset');
    expect(events).toHaveLength(0);

    click(fixture, '#cp-prim button[aria-label="+ STR"]');
    expect(events[0].character.stats.str).toBe(2);
    click(fixture, '#cp-stat-reset');
    expect(events[1].character.stats).toEqual(initialStats());
  });

  it('C8 已二轉角色確認選擇一條專精分支，立即鎖定其餘兩條', async () => {
    const { fixture } = await createFixture({ promotion: 'knight', jobLevel: 50 });
    const events = bindChanges(fixture);
    selectTab(fixture, 6);
    click(fixture, '.job-switch .pill-btn:last-child');
    const root: HTMLElement = fixture.nativeElement;
    expect(root.querySelectorAll('.spec-btn')).toHaveLength(3);
    click(fixture, '[data-branch="1"] .spec-btn');
    await answer(fixture, 'cancel');
    expect(events).toHaveLength(0);
    click(fixture, '[data-branch="1"] .spec-btn');
    await answer(fixture, 'confirm');
    expect(events.at(-1)?.character.spec).toBe(1);
    expect(events.at(-1)?.character.talents).toEqual({});
    expect(Array.from(root.querySelectorAll('.spec-locked'), (tree) => tree.getAttribute('data-branch'))).toEqual(['0', '2']);
    const locked = getJobTalents('knight').find((node) => node.branch === 0 && node.row === 0)!;
    click(fixture, '[data-talent-id="' + locked.id + '"]');
    expect(events).toHaveLength(1);
  });

  it('進階騎士可確認第二專精、投入螺旋擊刺，重置時只扣一次點數', async () => {
    const { fixture } = await createFixture({
      job: 'knight', promotion: 'knight', advancedJob: 'lord_knight', spec: 0, jobLevel: 50,
    }, { kafra: 200 });
    const events = bindChanges(fixture);
    selectTab(fixture, 6);
    click(fixture, '.job-switch .pill-btn:last-child');
    const root: HTMLElement = fixture.nativeElement;
    expect(root.querySelectorAll('.spec-btn')).toHaveLength(2);
    click(fixture, '[data-branch="1"] .spec-btn');
    await answer(fixture, 'confirm');
    expect(events.at(-1)?.character).toMatchObject({ spec: 0, secondarySpec: 1 });
    expect(root.querySelectorAll('.spec-btn')).toHaveLength(0);
    expect(root.querySelectorAll('.spec-locked')).toHaveLength(1);
    click(fixture, '[data-talent-id="advanced_spiral.mastery"]');
    expect(events.at(-1)?.character.talents['advanced_spiral.mastery']).toBe(1);
    click(fixture, '[data-testid="reset-specialization"]');
    await answer(fixture, 'confirm');
    expect(events.at(-1)?.stash.kafra).toBe(0);
    expect(events.at(-1)?.character.talents).toEqual({});
    expect(events.at(-1)?.character.secondarySpec).toBeUndefined();
    expect(events.at(-1)?.character.spec).toBeUndefined();
  });

  it('C8 一轉天賦免費重置，二轉專精未滿 200 拒絕且滿 200 扣款解除鎖定', async () => {
    const first = getJobTalents('swordsman').find((node) => node.row === 0 && !node.req)!;
    const second = getJobTalents('knight').find((node) => node.branch === 0 && node.row === 0 && !node.req)!;
    const { fixture } = await createFixture({ promotion: 'knight', spec: 0, jobLevel: 50,
      talents: { [first.id]: 2, [second.id]: 1 } }, { kafra: 199 });
    const events = bindChanges(fixture);
    selectTab(fixture, 6);
    click(fixture, '[data-testid="reset-talents"]');
    await answer(fixture, 'confirm');
    expect(events.at(-1)?.character.talents).toEqual({ [second.id]: 1 });
    expect(events.at(-1)?.stash.kafra).toBe(199);
    click(fixture, '.job-switch .pill-btn:last-child');
    click(fixture, '[data-testid="reset-specialization"]');
    await answer(fixture, 'close');
    expect(events).toHaveLength(1);
    fixture.componentRef.setInput('stash', normalizeAccountStash({ kafra: 200 }));
    fixture.detectChanges();
    click(fixture, '[data-testid="reset-specialization"]');
    await answer(fixture, 'confirm');
    expect(events.at(-1)?.stash.kafra).toBe(0);
    expect(events.at(-1)?.character.talents).toEqual({});
    expect(events.at(-1)?.character.spec).toBeUndefined();
    expect((fixture.nativeElement as HTMLElement).querySelectorAll('.spec-btn')).toHaveLength(3);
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

  it('異動裝備與點數時頁首 Gearscore 與點數即時重算；素質加減停用邊界與衍生屬性 ▲/▼ 及天賦鎖定提示生效', async () => {
    const { fixture, character } = await createFixture({ level: 1, jobLevel: 10 });
    const root: HTMLElement = fixture.nativeElement;
    bindChanges(fixture);

    // 1. 頁首 Gearscore 隨穿戴裝備即時重算
    const gsBefore = root.querySelector('.gs-total')?.textContent?.trim();
    fixture.componentInstance.onEquipToSlot('w1', 'weapon');
    fixture.detectChanges();
    const gsAfter = root.querySelector('.gs-total')?.textContent?.trim();
    expect(gsAfter).not.toBe(gsBefore);

    // 2. 素質分頁：數值為 1 時 − 按鈕停用；+ STR 後剩餘點數減少且受影響的衍生屬性顯示 ▲，− STR 後顯示 ▼
    selectTab(fixture, 5);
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

    // 3. 天賦分頁：懸停未達前置條件的節點，Tooltip 顯示鎖定原因（.req）；投點後頁首天賦點數減少
    selectTab(fixture, 6);
    const talentPillBefore = root.querySelector('[data-points="talents"]')?.textContent;
    const lockedNode = getJobTalents('swordsman').find((n) => !!n.req)!;
    const lockedBtn = root.querySelector<HTMLButtonElement>(`[data-talent-id="${lockedNode.id}"]`)!;
    expect(lockedBtn.classList.contains('locked')).toBe(true);
    lockedBtn.dispatchEvent(new MouseEvent('mouseenter', { bubbles: true }));
    fixture.detectChanges();
    expect(root.querySelector('[role="tooltip"] .req')?.textContent?.trim()).toBeTruthy();

    const openNode = getJobTalents('swordsman').find((n) => n.row === 0 && !n.req)!;
    click(fixture, `[data-talent-id="${openNode.id}"]`);
    expect(root.querySelector('[data-points="talents"]')?.textContent).not.toBe(talentPillBefore);
  });
});

describe('CharacterPanel 版面（原作全畫面、無 ×、返回鈕置中）', () => {
  it('無右上角關閉鈕，返回鈕在頁尾', async () => {
    const { fixture } = await createFixture();
    const root: HTMLElement = fixture.nativeElement;
    expect(root.querySelector('.ro-window-close')).toBeNull();
    const foot = root.querySelector('.cp-foot');
    expect(foot).toBeTruthy();
    expect(foot!.textContent).toContain('Volver a Prontera');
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
  selectTab(panel, 7);
  expect(panel.componentInstance.banishUnlocked()).toBe(true);
  click(panel, '.pool button');
  expect(panel.componentInstance.expeditionDraft()?.banished).toHaveLength(1);
  const root: HTMLElement = panel.nativeElement;
  const core = root.querySelector('select')!;
  core.value = 'shield_bash';
  core.dispatchEvent(new Event('change'));
  panel.detectChanges();
  expect(panel.componentInstance.expeditionDraft()?.core).toBe('shield_bash');
  panel.componentRef.setInput('character', { ...character, equipped: {} });
  panel.detectChanges();
  expect(root.querySelector('select')?.value).toBe('');
  expect(root.querySelector('ro-expedition-tab [role=alert]')).toBeTruthy();
});
