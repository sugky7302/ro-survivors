import { TestBed } from '@angular/core/testing';
import { normalizeAccountStash } from '@entities/account-stash';
import { createCharacter, initialStats } from '@entities/character';
import { ForgeQuality, readForgeState, REFINE_ORE_IDS, rollForgePilot } from '@entities/item';
import { TranslateService } from '@shared/lib/i18n';
import { AssetManifestService } from '@shared/lib/assets';
import { describe, expect, it } from 'vitest';
import { LOCAL_STORAGE_PORT } from '@shared/lib/storage';
import { BlacksmithDialogComponent } from './blacksmith-dialog.component';
import { useLocaleFixtures } from '@shared/lib/i18n/testing';

useLocaleFixtures();

function makeChar() {
  return createCharacter(
    {
      name: 'Smithy',
      slot: 0,
      job: 'swordsman',
      look: { gender: 'm', hair: 1, hairColor: 0, cloth: 0 },
      stats: initialStats(),
    },
    { id: 'c1', createdAt: 1000, characters: [] },
  );
}

/** 建立西班牙語的鐵匠面板。 */
async function setup() {
  TestBed.configureTestingModule({
    providers: [{ provide: AssetManifestService, useValue: { resolveUrl: (path: string) => `assets/${path}`, manifest: () => null, load: async () => null } }],
  });
  const i18n = TestBed.inject(TranslateService);
  await i18n.setLocale('es');
  await i18n.preloadDomains(['npc', 'equipment']);
  const fixture = TestBed.createComponent(BlacksmithDialogComponent);
  const character = { ...makeChar(), equipped: { weapon: 'w1' } };
  const stash = normalizeAccountStash({
    inventory: [
      { uid: 'w1', itemId: 1104, refine: 3, cards: [4001, null], quality: 2 },
      { uid: 'w2', itemId: 1105, refine: 0, cards: [], quality: 0 },
      { uid: 'a1', itemId: 2302, refine: 0, cards: [], quality: 0 },
    ],
    materials: { [REFINE_ORE_IDS.phracon]: 5 },
  });
  fixture.componentRef.setInput('character', character);
  fixture.componentRef.setInput('stash', stash);
  fixture.detectChanges();
  return { fixture, character, stash };
}

