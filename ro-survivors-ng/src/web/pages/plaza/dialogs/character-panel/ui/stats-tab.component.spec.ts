import { OverlayService } from '@web/ui/controls';
import { TestBed } from '@angular/core/testing';
import { normalizeAccountStash } from '@game/inventory';
import { createCharacter, initialStats, type CharacterStats, type CharacterJobId } from '@game/characters';
import { TranslateService } from '@web/adapters/locale';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { StatsTabComponent } from './stats-tab.component';
import { useLocaleFixtures } from '@web/adapters/locale/testing';

useLocaleFixtures();

/** 以指定素質與等級繪製狀態分頁，並擷取每列文字。 */
function render(stats: CharacterStats, level: number, job: CharacterJobId = 'swordsman') {
  const character = {
    ...createCharacter(
      { name: 'Stat test', job, slot: 0, look: { gender: 'm', hair: 1, hairColor: 0, cloth: 0 }, stats: initialStats() },
      { id: 'stat-test', createdAt: 1, characters: [] },
    ),
    level,
    stats,
  };
  const fixture = TestBed.createComponent(StatsTabComponent);
  fixture.componentRef.setInput('character', character);
  fixture.componentRef.setInput('stash', normalizeAccountStash({}));
  fixture.detectChanges();
  const root: HTMLElement = fixture.nativeElement;
  const rows = [...root.querySelectorAll('.prim-row')].map((row) => ({
    name: row.querySelector('.prim-name')?.textContent?.trim() ?? '',
    value: row.querySelector('.prim-val')?.textContent?.trim() ?? '',
    cost: row.querySelector('.prim-cost')?.textContent?.trim() ?? '',
    plusDisabled: (row.querySelectorAll('button')[1] as HTMLButtonElement | undefined)?.disabled ?? false,
  }));
  return { fixture, root, rows };
}

describe('角色面板狀態頁：花費與上限（使用者 2026-12-08）', () => {
  it('剩 1 點時每列顯示下一點花費，而不是「最大」', async () => {
    TestBed.configureTestingModule({});
    await TestBed.inject(TranslateService).setLocale('zh-TW');
    await TestBed.inject(TranslateService).preloadDomains(['character', 'attribute']);
    const { rows } = render({ str: 1, agi: 1, vit: 1, int: 22, dex: 2, luk: 1 }, 4);
    const int = rows.find((row) => row.value.startsWith('22'))!;
    const str = rows.find((row) => row.value.startsWith('1'))!;
    // 原作：只要沒到 99 就顯示「coste N」；剩餘點數不足只是 + 停用。
    expect(int.cost).toBe('費用 4');
    expect(str.cost).toBe('費用 2');
    expect(rows.every((row) => row.cost !== '最大')).toBe(true);
    expect(rows.every((row) => row.plusDisabled)).toBe(true);
  });

  it('屬性到 99 才顯示「máx.」', async () => {
    TestBed.configureTestingModule({});
    await TestBed.inject(TranslateService).setLocale('zh-TW');
    await TestBed.inject(TranslateService).preloadDomains(['character', 'attribute']);
    const { rows } = render({ str: 99, agi: 40, vit: 1, int: 1, dex: 1, luk: 1 }, 99);
    const str = rows.find((row) => row.value.startsWith('99'))!;
    expect(str.cost).toBe('最大');
    expect(str.plusDisabled).toBe(true);
    const agi = rows.find((row) => row.value.startsWith('40'))!;
    expect(agi.cost).toBe('費用 5');
    expect(agi.plusDisabled).toBe(false);
  });
});

