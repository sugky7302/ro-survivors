import { TestBed } from '@angular/core/testing';
import { createCharacter, initialStats } from '@game/characters';
import { ForgeQuality, readForgeState, REFINE_ORE_IDS, rollForgePilot } from '@game/equipment';
import { normalizeAccountStash, type AccountStash, type GearInstance } from '@game/inventory';
import { AssetManifestService } from '@web/adapters/assets';
import { TranslateService } from '@web/adapters/locale';
import { useLocaleFixtures } from '@web/adapters/locale/testing';
import { LOCAL_STORAGE_PORT } from '@web/adapters/storage';
import { computeGearInstanceScore } from '@web/ui/inspect-gear';
import { GearSlotKind } from '@game/items';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BATCH_REFINE_DELAY_MS } from '../model/batch-refine';
import { BlacksmithDialogComponent } from './blacksmith-dialog.component';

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
  it('升階缺兩種資源時可分流，分解保留原裝備並還原升階草稿', async () => {
    const { fixture, character, stash } = await setup();
    const storage = TestBed.inject(LOCAL_STORAGE_PORT);
    fixture.componentRef.setInput('character', { ...character, id: 'dust-visit-smith', equipped: {} });
    fixture.componentRef.setInput('stash', {
      ...stash, kafra: 0, forgeDust: 0,
      inventory: [
        ...stash.inventory.map((gear) => gear.uid === 'w1'
          ? { ...gear, quality: ForgeQuality.Legendary, affixes: [{ stat: 'str', value: 3, tier: 1 }] }
          : gear),
        { uid: 'salvage', itemId: 1104, quality: ForgeQuality.Epic, cards: [] },
      ],
    });
    const smith = fixture.componentInstance;
    const root: HTMLElement = fixture.nativeElement;
    try {
      smith.selectTab('upgrade');
      smith.selectFilter('weapon');
      smith.selectGear('w1');
      fixture.detectChanges();
      const option = root.querySelector<HTMLInputElement>('[data-choice-group] input[type="radio"]')!;
      option.click();
      fixture.detectChanges();
      expect(root.querySelector('[data-supply-kafra]')).not.toBeNull();
      root.querySelector<HTMLButtonElement>('[data-supply-dust]')!.click();
      fixture.detectChanges();
      expect(root.querySelector('button[data-uid="w1"]')).toBeNull();
      expect(root.querySelector('[data-blocked][data-uid="w1"]')?.textContent).toContain('taller');
      root.querySelector<HTMLButtonElement>('button[data-uid="salvage"]')!.click();
      fixture.detectChanges();
      root.querySelector<HTMLButtonElement>('[data-return-from-dismantle]')!.click();
      fixture.detectChanges();
      expect(smith.selectedGear()?.uid).toBe('w1');
      expect(smith.filter()).toBe('weapon');
      expect(root.querySelector<HTMLInputElement>('[data-choice-group] input[type="radio"]')?.checked).toBe(true);
    } finally {
      storage.remove('ro-survivors:blacksmith-tab');
    }
  });

  it('從缺礦精煉開啟商人購買頁，離開後仍在同一件裝備且未精煉', async () => {
    const { fixture, stash } = await setup();
    fixture.componentRef.setInput('stash', { ...stash, materials: {} });
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    root.querySelector<HTMLButtonElement>('.cand[data-uid="w1"]')!.click();
    fixture.detectChanges();
    root.querySelector<HTMLButtonElement>('[data-supply-ore]')!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(root.querySelector('ro-npc-shop #shop-buy')).not.toBeNull();
    expect(root.querySelector('ro-npc-shop [data-buy-ore="1010"]')).not.toBeNull();
    root.querySelector<HTMLButtonElement>('[data-return-workshop]')!.click();
    fixture.detectChanges();
    expect(root.querySelector('ro-npc-shop')).toBeNull();
    expect(root.querySelector('.cand[data-uid="w1"]')?.getAttribute('aria-pressed')).toBe('true');
    expect(root.querySelector<HTMLButtonElement>('[data-refine]')?.disabled).toBe(true);
    expect(fixture.componentInstance.selectedGear()?.refine).toBe(3);
  });

  it('防具缺鋁時顯示鋁的缺額與補購入口，強化武器金屬不能抵用', async () => {
    const { fixture, stash } = await setup();
    fixture.componentRef.setInput('stash', { ...stash, kafra: 1000 });
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    root.querySelector<HTMLButtonElement>('.cand[data-uid="a1"]')!.click();
    fixture.detectChanges();
    expect(fixture.componentInstance.preview()).toMatchObject({ nextLevel: 1, ore: 985, oreOwned: 0, canRefine: false });
    expect(root.querySelector('.wk-row.short')?.textContent).toContain('Elunium ×1');
    expect(root.querySelector<HTMLButtonElement>('[data-refine]')!.disabled).toBe(true);
    const buy = root.querySelector<HTMLButtonElement>('[data-supply-ore]')!;
    expect(buy.textContent).toContain('Elunium');
    buy.click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(root.querySelector('ro-npc-shop [data-buy-ore="985"]')).not.toBeNull();
  });

  it('職業限制只標示不能穿戴的裝備，仍可選取加工', async () => {
    const { fixture, stash } = await setup();
    fixture.componentRef.setInput('stash', {
      ...stash, inventory: [...stash.inventory, { uid: 'dagger', itemId: 1210, cards: [] }],
    });
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    const dagger = root.querySelector<HTMLButtonElement>('.cand[data-uid="dagger"]')!;
    expect(dagger.querySelector('.blocked')).not.toBeNull();
    expect(root.querySelector('.cand[data-uid="w1"] .blocked')).toBeNull();
    dagger.click();
    fixture.detectChanges();
    expect(dagger.getAttribute('aria-pressed')).toBe('true');
  });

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
    expect(fixture.componentInstance.gearTooltip(gear).body?.subtitle).toBe('Raro · Arma');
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

  it('精煉預覽的 +3 → +4 只顯示基礎攻擊', async () => {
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
    const preview = {
      currentLevel: 3, nextLevel: 4, maxLevel: 15, failures: 0, canRefine: true, successRate: 100, kafra: 10, ore: 1010, oreCount: 1, oreOwned: 1,
    };
    expect(fixture.componentInstance.gainRows(gear, preview)).toEqual([{ k: 'ATK', x: '39', y: '41' }]);
  });

  it('超過 +4 顯示 90% 成功率，+15 裝備不列入精煉', async () => {
    TestBed.configureTestingModule({
      providers: [{ provide: AssetManifestService, useValue: { resolveUrl: (path: string) => `assets/${path}`, manifest: () => null, load: async () => null } }],
    });
    await TestBed.inject(TranslateService).preloadDomains(['npc', 'equipment']);
    const fixture = TestBed.createComponent(BlacksmithDialogComponent);
    const character = makeChar();
    const stash = normalizeAccountStash({
      inventory: [
        { uid: 'w-risk', itemId: 1104, refine: 4, cards: [4001], quality: 2 },
        { uid: 'w-max', itemId: 1105, refine: 15, cards: [], quality: 2 },
      ],
      kafra: 14, materials: { 1011: 1 },
    });
    fixture.componentRef.setInput('character', character);
    fixture.componentRef.setInput('stash', stash);
    fixture.detectChanges();

    const root: HTMLElement = fixture.nativeElement;
    fixture.componentInstance.selectGear('w-risk');
    fixture.detectChanges();
    expect(root.querySelector('.success-rate')?.textContent).toContain('90%');
    expect(root.querySelector('.success-rate.risky')).toBeTruthy();
    expect(root.querySelector<HTMLButtonElement>('.wk-foot button.primary')?.disabled).toBe(false);

    expect(root.querySelector('.cand:not(.blocked)[data-uid="w-max"]')).toBeNull();
    expect(root.querySelector('.cand.blocked[data-uid="w-max"]')?.textContent).toContain('精煉上限');
    expect(fixture.componentInstance.candidates()).toHaveLength(1);
    fixture.destroy();
  });