describe('ro-blacksmith-dialog 原作版面', () => {
  it('分頁標籤帶數量（全部/武器/防具），依完整可精煉清單計數', async () => {
    const { fixture } = await setup();
    const component = fixture.componentInstance;
    expect(component.filterTabs().map((t) => [t.id, t.nameKey, t.count, t.disabled])).toEqual([
      ['all', 'npc.inventory.filter.all', 3, false],
      ['weapon', 'npc.inventory.filter.weapons', 2, false],
      ['armor', 'npc.inventory.filter.armors', 1, false],
    ]);

    const root: HTMLElement = fixture.nativeElement;
    const chips = Array.from(root.querySelectorAll('.inv-chip'));
    expect(chips).toHaveLength(3);
    expect(chips[0]?.textContent).toContain('3');
    expect(chips[1]?.textContent).toContain('2');
    expect(chips[2]?.textContent).toContain('1');
    expect(chips[2]?.hasAttribute('disabled')).toBe(false);
  });

  it('開啟時不預選物品：右側顯示提示、精煉按鈕停用', async () => {
    const { fixture } = await setup();
    expect(fixture.componentInstance.selectedGear()).toBeNull();

    const root: HTMLElement = fixture.nativeElement;
    expect(root.querySelector('.smith-detail')?.textContent).toContain(
      'Elige la pieza que quieres refinar.',
    );
    const refineBtn = root.querySelector<HTMLButtonElement>('button.ro-btn.primary');
    expect(refineBtn?.disabled).toBe(true);
  });

  it('裝備列顯示名稱、已裝備狀態與 GS，未裝備時顯示部位', async () => {
    const { fixture } = await setup();
    const root: HTMLElement = fixture.nativeElement;
    const rows = Array.from(root.querySelectorAll<HTMLElement>('.cand'));
    expect(rows).toHaveLength(3);

    const equipped = rows[0]!;
    expect(equipped.textContent).toContain('Falchion');
    expect(equipped.textContent).toContain('Equipado');
    expect(equipped.querySelector('.gs')?.textContent).toContain('GS');

    const texts = rows.map((row) => row.textContent ?? '');
    expect(texts.some((text) => text.includes('Arma'))).toBe(true);
    expect(texts.some((text) => text.includes('Armadura'))).toBe(true);
  });

  it('數量為 0 的防具分頁停用', async () => {
    const { fixture, stash } = await setup();
    fixture.componentRef.setInput('stash', normalizeAccountStash({
      inventory: stash.inventory.filter((gear) => gear.itemId !== 2302),
      materials: stash.materials,
    }));
    fixture.detectChanges();
    expect(fixture.componentInstance.filterTabs()[2]).toEqual({
      id: 'armor', nameKey: 'npc.inventory.filter.armors', count: 0, disabled: true,
    });
    const chips = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('.inv-chip'));
    expect(chips[2]?.hasAttribute('disabled')).toBe(true);
  });

  it('精煉詳情顯示品質、實際部位、Tier 和 GS，攻擊顯示於預覽', async () => {
    const { fixture } = await setup();
    const root: HTMLElement = fixture.nativeElement;
    root.querySelector<HTMLButtonElement>('.cand[data-uid="w1"]')!.click();
    fixture.detectChanges();
    const gear = fixture.componentInstance.selectedGear()!;
    const subtitle = root.querySelector('.smith-detail .gear-meta')?.textContent?.trim();
    expect(subtitle).toBe('Raro · Arma · Tier 1');
    expect(fixture.componentInstance.gearTooltip(gear).body?.subtitle).toBe('Raro · Tier 1 · Arma');
    expect(root.querySelector('.smith-detail .ref-gain')?.textContent).toContain('ATK');
    expect(root.querySelector('.smith-detail ro-detail-footer')?.textContent).toContain('GS');
  });
});

  it('記住上次選取的物品（原作 j$）', () => {
    TestBed.configureTestingModule({
      providers: [{ provide: AssetManifestService, useValue: { resolveUrl: (path: string) => `assets/${path}`, manifest: () => null, load: async () => null } }],
    });
    const make = () => {
      const fixture = TestBed.createComponent(BlacksmithDialogComponent);
      const character = { ...makeChar(), equipped: { weapon: 'w1' } };
      const stash = normalizeAccountStash({
        inventory: [
          { uid: 'w1', itemId: 1104, refine: 3, cards: [4001, null], quality: 2, affixes: [{ stat: 'str', value: 3 }, { stat: 'crit', value: 0.02 }] },
          { uid: 'w2', itemId: 1105, refine: 0, cards: [], quality: 0 },
          { uid: 'a1', itemId: 2302, refine: 0, cards: [], quality: 0 },
        ],
      });
      fixture.componentRef.setInput('character', character);
      fixture.componentRef.setInput('stash', stash);
      fixture.detectChanges();
      return fixture;
    };
    const first = make();
    first.componentInstance.selectGear('w2');
    first.detectChanges();
    first.destroy();

    const second = make();
    expect(second.componentInstance.selectedGear()?.uid).toBe('w2');
    second.destroy();
  });

  it('gainRows：+3 圓月刀的 +3 → +4 比較含詞條文字（原作 z()/wn(Ri)）', async () => {
    TestBed.configureTestingModule({
      providers: [{ provide: AssetManifestService, useValue: { resolveUrl: (path: string) => `assets/${path}`, manifest: () => null, load: async () => null } }],
    });
    const i18n = TestBed.inject(TranslateService);
    await i18n.setLocale('zh-TW');
    await i18n.preloadDomains(['attribute', 'equipment']);
    const fixture = TestBed.createComponent(BlacksmithDialogComponent);
    const gear = {
      uid: 'wave32-legacy-sword',
      itemId: 1104,
      quality: 2,
      tier: 1,
      refine: 3,
      cards: [null, null] as readonly (number | null)[],
      affixes: [{ stat: 'str', value: 3 }],
    } as Parameters<BlacksmithDialogComponent['gainRows']>[0];
    const stash = normalizeAccountStash({ materials: { [REFINE_ORE_IDS.phracon]: 5 } });
    const preview = {
      currentLevel: 3, nextLevel: 4, maxLevel: 10, safeLevel: 4,
      canRefine: true, canBreak: false, successRate: 100, oreId: REFINE_ORE_IDS.phracon, oreOwned: 5,
    };
    const rows = fixture.componentInstance.gainRows(gear, preview as Parameters<BlacksmithDialogComponent['gainRows']>[1]);
    expect(rows).toEqual([
      { k: 'ATK', x: '39', y: '41', same: false },
      { k: '', x: '◆ +1.1% 範圍', y: '◆ +1.2% 範圍', same: false },
      { k: '', x: '◇ +3 STR', y: '◇ +3 STR', same: true },
    ]);
  });

  it('超過 +4 顯示爆裝風險警告與 90% 成功率，+10 裝備不列入精煉', async () => {
    TestBed.configureTestingModule({
      providers: [{ provide: AssetManifestService, useValue: { resolveUrl: (path: string) => `assets/${path}`, manifest: () => null, load: async () => null } }],
    });
    await TestBed.inject(TranslateService).preloadDomains(['npc', 'equipment']);
    const fixture = TestBed.createComponent(BlacksmithDialogComponent);
    const character = makeChar();
    const stash = normalizeAccountStash({
      inventory: [
        { uid: 'w-risk', itemId: 1104, refine: 4, cards: [4001], quality: 2 },
        { uid: 'w-max', itemId: 1105, refine: 10, cards: [], quality: 2 },
      ],
      materials: {
        [REFINE_ORE_IDS.emveretarcon]: 3,
        [REFINE_ORE_IDS.oridecon]: 3,
      },
    });
    fixture.componentRef.setInput('character', character);
    fixture.componentRef.setInput('stash', stash);
    fixture.detectChanges();

    const root: HTMLElement = fixture.nativeElement;
    // 選取 +4 裝備：顯示 90% 成功率與爆裝警告 .ref-warn，精煉按鈕啟用
    fixture.componentInstance.selectGear('w-risk');
    fixture.detectChanges();
    expect(root.querySelector('.success-rate')?.textContent).toContain('90%');
    expect(root.querySelector('.ref-warn')?.textContent).toBeTruthy();
    expect(root.querySelector<HTMLButtonElement>('[roWindowFooter] button.primary')?.disabled).toBe(false);

    expect(root.querySelector('.cand[data-uid="w-max"]')).toBeNull();
    expect(fixture.componentInstance.filterTabs()[0]?.count).toBe(1);
    fixture.destroy();
  });