describe('角色面板狀態頁：一次調整 10 點（使用者 2026-12-25）', () => {
  afterEach(() => vi.useRealTimers());

  /** 建立可加點的角色，回傳 STR 的 + 按鈕與送出的調整量。 */
  function setup() {
    vi.useFakeTimers();
    const { fixture, root } = render(initialStats(), 50);
    const deltas: number[] = [];
    fixture.componentInstance.adjustStat.subscribe(({ delta }) => deltas.push(delta));
    const plus = root.querySelectorAll<HTMLButtonElement>('[data-stat="str"] button')[1];
    const press = (pointerType: string) => plus.dispatchEvent(new PointerEvent('pointerdown', { pointerType }));
    const click = (detail = 1) => plus.dispatchEvent(new MouseEvent('click', { detail }));
    return { fixture, deltas, plus, press, click };
  }

  it('觸控長按只加一次 10 點，隨後的點擊與選單事件不重複加點', () => {
    const { deltas, plus, press, click } = setup();
    press('touch');
    vi.advanceTimersByTime(500);
    plus.dispatchEvent(new MouseEvent('contextmenu', { cancelable: true }));
    plus.dispatchEvent(new PointerEvent('pointerup'));
    click();
    expect(deltas).toEqual([10]);
    press('touch');
    plus.dispatchEvent(new PointerEvent('pointerup'));
    click();
    expect(deltas).toEqual([10, 1]);
  });

  it('捲動取消長按，滑鼠按住不觸發，右鍵仍加 10 點', () => {
    const { deltas, plus, press } = setup();
    press('touch');
    plus.dispatchEvent(new PointerEvent('pointercancel'));
    vi.advanceTimersByTime(600);
    press('mouse');
    vi.advanceTimersByTime(600);
    expect(deltas).toEqual([]);
    plus.dispatchEvent(new MouseEvent('contextmenu', { cancelable: true }));
    expect(deltas).toEqual([10]);
  });

  it('長按後的鍵盤操作有效，關閉分頁會取消未完成的長按', () => {
    const { fixture, deltas, press, click } = setup();
    press('touch');
    vi.advanceTimersByTime(500);
    click(0);
    expect(deltas).toEqual([10, 1]);
    press('touch');
    fixture.destroy();
    vi.advanceTimersByTime(600);
    expect(deltas).toEqual([10, 1]);
  });
});