describe('鐵匠工作頁籤', () => {
  it('顯示已升階隨機詞綴的同階數值範圍與已付費候選', async () => {
    const { fixture, character } = await setup();
    const storage = TestBed.inject(LOCAL_STORAGE_PORT);
    await TestBed.inject(TranslateService).preloadDomains(['attribute', 'card']);
    const gear = {
      uid: 'tiered-ui', itemId: 1104, quality: ForgeQuality.Epic, cards: [], affixPoolRules: 1 as const,
      qualityUpgrade: { version: 1 as const, fixedCount: 1, randomCount: 2, socketQuality: 2 },
      affixes: [
        { stat: 'str', tier: 2, value: 4 }, { stat: 'pickup', tier: 3, value: 0.08 },
        { stat: 'agi', tier: 3, value: 6 },
      ],
    };
    try {
      fixture.componentRef.setInput('character', { ...character, id: 'tiered-forge-test' });
      fixture.componentRef.setInput('stash', normalizeAccountStash({ inventory: [gear], kafra: 100, materials: { 1011: 1 } }));
      fixture.detectChanges();
      const dialog = fixture.componentInstance;
      dialog.stashChanged.subscribe(({ stash }) => fixture.componentRef.setInput('stash', stash));
      dialog.selectTab('forge');
      dialog.selectGear(gear.uid);
      fixture.detectChanges();
      const root: HTMLElement = fixture.nativeElement;
      const nodes = root.querySelectorAll<HTMLButtonElement>('ro-blacksmith-forge-stage [data-slot]');
      expect(Array.from(nodes, node => node.dataset['slot']).sort()).toEqual(['0', '1']);
      const range = root.querySelector('[data-slot="1"]')?.textContent;
      expect(range).toMatch(/\+5\D*\+6 AGI/u);
      const pickup = root.querySelector('[data-slot="0"]')?.textContent;
      expect(pickup).toMatch(/\+8%\D*\+10% Radio de recogida/u);
      root.querySelector<HTMLButtonElement>('[data-slot="1"]')!.click();
      fixture.detectChanges();
      root.querySelector<HTMLButtonElement>('[data-pay-reroll]')!.click();
      await fixture.whenStable();
      fixture.detectChanges();
      expect(root.querySelectorAll('input[name="tiered-reroll-choice"]')).toHaveLength(2);
      expect(root.querySelector<HTMLButtonElement>('[data-confirm-reroll]')?.disabled).toBe(true);
      root.querySelector<HTMLInputElement>('input[name="tiered-reroll-choice"]')!.click();
      fixture.detectChanges();
      root.querySelector<HTMLButtonElement>('[data-confirm-reroll]')!.click();
      fixture.detectChanges();
      expect(dialog.stash().kafra).toBe(25);
      expect(dialog.stash().inventory[0]?.affixes).toEqual(gear.affixes);
    } finally {
      fixture.destroy();
      storage.remove('ro-survivors:blacksmith-tab');
    }
  });

  it('從裝備語系載入升階候選的效果名稱及說明', async () => {
    const { fixture, character } = await setup();
    const storage = TestBed.inject(LOCAL_STORAGE_PORT);
    const stock = normalizeAccountStash({
      inventory: [{ uid: 'translate-effect', itemId: 1104, quality: ForgeQuality.Epic, cards: [] }],
      forgeDust: 5, kafra: 200,
    });
    try {
      fixture.componentRef.setInput('character', { ...character, id: 'upgrade-translation-test' });
      fixture.componentRef.setInput('stash', stock);
      fixture.detectChanges();
      fixture.componentInstance.selectTab('upgrade');
      fixture.componentInstance.selectGear('translate-effect');
      fixture.detectChanges();
      const root: HTMLElement = fixture.nativeElement;
      const names = [...root.querySelectorAll('.wk-option:has(small) strong')];
      expect(names).toHaveLength(3);
      expect(names.every((name) => !!name.textContent?.trim() && !name.textContent.includes('equipEffect.'))).toBe(true);
      expect(root.querySelector('[data-upgrade-panel]')?.textContent).not.toContain('equipEffect.');
    } finally {
      fixture.destroy();
      storage.remove('ro-survivors:blacksmith-tab');
    }
  });

  it('升階預覽與選齊效果後的實際結果一致，兩種貨幣各自標示不足', async () => {
    const { fixture, character } = await setup();
    const storage = TestBed.inject(LOCAL_STORAGE_PORT);
    const i18n = TestBed.inject(TranslateService);
    await i18n.setLocale('zh-TW');
    await i18n.preloadDomains(['attribute', 'equipment', 'npc']);
    const gear: GearInstance = {
      uid: 'upgrade-preview-test', itemId: 1104, quality: ForgeQuality.Legendary, tier: 1,
      refine: 3, cards: [4001], affixPoolRules: 2,
      affixes: [
        { stat: 'str', value: 3, tier: 1 }, { stat: 'agi', value: 11, tier: 3 },
        { stat: 'hp', value: 1000, tier: 5 }, { stat: 'pickup', value: 0.04, tier: 1 },
      ],
    };
    const funded = normalizeAccountStash({ inventory: [gear], forgeDust: 6, kafra: 240 });
    const component = fixture.componentInstance;
    const root: HTMLElement = fixture.nativeElement;
    const submitted: AccountStash[] = [];
    component.stashChanged.subscribe(({ stash }) => submitted.push(stash));
    try {
      fixture.componentRef.setInput('character', { ...character, id: 'upgrade-preview-char' });
      fixture.componentRef.setInput('stash', { ...funded, forgeDust: 5, kafra: 239 });
      component.selectTab('upgrade');
      component.selectGear(gear.uid);
      fixture.detectChanges();
      const panel = root.querySelector('[data-upgrade-panel]')!;
      const submit = root.querySelector<HTMLButtonElement>('[data-upgrade]')!;
      const dust = root.querySelector('[data-upgrade-currency="dust"] dd')!;
      const kafra = root.querySelector('[data-upgrade-currency="kafra"] dd')!;
      const quote = component.upgrade()!;
      expect(panel.querySelectorAll('.upgrade-rows tbody tr:not([data-added])')).toHaveLength(quote.rows.length);
      expect(panel.querySelector('.upgrade-rows')?.textContent).toContain('已達此裝備等級上限');
      expect(panel.querySelector('.upgrade-rows')?.textContent).toContain('已超出此等級上限，保留原值');
      expect(panel.querySelector('.upgrade-rows')?.textContent).toContain('+4.5%');
      expect(panel.querySelector('.upgrade-preview .wk-dim')?.textContent).toContain('保證不低於原值');
      expect(panel.querySelector('.upgrade-structure')?.textContent).toContain('受裝備等級限制');
      expect(panel.querySelector('.upgrade-structure')?.textContent).toContain('繼承詞綴');
      expect(root.querySelector('[data-upgrade-candidate]')?.textContent).toMatch(/傳說\s*→\s*遺物.*\+3/su);
      expect(dust.classList.contains('ro-shortage')).toBe(true);
      expect(kafra.classList.contains('ro-shortage')).toBe(true);

      fixture.componentRef.setInput('stash', { ...funded, kafra: 239 });
      fixture.detectChanges();
      expect(dust.classList.contains('ro-shortage')).toBe(false);
      expect(kafra.classList.contains('ro-shortage')).toBe(true);
      fixture.componentRef.setInput('stash', funded);
      fixture.detectChanges();
      expect(kafra.classList.contains('ro-shortage')).toBe(false);
      expect(submit.disabled).toBe(true);
      expect(panel.querySelector('[data-upgrade-score]')).toBeNull();

      const minor = panel.querySelectorAll<HTMLInputElement>('[data-choice-group="minor"] input');
      const gameplay = panel.querySelectorAll<HTMLInputElement>('[data-choice-group="gameplay"] input');
      expect([minor.length, gameplay.length]).toEqual([3, 3]);
      const hint = panel.querySelector('[data-upgrade-hint]')!;
      expect(hint.textContent).toContain('小幅效果 · 改變玩法的效果');
      minor[1]!.click();
      fixture.detectChanges();
      expect(submit.disabled).toBe(true);
      expect(hint.textContent?.trim()).toBe('還需選擇：改變玩法的效果');
      gameplay[2]!.click();
      fixture.detectChanges();
      expect(submit.disabled).toBe(false);
      const previewScore = panel.querySelector('[data-upgrade-score]')?.textContent?.trim();
      submit.click();
      expect(submitted).toHaveLength(1);
      const promoted = submitted[0]!.inventory[0]!;
      expect(submitted[0]).toMatchObject({ forgeDust: 0, kafra: 0 });
      expect(promoted).toMatchObject({
        quality: ForgeQuality.Artifact, refine: 3, cards: [4001],
        gearEffects: [minor[1]!.value, gameplay[2]!.value],
      });
      expect(previewScore).toBe(`GS ${computeGearInstanceScore(gear, character.job)} → ${computeGearInstanceScore(promoted, character.job)}`);
      for (const { before, low, high } of quote.rows) {
        const rolled = (promoted.affixes as readonly { stat: string; value: number }[]).find((affix) => affix.stat === before.stat)!;
        expect(rolled.value).toBeGreaterThanOrEqual(low.value);
        expect(rolled.value).toBeLessThanOrEqual(high.value);
        expect(rolled.value).toBeGreaterThanOrEqual(before.value);
      }
      // 庫存尚未保存前不可顯示成功。
      fixture.detectChanges();
      expect(root.querySelector('[data-upgrade-result]')).toBeNull();
      fixture.componentRef.setInput('stash', submitted[0]!);
      fixture.detectChanges();
      const result = root.querySelector('[data-upgrade-result]')!;
      expect(result.textContent).toContain('升階成功');
      expect(result.querySelectorAll('tbody tr')).toHaveLength(promoted.affixes!.length);
      expect(result.querySelectorAll('.wk-option')).toHaveLength(2);
      expect(root.querySelector('[data-picked]')?.textContent).toContain('遺物');
      result.querySelector<HTMLButtonElement>('[data-upgrade-next]')!.click();
      fixture.detectChanges();
      expect(root.querySelector('[data-upgrade-result]')).toBeNull();
      expect(component.selectedGear()).toBeNull();
    } finally {
      fixture.destroy();
      storage.remove('ro-survivors:blacksmith-tab');
    }
  });

  it('精煉費用差一點時，把點數報價與差額都標成不足', async () => {
    const { fixture } = await setup();
    const gear = rollForgePilot({ uid: 'kafra-short', itemId: 2104, quality: ForgeQuality.Rare, cards: [] }, () => 0.3)!;
    fixture.componentRef.setInput('stash', normalizeAccountStash({
      inventory: [gear], materials: { 985: 1 }, kafra: 3,
    }));
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    root.querySelector<HTMLButtonElement>('[data-uid="kafra-short"]')!.click();
    fixture.detectChanges();
    expect(root.querySelector<HTMLButtonElement>('[data-refine]')?.disabled).toBe(true);
    expect(root.querySelector('.wk-row.short')?.textContent).toContain('4 puntos Kafra');
    expect(root.querySelector('.wk-hint.ro-shortage')?.textContent).toContain('Faltan 1 puntos Kafra');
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
    const visibleUids = () => [...root.querySelectorAll<HTMLElement>('.cand:not(.blocked)')].map((gear) => gear.dataset['uid']);

    expect(tabs).toHaveLength(4);
    expect(tabs[0]?.getAttribute('aria-selected')).toBe('true');
    expect(visibleUids()).toHaveLength(4);
    expect(root.querySelector('[data-craft-rune]')).toBeNull();
    click('[data-uid="work-shield"]');

    tabs[2]!.click();
    fixture.detectChanges();
    expect(visibleUids()).toEqual(['work-shield']);
    expect(root.querySelector('.cand.sel')?.getAttribute('data-uid')).toBe('work-shield');
    expect(root.querySelector('[data-slot]')).toBeTruthy();
    expect(root.querySelector<HTMLButtonElement>('[data-pay-reroll]')?.disabled).toBe(true);
    expect(root.querySelector('[data-refine]')).toBeNull();

    expect(root.querySelector('[data-operation="runes"]')).toBeNull();
    expect(storage.read('ro-survivors:blacksmith-tab')).toBe('forge');
    expect(storage.read('ro-survivors.account.v1')).toBeNull();
    fixture.destroy();

    const reopened = TestBed.createComponent(BlacksmithDialogComponent);
    reopened.componentRef.setInput('character', character);
    reopened.componentRef.setInput('stash', stock);
    reopened.detectChanges();
    expect(reopened.nativeElement.querySelector('[role="tabpanel"]')?.dataset.workTab).toBe('forge');
    reopened.destroy();
    storage.remove('ro-survivors:blacksmith-tab');
  });

  it('精煉跨過舊門檻時留在精煉分頁並保留品質', async () => {
    const { fixture, character } = await setup();
    const storage = TestBed.inject(LOCAL_STORAGE_PORT);
    const uid = 'milestone-shield';
    const stash = normalizeAccountStash({
      inventory: [{
        uid, itemId: 2104, refine: 3, quality: ForgeQuality.Rare, cards: [],
        forge: {
          version: 1, startQuality: ForgeQuality.Rare, failures: 0,
          rolls: ['str', 'agi'].map((stat) => ({ stat, tierRoll: 0.9, valueRoll: 0.4 })),
        },
      }],
      materials: { 985: 2 },
      kafra: 10,
    });
    fixture.componentRef.setInput('character', { ...character, id: 'milestone-tabs' });
    fixture.componentRef.setInput('stash', stash);
    fixture.detectChanges();
    const component = fixture.componentInstance;
    component.refined.subscribe((event) => fixture.componentRef.setInput('stash', event.stash));
    component.stashChanged.subscribe(({ stash: saved }) => fixture.componentRef.setInput('stash', saved));
    const root: HTMLElement = fixture.nativeElement;
    root.querySelector<HTMLButtonElement>('.cand:not(.blocked)')!.click();
    fixture.detectChanges();
    root.querySelector<HTMLButtonElement>('[data-refine]')!.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(component.activeTab()).toBe('refine');
    expect(component.selectedGear()).toMatchObject({ uid, refine: 4, quality: ForgeQuality.Rare });
    expect(root.querySelector('[data-forge-options]')).toBeNull();
    expect(readForgeState(component.stash().inventory[0]!)?.pending).toBeUndefined();
    expect(component.stash().kafra).toBe(0);
    expect(component.stash().materials).toEqual({});
    fixture.destroy();
    storage.remove('ro-survivors:blacksmith-tab');
  });
});