describe('鐵匠工作頁籤', () => {
  it('精煉費用差一點時，把點數報價與差額都標成不足', async () => {
    const { fixture } = await setup();
    const gear = rollForgePilot({ uid: 'kafra-short', itemId: 2104, quality: ForgeQuality.Rare, cards: [] }, () => 0.3)!;
    fixture.componentRef.setInput('stash', normalizeAccountStash({
      inventory: [gear], materials: { 1010: 1 }, kafra: 3,
    }));
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    root.querySelector<HTMLButtonElement>('[data-uid="kafra-short"]')!.click();
    fixture.detectChanges();
    expect(root.querySelector<HTMLButtonElement>('[data-refine]')?.disabled).toBe(true);
    expect(root.querySelector('.cost-row .ro-shortage')?.textContent).toContain('4 puntos Kafra');
    expect(root.querySelector('.work-foot-note.ro-shortage')?.textContent).toContain('Faltan 1 puntos Kafra');
  });

  it('按工作頁籤切換候選與操作，保留相容裝備並在重開後還原頁籤', async () => {
    const { fixture, character, stash } = await setup();
    const storage = TestBed.inject(LOCAL_STORAGE_PORT);
    const root: HTMLElement = fixture.nativeElement;
    const shield = rollForgePilot({
      uid: 'work-shield', itemId: 2104, quality: ForgeQuality.Rare, cards: [],
    }, () => 0)!;
    const stock = { ...stash, inventory: [...stash.inventory, shield] };
    fixture.componentRef.setInput('character', { ...character, id: 'work-tabs' });
    fixture.componentRef.setInput('stash', stock);
    fixture.detectChanges();
    const tabs = root.querySelectorAll<HTMLButtonElement>('[role="tab"]');
    const click = (selector: string) => {
      root.querySelector<HTMLButtonElement>(selector)!.click();
      fixture.detectChanges();
    };
    const visibleUids = () => [...root.querySelectorAll<HTMLElement>('.cand')].map((gear) => gear.dataset['uid']);

    expect(tabs[0]?.getAttribute('aria-selected')).toBe('true');
    expect(visibleUids()).toHaveLength(4);
    expect(root.querySelector('[data-craft-rune]')).toBeNull();
    click('[data-uid="work-shield"]');

    tabs[2]!.click();
    fixture.detectChanges();
    expect(visibleUids()).toEqual(['work-shield']);
    expect(root.querySelector('.cand.sel')?.getAttribute('data-uid')).toBe('work-shield');
    expect(root.querySelector('[data-reroll-affix]')).toBeTruthy();
    expect(root.querySelector<HTMLButtonElement>('[data-pay-reroll]')?.disabled).toBe(true);
    expect(root.querySelector('[data-refine]')).toBeNull();
    expect(root.querySelector('[data-open-socket]')).toBeNull();

    tabs[2]!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    fixture.detectChanges();
    expect(tabs[1]?.getAttribute('aria-selected')).toBe('true');
    expect(fixture.componentInstance.filterTabs().map(({ count }) => count)).toEqual([1, 0, 1]);
    expect(root.querySelector('.cand.sel')?.getAttribute('data-uid')).toBe('work-shield');
    expect(root.querySelector<HTMLButtonElement>('[data-open-socket]')?.disabled).toBe(true);
    expect(root.querySelectorAll('[data-forge-sockets] th[scope="col"]')).toHaveLength(5);
    expect(root.querySelector('[data-forge-sockets] .socket-action .ro-shortage')?.textContent).toBeTruthy();
    expect(root.querySelector('[data-reroll-affix]')).toBeNull();

    tabs[3]!.click();
    fixture.detectChanges();
    expect(visibleUids()).toEqual([]);
    expect(root.querySelector('.inv-filters')).toBeNull();
    expect(root.querySelectorAll('.rune-list [data-rune]')).toHaveLength(14);
    expect(root.querySelector('[data-craft-rune]')).toBeTruthy();
    expect(fixture.componentInstance.selectedGear()).toBeNull();
    expect(storage.read('ro-survivors:blacksmith-tab')).toBe('runes');
    expect(storage.read('ro-survivors.account.v1')).toBeNull();
    fixture.destroy();

    const reopened = TestBed.createComponent(BlacksmithDialogComponent);
    reopened.componentRef.setInput('character', character);
    reopened.componentRef.setInput('stash', stock);
    reopened.detectChanges();
    expect(reopened.nativeElement.querySelector('[role="tabpanel"]')?.dataset.workTab).toBe('runes');
    reopened.destroy();
    storage.remove('ro-survivors:blacksmith-tab');
  });

  it('精煉觸發升階選詞後切到鑄造，回到精煉時排除未選詞裝備', async () => {
    const { fixture, character } = await setup();
    const storage = TestBed.inject(LOCAL_STORAGE_PORT);
    const uid = 'milestone-shield';
    const stash = normalizeAccountStash({
      inventory: [{
        uid, itemId: 2104, refine: 14, quality: ForgeQuality.Artifact, cards: [],
        forge: {
          version: 1, startQuality: ForgeQuality.Common, failures: 7,
          rolls: ['str', 'agi', 'int', 'dex'].map((stat) => ({ stat, tierRoll: 0.9, valueRoll: 0.4 })),
        },
      }],
      materials: { 7619: 4 },
      kafra: 500,
    });
    fixture.componentRef.setInput('character', { ...character, id: 'milestone-tabs' });
    fixture.componentRef.setInput('stash', stash);
    fixture.detectChanges();
    const component = fixture.componentInstance;
    component.refined.subscribe((event) => fixture.componentRef.setInput('stash', event.stash));
    component.stashChanged.subscribe(({ stash: saved }) => fixture.componentRef.setInput('stash', saved));
    const root: HTMLElement = fixture.nativeElement;
    root.querySelector<HTMLButtonElement>('.cand')!.click();
    fixture.detectChanges();
    root.querySelector<HTMLButtonElement>('[data-refine]')!.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(component.activeTab()).toBe('forge');
    expect(component.selectedGear()?.uid).toBe(uid);
    expect(root.querySelector('[data-forge-options]')).toBeTruthy();
    expect(root.querySelector('[data-refine]')).toBeNull();

    const tabs = root.querySelectorAll<HTMLButtonElement>('[role="tab"]');
    tabs[0]!.click();
    fixture.detectChanges();
    expect(root.querySelector('.cand')).toBeNull();
    tabs[2]!.click();
    fixture.detectChanges();
    expect(root.querySelector('[data-forge-options]')).toBeTruthy();
    root.querySelector<HTMLInputElement>('input[name="forge-affix"]')!.click();
    fixture.detectChanges();
    root.querySelector<HTMLButtonElement>('[data-forge-confirm]')!.click();
    fixture.detectChanges();
    expect(readForgeState(component.stash().inventory[0]!)?.pending).toBeUndefined();
    expect(component.stash().kafra).toBe(0);
    fixture.destroy();
    storage.remove('ro-survivors:blacksmith-tab');
  });
});

