import { TestBed } from '@angular/core/testing';
import { normalizeAccountStash } from '@entities/account-stash';
import { createCharacter, initialStats } from '@entities/character';
import { REFINE_ORE_IDS } from '@entities/item';
import { TranslateService } from '@shared/lib/i18n';
import { AssetManifestService } from '@shared/lib/assets';
import { describe, expect, it } from 'vitest';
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
    providers: [{ provide: AssetManifestService, useValue: { manifest: () => null, load: async () => null } }],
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

  it('物品列顯示名稱、已裝備狀態、卡槽 ◆◇ 與 GS；未裝備顯示部位名', async () => {
    const { fixture } = await setup();
    const root: HTMLElement = fixture.nativeElement;
    const rows = Array.from(root.querySelectorAll<HTMLElement>('.cand'));
    expect(rows).toHaveLength(3);

    const equipped = rows[0]!;
    expect(equipped.textContent).toContain('Falchion');
    expect(equipped.textContent).toContain('Equipado');
    expect(equipped.querySelector('.card-gems')?.textContent).toBe('◆◇');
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

  it('精煉詳情與提示共用品質、Tier 和實際部位，基礎攻擊另列', async () => {
    const { fixture } = await setup();
    const root: HTMLElement = fixture.nativeElement;
    root.querySelector<HTMLButtonElement>('.cand[data-uid="w1"]')!.click();
    fixture.detectChanges();
    const gear = fixture.componentInstance.selectedGear()!;
    const subtitle = root.querySelector('.smith-detail .gear-meta')?.textContent?.trim();
    expect(subtitle).toBe('Raro · Tier 1 · Arma');
    expect(fixture.componentInstance.gearTooltip(gear).body?.subtitle).toBe(subtitle);
    expect(root.querySelector('.smith-detail .base-stats')?.textContent).toMatch(/\+\d+ ATK/u);
  });
});

  it('記住上次選取的物品（原作 j$）', () => {
    TestBed.configureTestingModule({
      providers: [{ provide: AssetManifestService, useValue: { manifest: () => null, load: async () => null } }],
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
      providers: [{ provide: AssetManifestService, useValue: { manifest: () => null, load: async () => null } }],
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

  it('超過 +4 顯示爆裝風險警告與成功率（90%）；達 +10 時顯示滿級並停用精煉按鈕', async () => {
    TestBed.configureTestingModule({
      providers: [{ provide: AssetManifestService, useValue: { manifest: () => null, load: async () => null } }],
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
    expect(root.querySelector('.ref-warn')?.textContent).toContain('90%');
    expect(root.querySelector<HTMLButtonElement>('[roWindowFooter] button.primary')?.disabled).toBe(false);

    // 選取 +10 裝備：顯示滿級提示，精煉按鈕停用
    fixture.componentInstance.selectGear('w-max');
    fixture.detectChanges();
    expect(root.querySelector('.ref-safe')?.textContent).toContain('+10');
    expect(root.querySelector<HTMLButtonElement>('[roWindowFooter] button.primary')?.disabled).toBe(true);
    fixture.destroy();
  });