it('透過底部主按鈕提交重擲，選擇詞綴時不扣款', async () => {
  const { fixture, character } = await setup();
  const storage = TestBed.inject(LOCAL_STORAGE_PORT);
  const gear = rollForgePilot({
    uid: 'footer-shield', itemId: 2104, quality: ForgeQuality.Rare, cards: [],
  }, () => 0.3)!;
  const stock = normalizeAccountStash({ inventory: [gear], kafra: 125, materials: { 1011: 1 } });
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
  root.querySelector<HTMLButtonElement>('[data-slot="0"]')!.click();
  fixture.detectChanges();
  expect(component.stash().kafra).toBe(125);
  root.querySelector<HTMLButtonElement>('[data-pay-reroll]')!.click();
  await fixture.whenStable();
  fixture.detectChanges();
  expect(component.stash().kafra).toBe(62);
  expect(readForgeState(component.stash().inventory[0]!)?.reroll).toBeDefined();

  fixture.destroy();
  storage.remove('ro-survivors:blacksmith-tab');
});

it('滿精煉武器仍可選擇升階分支，重複送出只扣一次', async () => {
  const { fixture, stash } = await setup();
  const weapon: GearInstance = { ...stash.inventory[0]!, refine: 7, cards: [4001], baseProgress: { tier: 1, fp: 2 } };
  fixture.componentRef.setInput('stash', { ...stash, baseStones: { 2: 1 }, inventory: [weapon] });
  fixture.detectChanges();
  const root: HTMLElement = fixture.nativeElement;
  root.querySelector<HTMLButtonElement>('.cand[data-uid="w1"]')!.click();
  fixture.detectChanges();
  const changes: AccountStash[] = [];
  fixture.componentInstance.stashChanged.subscribe(event => changes.push(event.stash));
  // 精煉已滿時直接顯示基底升階，不再出現 0% 成功率。
  expect(root.querySelector('.success-rate')).toBeNull();
  expect(root.querySelector('[data-base-back]')).toBeNull();
  expect(root.querySelector('[data-promotion-row="fp"]')?.textContent).toMatch(/2／6.*6／10/su);
  root.querySelector<HTMLInputElement>('[data-branch="speed"]')!.click();
  fixture.detectChanges();
  const button = root.querySelector<HTMLButtonElement>('[data-promote="speed"]')!;
  expect(button.textContent).toContain('Velocidad');
  button.click();
  button.click();
  expect(changes).toHaveLength(1);
  expect(changes[0]).toMatchObject({ baseStones: { 2: 0 }, inventory: [{
    refine: 7, cards: [4001], baseProgress: { tier: 2, fp: 6, branch: 'speed' },
  }] });
});