it('透過底部主按鈕提交重擲與合成符文，選擇詞綴時不扣款', async () => {
  const { fixture, character } = await setup();
  const storage = TestBed.inject(LOCAL_STORAGE_PORT);
  const gear = rollForgePilot({
    uid: 'footer-shield', itemId: 2104, quality: ForgeQuality.Rare, cards: [],
  }, () => 0.3)!;
  const stock = normalizeAccountStash({ inventory: [gear], kafra: 125, materials: { 1011: 1 }, runeFragments: 4 });
  fixture.componentRef.setInput('character', { ...character, id: 'footer-smith' });
  fixture.componentRef.setInput('stash', stock);
  fixture.detectChanges();
  const component = fixture.componentInstance;
  component.stashChanged.subscribe(({ stash }) => fixture.componentRef.setInput('stash', stash));
  const root: HTMLElement = fixture.nativeElement;
  root.querySelector<HTMLButtonElement>('.cand')!.click();
  fixture.detectChanges();
  const tabs = root.querySelectorAll<HTMLButtonElement>('[role="tab"]');
  tabs[2]!.click();
  fixture.detectChanges();
  root.querySelector<HTMLButtonElement>('[data-reroll-affix]')!.click();
  fixture.detectChanges();
  expect(component.stash().kafra).toBe(125);
  root.querySelector<HTMLButtonElement>('[data-pay-reroll]')!.click();
  await fixture.whenStable();
  fixture.detectChanges();
  expect(component.stash().kafra).toBe(62);
  expect(readForgeState(component.stash().inventory[0]!)?.reroll).toBeDefined();

  tabs[3]!.click();
  fixture.detectChanges();
  const craft = root.querySelector<HTMLButtonElement>('[data-craft-rune]')!;
  expect(craft.disabled).toBe(false);
  const first = root.querySelector<HTMLButtonElement>('[data-rune="poringGel"]')!;
  const second = root.querySelector<HTMLButtonElement>('[data-rune="lunaticFur"]')!;
  expect(first.getAttribute('aria-pressed')).toBe('true');
  first.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
  fixture.detectChanges();
  expect(second.tabIndex).toBe(0);
  expect(second.getAttribute('aria-pressed')).toBe('false');
  second.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  fixture.detectChanges();
  expect(second.getAttribute('aria-pressed')).toBe('true');
  craft.click();
  fixture.detectChanges();
  expect(component.stash()).toMatchObject({ kafra: 24, runeFragments: 0, runes: { lunaticFur: 1 } });
  fixture.destroy();
  storage.remove('ro-survivors:blacksmith-tab');
});