describe('素質名稱的加成提示', () => {
  it.each([[0.199, '+28.1%', '+19.9%', false], [0.24, '+28.2%', '+24%', true]] as const)(
    '右側收益顯示裝備原值 %s 的實際掉落尋寶及來源', async (discovery, total, raw, capped) => {
      TestBed.configureTestingModule({});
      const i18n = TestBed.inject(TranslateService);
      await i18n.setLocale('zh-TW');
      await i18n.preloadDomains(['character', 'attribute']);
      const { fixture, root } = render({ ...initialStats(), luk: 16 }, 99);
      const tab = fixture.componentInstance;
      const stash = normalizeAccountStash({ inventory: [
        { uid: 'head', itemId: 2207, cards: [], baseProgress: { tier: 2, fp: 6, branch: 'defense' } },
        { uid: 'cape', itemId: 2502, cards: [], baseProgress: { tier: 2, fp: 6, branch: 'defense' } },
        { uid: 'ring', itemId: 2614, cards: [], affixes: [{ stat: 'discovery', value: discovery }] },
      ] });
      fixture.componentRef.setInput('stash', stash);
      fixture.componentRef.setInput('character', { ...tab.character(), equipped: {
        head_top: 'head', garment: 'cape', acc1: 'ring',
      } });
      fixture.detectChanges();

      const label = [...root.querySelectorAll<HTMLElement>('#cp-derived dt')]
        .find(node => node.textContent?.trim() === '掉落尋寶率')!;
      expect(label.nextElementSibling?.textContent?.trim()).toBe(total);
      label.focus();
      fixture.detectChanges();
      const tooltip = TestBed.inject(OverlayService).tooltip();
      expect(tooltip?.title).toBe('掉落尋寶率');
      expect(tooltip?.body?.lines?.slice(0, 2)).toEqual(['LUK 16 · +3.2%', '探索者兩件套 · +5%']);
      expect(tooltip?.body?.lines?.[2]).toContain('原值 ' + raw);
      expect(tooltip?.body?.lines?.[2]).toContain(capped ? '已達 +20% 上限' : '採計 +19.9%');
      expect(tooltip?.body?.lines?.[3]).toContain('不影響選卡、寶箱或結算材料');
    },
  );

  describe.each([false, true])('探索者套裝與擊殺追擊卡片啟用 %s', (withRewards) => {
    it.each([
      [1, 0, 0.3, 0.2],
      [16, 0, 4.8, 3.2],
      [98, 77, 42.9, 28.6],
    ])('基本 LUK %i 加裝備 LUK %i 後，收益與說明框顯示相同的出征值',
      async (luk, gearLuk, gold, discovery) => {
        TestBed.configureTestingModule({});
        const i18n = TestBed.inject(TranslateService);
        await i18n.setLocale('zh-TW');
        await i18n.preloadDomains(['character', 'attribute']);
        const { fixture, root } = render({ ...initialStats(), luk }, 99);
        const tab = fixture.componentInstance;
        const head = { uid: 'head', itemId: 2207, cards: [], baseProgress: { tier: 2 as const, fp: 6 },
          affixes: gearLuk ? [{ stat: 'luk', value: gearLuk, tier: 3 }] : [] };
        const garment = { uid: 'cape', itemId: 2502, cards: [4206], baseProgress: { tier: 2 as const, fp: 6 } };
        const shoes = { uid: 'shoes', itemId: 2402, cards: [], baseProgress: { tier: 2 as const, fp: 6 } };
        fixture.componentRef.setInput('stash', normalizeAccountStash({
          inventory: withRewards ? [head, garment, shoes] : [head],
        }));
        fixture.componentRef.setInput('character', { ...tab.character(), equipped: withRewards
          ? { head_top: 'head', garment: 'cape', shoes: 'shoes' } : { head_top: 'head' },
        });
        fixture.detectChanges();

        expect(tab.primaryRows().find(row => row.stat === 'luk')?.equipBonus).toBe(gearLuk);
        const values = [...root.querySelectorAll('#cp-derived .stat-group:last-child dd')].map(row => row.textContent?.trim());
        const goldText = `+${(gold + (withRewards ? 10 : 0)).toFixed(1)}%`;
        const discoveryText = `+${(discovery + (withRewards ? 5 : 0)).toFixed(1)}%`;
        expect(values).toEqual(['+0%', goldText, discoveryText]);
        const lines = tab.primaryRows().find(row => row.stat === 'luk')!.tooltip.body!.lines!;
        expect(lines[2]).toContain(`金幣每點 +0.3%，超過 100 點後遞減 · ${goldText} → `);
        expect(lines[3]).toContain(`尋寶率每點 +0.2%，超過 100 點後遞減 · ${discoveryText} → `);
        if (gearLuk) {
          expect(lines[3]).toContain(withRewards ? '（33.571% → 33.636%）' : '（28.571% → 28.636%）');
        }
      });
  });

  it.each([false, true])('配裝狀態 %s 時，六項提示都符合加點前後右欄的數字與單位', async (equipped) => {
    TestBed.configureTestingModule({});
    const i18n = TestBed.inject(TranslateService);
    await i18n.setLocale('zh-TW');
    await i18n.preloadDomains(['character', 'attribute']);
    const { fixture } = render({ str: 9, agi: 9, vit: 9, int: 9, dex: 9, luk: 9 }, 99);
    const tab = fixture.componentInstance;
    const base = tab.character();
    if (equipped) {
      const unarmed = tab.derived().atk;
      const weapon = { uid: 'sword', itemId: 1104, refine: 3, quality: 2, cards: [4001] };
      fixture.componentRef.setInput('stash', normalizeAccountStash({ inventory: [weapon] }));
      fixture.componentRef.setInput('character', { ...base, equipped: { weapon: weapon.uid } });
      expect(tab.derived().atk).toBeGreaterThan(unarmed);
    }
    const fields = {
      str: ['meleeAtk'],
      agi: [null, 'flee'],
      vit: ['maxHp', 'def', 'mdef'],
      int: ['matk', 'mdef', 'castSingleMax', 'castAreaMax'],
      dex: ['rangedAtk', 'castSingleMax', 'castAreaMax'],
      luk: ['critChance', 'flee', 'zeny', 'discovery'],
    };
    /** 擷取右欄呈現的原文，排除配點後才出現的方向符號。 */
    const panel = () => new Map(tab.derivedGroups().flatMap(group => group.rows.map(row => [row.labelKey, row.text])));
    tab.adjustStat.subscribe(({ stat, delta }) => {
      const character = tab.character();
      const stats = { ...character.stats, [stat]: character.stats[stat] + delta };
      fixture.componentRef.setInput('character', { ...character, stats });
    });
    for (const { stat } of tab.primaryRows()) {
      const lines = tab.primaryRows().find(row => row.stat === stat)!.tooltip.body!.lines!;
      const before = panel();
      tab.applyAdjustment(stat, 1);
      fixture.detectChanges();
      expect(tab.character().stats[stat]).toBe(10);
      const after = panel();
      fields[stat].forEach((field, index) => {
        if (!field) return;
        const key = field === 'discovery' ? 'character.stats.dropDiscovery.title' : 'attribute.derived.' + field;
        expect(lines[index]).toContain(`${before.get(key)} → ${after.get(key)}`);
      });
    }
  });

  it('區分取整隱藏的變化與尚未跨過的門檻', async () => {
    TestBed.configureTestingModule({});
    const i18n = TestBed.inject(TranslateService);
    await i18n.setLocale('zh-TW');
    await i18n.preloadDomains(['character', 'attribute']);
    const { fixture } = render({ ...initialStats(), luk: 7, vit: 6 }, 99);
    const rows = fixture.componentInstance.primaryRows();
    const agi = rows.find(row => row.stat === 'agi')!.tooltip.body!.lines!;
    const luk = rows.find(row => row.stat === 'luk')!.tooltip.body!.lines!;
    const vit = rows.find(row => row.stat === 'vit')!.tooltip.body!.lines!;
    expect(agi[1]).toContain('0% → 0%（0.2% → 0.4%）');
    expect(luk[1]).toContain('再加 3 點提升');
    expect(luk[3]).toContain('+1.4% → +1.6%');
    expect(vit[1]).toContain('再加 2 點提升');
    expect(vit[2]).toContain('再加 4 點提升');
    expect(vit[3]).toContain('112% → 114%');
  });

  it('逐項聚焦時只列出對應能力，Escape 關閉並移除描述關聯', async () => {
    TestBed.configureTestingModule({});
    const i18n = TestBed.inject(TranslateService);
    await i18n.setLocale('zh-TW');
    await i18n.preloadDomains(['character', 'attribute']);
    const { root, fixture } = render({ str: 9, agi: 9, vit: 9, int: 9, dex: 9, luk: 9 }, 99);
    const overlay = TestBed.inject(OverlayService);
    const rules = {
      str: ['meleeAtk'],
      agi: ['aspd', 'flee', 'agiResist'],
      vit: ['maxHp', 'def', 'vitMdef', 'potion', 'vitResist', 'vitPartial', 'curseDuration'],
      int: ['matk', 'mdef', 'intSingle', 'intArea', 'intResist', 'intPartial'],
      dex: ['rangedAtk', 'single', 'area'],
      luk: ['crit', 'perfect', 'gold', 'discovery', 'lukResist', 'curseChance'],
    };
    for (const [stat, keys] of Object.entries(rules)) {
      const name = root.querySelector<HTMLElement>(`.prim-row[data-stat="${stat}"] .prim-name`)!;
      expect(name.tabIndex).toBe(0);
      name.focus();
      fixture.detectChanges();
      const tip = overlay.tooltip();
      expect(tip?.id).toBeTruthy();
      expect(name.getAttribute('aria-describedby')).toBe(tip?.id);
      expect(tip?.body?.lines?.slice(0, keys.length).map(line => line.split(' · ')[0])).toEqual(keys.map(key => {
        const rewardKey = key === 'gold' ? 'attribute.derived.zeny'
          : key === 'discovery' ? 'attribute.derived.discovery' : undefined;
        return i18n.t('character.stats.effects.' + key, rewardKey ? { name: i18n.t(rewardKey) } : undefined);
      }));
      if (stat === 'luk') {
        expect(tip?.body?.lines?.[1]).toContain('2% → 3%');
        expect(tip?.body?.lines?.slice(keys.length)).toHaveLength(4);
      } else expect(tip?.body?.lines).toHaveLength(keys.length);
      name.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
      expect(overlay.tooltip()).toBeFalsy();
      expect(name.hasAttribute('aria-describedby')).toBe(false);
      const label = root.querySelector<SVGTextElement>(`.radar-label[data-stat="${stat}"]`)!;
      expect(label.hasAttribute('tabindex')).toBe(false);
      label.dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse' }));
      expect(overlay.tooltip()?.body).toEqual(tip?.body);
      label.dispatchEvent(new PointerEvent('pointerleave', { pointerType: 'mouse' }));
      expect(overlay.tooltip()).toBeFalsy();
    }
  });

  it.each([
    ['mage', 'int', 'mantle'], ['mage', 'vit', 'hpMantle'], ['acolyte', 'int', 'heal'],
  ] as const)('%s 的 %s 只列出可學技能的加成', async (job, stat, key) => {
    TestBed.configureTestingModule({});
    const i18n = TestBed.inject(TranslateService);
    await i18n.setLocale('zh-TW');
    await i18n.preloadDomains(['character', 'attribute']);
    const { root } = render(initialStats(), 50, job);
    const name = root.querySelector<HTMLElement>(`.prim-row[data-stat="${stat}"] .prim-name`)!;
    name.dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse' }));
    const lines = TestBed.inject(OverlayService).tooltip()?.body?.lines;
    expect(lines).toContain(i18n.t('character.stats.effects.' + key));
    expect(lines).not.toContain(i18n.t(job === 'mage' ? 'character.stats.effects.heal' : 'character.stats.effects.mantle'));
  });

  it('觸控滿點素質只顯示目前總值，點外部關閉且不配點', async () => {
    TestBed.configureTestingModule({});
    const i18n = TestBed.inject(TranslateService);
    await i18n.setLocale('zh-TW');
    await i18n.preloadDomains(['character', 'attribute']);
    const { root, fixture } = render({ ...initialStats(), str: 99 }, 99);
    const adjust = vi.fn();
    fixture.componentInstance.adjustStat.subscribe(adjust);
    const name = root.querySelector<HTMLElement>('.prim-row[data-stat="str"] .prim-name')!;
    const overlay = TestBed.inject(OverlayService);
    name.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch', bubbles: true }));
    name.dispatchEvent(new PointerEvent('pointerleave', { pointerType: 'touch' }));
    expect(overlay.tooltip()?.body?.lines?.[0]).toContain('近戰 ATK');
    const melee = fixture.componentInstance.derivedGroups()[0]!.rows[0]!.text;
    expect(overlay.tooltip()?.body?.lines?.[0]).toContain(' · ' + melee);
    expect(overlay.tooltip()?.body?.lines?.[0]).not.toContain('→');
    root.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch', bubbles: true }));
    expect(overlay.tooltip()).toBeFalsy();
    expect(adjust).not.toHaveBeenCalled();
  });
});