it('精煉未滿時可先查看基底升階並返回，缺升階石時停用', async () => {
  const { fixture, stash } = await setup();
  const weapon: GearInstance = { ...stash.inventory[0]!, refine: 3, cards: [4001], baseProgress: { tier: 1, fp: 2 } };
  fixture.componentRef.setInput('stash', { ...stash, baseStones: {}, inventory: [weapon] });
  fixture.detectChanges();
  const root: HTMLElement = fixture.nativeElement;
  root.querySelector<HTMLButtonElement>('.cand[data-uid="w1"]')!.click();
  fixture.detectChanges();
  expect(root.querySelector('.success-rate')).not.toBeNull();
  root.querySelector<HTMLButtonElement>('[data-base-open]')!.click();
  fixture.detectChanges();
  expect(root.querySelector<HTMLButtonElement>('[data-promote="power"]')!.disabled).toBe(true);
  root.querySelector<HTMLButtonElement>('[data-base-back]')!.click();
  fixture.detectChanges();
  expect(root.querySelector('[data-base-tier]')).toBeNull();
  expect(root.querySelector('[data-refine]')).not.toBeNull();
});

it('選取裝備後收合清單，按更換才展開', async () => {
  const { fixture } = await setup();
  const root: HTMLElement = fixture.nativeElement;
  root.querySelector<HTMLButtonElement>('.cand[data-uid="w1"]')!.click();
  fixture.detectChanges();
  const layout = root.querySelector('.work-layout')!;
  expect(layout.classList.contains('picked')).toBe(true);
  root.querySelector<HTMLButtonElement>('[data-change-gear]')!.click();
  fixture.detectChanges();
  expect(layout.classList.contains('picked')).toBe(false);
  root.querySelector<HTMLButtonElement>('.cand[data-uid="w1"]')!.click();
  fixture.detectChanges();
  expect(layout.classList.contains('picked')).toBe(true);
});

it('顯示碎片不足並一次提交 FP 與對應碎片', async () => {
  const { fixture, stash } = await setup();
  const weapon: GearInstance = { ...stash.inventory[0]!, cards: [4001], baseProgress: { tier: 1, fp: 1 } };
  fixture.componentRef.setInput('stash', { ...stash, affixShards: { str: 1 }, inventory: [weapon] });
  fixture.componentInstance.selectTab('forge');
  fixture.detectChanges();
  const root: HTMLElement = fixture.nativeElement;
  root.querySelector<HTMLButtonElement>('.cand[data-uid="w1"]')!.click();
  fixture.detectChanges();
  expect(root.querySelector('[data-shard="int"]')).toBeNull();
  root.querySelector<HTMLButtonElement>('[data-slot="0"]')!.click();
  fixture.detectChanges();
  expect(root.querySelector<HTMLButtonElement>('[data-shard="int"]')!.disabled).toBe(true);
  const changes: AccountStash[] = [];
  fixture.componentInstance.stashChanged.subscribe(event => changes.push(event.stash));
  root.querySelector<HTMLButtonElement>('[data-shard="str"]')!.click();
  expect(changes[0]).toMatchObject({ affixShards: {}, inventory: [{
    baseProgress: { tier: 1, fp: 0 }, affixes: [{ stat: 'str', tier: 1 }],
  }] });
});

it('先預覽 MVP 萃取與覆蓋，確認才一次提交印記與 FP', async () => {
  const { fixture, stash } = await setup();
  const baseProgress = { tier: 3, fp: 4, branch: 'power' } as const;
  const source: GearInstance = { uid: 'boss', itemId: 1104, cards: [4004, null], quality: 3,
    baseProgress, mvpOrigin: 'exalted', affixes: [{ stat: 'str', tier: 6, value: 15 }, { stat: 'int', tier: 7, value: 21 }] };
  const target: GearInstance = { ...stash.inventory[0]!, baseProgress, affixes: [{ stat: 'agi', tier: 1, value: 1 }] };
  fixture.componentRef.setInput('stash', { ...stash, inventory: [source, target] });
  fixture.componentInstance.selectTab('forge');
  fixture.detectChanges();
  const root: HTMLElement = fixture.nativeElement;
  const changes: AccountStash[] = [];
  fixture.componentInstance.stashChanged.subscribe(event => changes.push(event.stash));
  root.querySelector<HTMLButtonElement>('.cand[data-uid="boss"]')!.click();
  fixture.detectChanges();
  expect(changes).toHaveLength(0);
  expect(root.querySelectorAll('[data-extract-preview]')).toHaveLength(2);
  expect(root.querySelectorAll('[data-extract]')).toHaveLength(1);
  root.querySelector<HTMLButtonElement>('[data-extract]')!.click();
  await Promise.resolve();
  expect(changes[0].imprints?.map(mark => mark.id)).toEqual(['boss:0', 'boss:1']);
  fixture.componentRef.setInput('stash', changes[0]);
  fixture.detectChanges();
  root.querySelector<HTMLButtonElement>('.cand[data-uid="w1"]')!.click();
  fixture.detectChanges();
  const select = root.querySelector<HTMLSelectElement>('[data-graft] select')!;
  select.selectedIndex = 1;
  select.dispatchEvent(new Event('change'));
  fixture.detectChanges();
  expect(changes).toHaveLength(1);
  expect(root.querySelector('[data-graft]')?.textContent).toContain('3 FP');
  root.querySelector<HTMLButtonElement>('[data-graft-confirm]')!.click();
  expect(changes[1]).toMatchObject({ imprints: [{ id: 'boss:1' }], cards: { 4004: 1 }, inventory: [{
    uid: 'w1', baseProgress: { fp: 1 }, affixes: [{ stat: 'str', tier: 6, value: 15, graft: 'boss:0' }],
  }] });
});

it('鑄造版面依順序交錯左右，並在選取詞綴後顯示升級與洗煉', async () => {
  const { fixture, stash } = await setup();
  const weapon: GearInstance = {
    ...stash.inventory[0]!, cards: [4001], baseProgress: { tier: 2, fp: 3, branch: 'speed' },
    affixes: [{ stat: 'str', tier: 1, value: 1 }, { stat: 'int', tier: 1, value: 1 }],
  };
  fixture.componentRef.setInput('stash', { ...stash, affixShards: { str: 2 }, inventory: [weapon] });
  fixture.componentInstance.selectTab('forge');
  fixture.detectChanges();
  const root: HTMLElement = fixture.nativeElement;
  root.querySelector<HTMLButtonElement>('.cand[data-uid="w1"]')!.click();
  fixture.detectChanges();
  const side = (index: number) => root.querySelector(`[data-slot="${index}"]`)!.className;
  expect([0, 1, 2, 3].map(side).map(name => name.includes('left') ? 'L' : 'R').join('')).toBe('LRLR');
  expect(root.querySelector<HTMLButtonElement>('[data-slot="3"]')!.disabled).toBe(true);
  expect(root.querySelector('[data-fp-action]')).toBeNull();
  root.querySelector<HTMLButtonElement>('[data-slot="0"]')!.click();
  fixture.detectChanges();
  expect(root.querySelector('[data-fp-action="upgrade"]')).not.toBeNull();
  expect(root.querySelector('[data-fp-action="reroll"]')).not.toBeNull();
});

describe('ro-blacksmith-dialog 連續精煉與篩選', () => {
  /** 模擬廣場保存庫存，並回傳每次提交的精煉值。 */
  async function batchSetup(materials: number, saves = true) {
    const context = await setup();
    const { fixture, stash } = context;
    const levels: number[] = [];
    fixture.componentRef.setInput('stash', {
      ...stash, kafra: 100000, materials: { [REFINE_ORE_IDS.phracon]: materials },
    });
    fixture.componentInstance.refined.subscribe((event) => {
      levels.push(event.stash.inventory.find((gear) => gear.uid === 'w2')!.refine ?? 0);
      if (saves) fixture.componentRef.setInput('stash', event.stash);
    });
    fixture.componentInstance.selectTab('refine');
    fixture.detectChanges();
    fixture.componentInstance.selectGear('w2');
    fixture.detectChanges();
    return { ...context, levels, component: fixture.componentInstance };
  }

  /** 推進假時鐘並讓父元件的更新生效。 */
  async function tick(fixture: { detectChanges(): void }): Promise<void> {
    await vi.advanceTimersByTimeAsync(BATCH_REFINE_DELAY_MS);
    fixture.detectChanges();
  }

  afterEach(() => vi.useRealTimers());

  it('預設衝到 +4 後停止，並列出每次結果與總花費', async () => {
    const { fixture, component, levels } = await batchSetup(9);
    vi.useFakeTimers();
    expect(component.target()).toBe(4);
    component.startBatch();
    fixture.detectChanges();
    for (let i = 0; i < 5; i++) await tick(fixture);
    expect(levels).toEqual([1, 2, 3, 4]);
    expect(component.batch()).toBeNull();
    expect(component.batchReport().ores).toEqual({ [REFINE_ORE_IDS.phracon]: 5 });
    expect(fixture.nativeElement.querySelectorAll('[data-batch-report] li')).toHaveLength(4);
    expect(component.target()).toBeNull();
  });

  it('防具連續精煉至 +4 的庫存與總花費都只扣五個鋁', async () => {
    const { fixture, stash } = await setup();
    const component = fixture.componentInstance;
    fixture.componentRef.setInput('stash', { ...stash, kafra: 1000, materials: { 985: 5, 1010: 5 } });
    component.refined.subscribe(event => fixture.componentRef.setInput('stash', event.stash));
    fixture.detectChanges();
    component.selectGear('a1');
    fixture.detectChanges();
    vi.useFakeTimers();
    component.startBatch();
    fixture.detectChanges();
    for (let i = 0; i < 5; i++) await tick(fixture);
    expect(component.selectedGear()?.refine).toBe(4);
    expect(component.stash().materials).toEqual({ 1010: 5 });
    expect(component.batchReport().ores).toEqual({ 985: 5 });
    expect(component.batch()).toBeNull();
  });

  it('礦石不足時停止', async () => {
    const { fixture, component, levels } = await batchSetup(2);
    vi.useFakeTimers();
    component.startBatch();
    fixture.detectChanges();
    for (let i = 0; i < 4; i++) await tick(fixture);
    expect(levels).toEqual([1, 2]);
    expect(component.batch()).toBeNull();
    expect(component.lastMessage()?.ok).toBe(false);
  });

  it('按停止、換裝備或保存失敗時不再繼續扣料', async () => {
    const stopped = await batchSetup(9);
    vi.useFakeTimers();
    stopped.component.startBatch();
    stopped.fixture.detectChanges();
    stopped.component.stopBatch();
    await tick(stopped.fixture);
    expect(stopped.levels).toEqual([1]);

    stopped.component.startBatch();
    stopped.fixture.detectChanges();
    stopped.component.selectGear('a1');
    await tick(stopped.fixture);
    expect(stopped.levels).toEqual([1, 2]);

    TestBed.resetTestingModule();
    vi.useRealTimers();
    const failed = await batchSetup(9, false);
    vi.useFakeTimers();
    failed.component.startBatch();
    for (let i = 0; i < 3; i++) await tick(failed.fixture);
    expect(failed.levels).toEqual([1]);
    expect(failed.component.batch()).toBeNull();
  });

  it('職業與防具部位篩選只保留符合的裝備', async () => {
    const { fixture, stash } = await setup();
    const component = fixture.componentInstance;
    component.selectTab('refine');
    fixture.componentRef.setInput('stash', {
      ...stash, inventory: [...stash.inventory, { uid: 'dagger', itemId: 1210, cards: [] }],
    });
    component.setMineOnly(true);
    fixture.detectChanges();
    expect(component.candidateItems().map((gear) => gear.uid)).not.toContain('dagger');

    component.selectFilter('armor');
    component.selectPart(GearSlotKind.Shield);
    fixture.detectChanges();
    expect(component.candidateItems()).toHaveLength(0);
    component.selectPart(GearSlotKind.Armor);
    expect(component.candidateItems().map((gear) => gear.uid)).toEqual(['a1']);
    component.setMineOnly(false);
  });
});
