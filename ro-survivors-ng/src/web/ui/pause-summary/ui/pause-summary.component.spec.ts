import { TestBed } from '@angular/core/testing';
import { PlayerPreferencesRepository, type PlayerPreferences } from '@web/adapters/player-settings';
import { TranslateService, type Locale } from '@web/adapters/locale';
import { OverlayService } from '@web/ui/controls';
import { PauseSummaryComponent, type PauseSummaryView } from './pause-summary.component';
import { useLocaleFixtures } from '@web/adapters/locale/testing';
import { describe, expect, it } from 'vitest';

useLocaleFixtures();

/** 建立可覆寫戰利品與傷害的結算樣本。 */
function summary(overrides: Partial<PauseSummaryView> = {}): PauseSummaryView {
  return {
    victory: true,
    outcome: 'victory',
    oldBaseLevel: 4,
    oldJobLevel: 2,
    elapsedMs: 65000,
    levelReached: 4,
    kills: 12,
    bossKills: 1,
    zenyEarned: 6,
    jobName: 'Espadachín',
    hasExp: true,
    baseExpGained: 100,
    baseLevelsGained: 1,
    newBaseLevel: 5,
    statPointsGained: 3,
    baseExpRatio: 0.4,
    isBaseMaxLevel: false,
    jobExpGained: 80,
    jobLevelsGained: 0,
    newJobLevel: 2,
    talentPointsGained: 0,
    jobExpRatio: 0.5,
    isJobMaxLevel: false,
    lootItems: [],
    lootCards: [],
    dps: [],
    totalDamage: 800,
    ...overrides,
  };
}

/** 掛載結算畫面與測試資料。 */
async function render(
  view: PauseSummaryView,
  locale: 'zh-TW' | 'es' = 'es',
  numberDisplay: PlayerPreferences['numberDisplay'] = 'compact',
): Promise<HTMLElement> {
  TestBed.resetTestingModule();
  await TestBed.configureTestingModule({
    imports: [PauseSummaryComponent],
    providers: [{ provide: PlayerPreferencesRepository, useValue: { preferences: () => ({ numberDisplay }) } }],
  }).compileComponents();
  await TestBed.inject(TranslateService).preloadDomains(['battle', 'skill', 'monster', 'equipment']);
  await TestBed.inject(TranslateService).setLocale(locale);
  const fixture = TestBed.createComponent(PauseSummaryComponent);
  fixture.componentRef.setInput('phase', view.victory ? 'victory' : 'defeat');
  fixture.componentRef.setInput('summary', view);
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

/** 封裝暫停與結算的元件測試環境。 */
interface PauseFixture {
  root: HTMLElement;
  component: PauseSummaryComponent;
  clicks: { resume: number; suspend: number; abort: number; openOptions: number };
}

/** 掛載指定退出狀態與語系的暫停選單。 */
async function renderPaused(
  overrides: { endless?: boolean; floorMode?: boolean; saveUsed?: boolean; canSuspend?: boolean; locale?: Locale } = {},
): Promise<PauseFixture> {
  TestBed.resetTestingModule();
  await TestBed.configureTestingModule({ imports: [PauseSummaryComponent] }).compileComponents();
  await TestBed.inject(TranslateService).preloadDomains(['battle', 'skill', 'monster', 'equipment']);
  await TestBed.inject(TranslateService).setLocale(overrides.locale ?? 'es');
  const fixture = TestBed.createComponent(PauseSummaryComponent);
  fixture.componentRef.setInput('phase', 'paused');
  fixture.componentRef.setInput('endless', overrides.endless ?? false);
  fixture.componentRef.setInput('floorMode', overrides.floorMode ?? false);
  fixture.componentRef.setInput('saveUsed', overrides.saveUsed ?? false);
  fixture.componentRef.setInput('canSuspend', overrides.canSuspend ?? true);
  const clicks = { resume: 0, suspend: 0, abort: 0, openOptions: 0 };
  fixture.componentInstance.resume.subscribe(() => clicks.resume++);
  fixture.componentInstance.suspend.subscribe(() => clicks.suspend++);
  fixture.componentInstance.abort.subscribe(() => clicks.abort++);
  fixture.componentInstance.openOptions.subscribe(() => clicks.openOptions++);
  fixture.detectChanges();
  return { root: fixture.nativeElement as HTMLElement, component: fixture.componentInstance, clicks };
}

describe('PauseSummaryComponent', () => {
  it.each([
    [{ key: 'battle.summary.jobExpMax' }, 'Job 等級已滿。'],
    [{ key: 'battle.summary.jobExpStageCap', args: { lv: 12 } }, '已達本關一轉 Job 經驗衰減門檻（Job Lv 12）。'],
    [{ key: 'battle.summary.jobExpSecondJobStageCap', args: { lv: 20 } }, '已達本關二轉 Job 經驗衰減門檻（Job Lv 20）。'],
    [{ key: 'battle.summary.jobExpRounded' }, '本局職業經驗四捨五入為 0。'],
  ] as const)('在職業經驗列下顯示零點經驗原因', async (jobExpNotice, text) => {
    const root = await render(summary({ baseExpGained: 422, jobExpGained: 0, jobExpNotice }), 'zh-TW');
    const notice = root.querySelector('[data-testid="summary-job-exp-notice"]');
    expect(notice?.textContent?.trim()).toBe(text);
    expect(notice?.previousElementSibling?.textContent).toContain('+0');
  });

  it('結算總 DPS 使用完整經過時間，保留未滿一秒的傷害', async () => {
    const root = await render(summary({ elapsedMs: 163_950, totalDamage: 41_210 }), 'zh-TW');
    expect(root.querySelector('.go-chip:nth-child(2) b')?.textContent).toBe('2:43');
    expect(root.querySelector('[data-testid="summary-dps"]')?.previousElementSibling?.textContent)
      .toMatch(/41\.21K\s*·\s*251 DPS/i);

    const firstSecond = await render(summary({ elapsedMs: 950, totalDamage: 10 }), 'zh-TW');
    expect(firstSecond.querySelector('[data-testid="summary-dps"]')?.previousElementSibling?.textContent)
      .toMatch(/10\s*·\s*11 DPS/i);
  });

  it('結算畫面列出全部戰利品與 DPS 摘要', async () => {
    const root = await render(summary({
      lootItems: [
        { icon: 'assets/items/1104.png', title: 'Falchion', quality: 2 },
        { icon: 'assets/items/9001.png', title: 'Poring Egg', quality: 3 },
      ],
      lootCards: [{ icon: 'assets/cards/4001.png', title: 'Poring Card', quality: 3 }],
      dps: [
        { name: 'skill.bash.name', damage: 500, dps: 50, ratio: 0.625 },
        { name: 'skill.magnum.name', damage: 300, dps: 30, ratio: 0.375 },
      ],
      totalDamage: 800,
    }));

    const loot = root.querySelector('[data-testid="summary-loot"]');
    expect(loot).toBeTruthy();
    expect(loot!.querySelectorAll('.go-items img').length).toBe(2);
    expect(loot!.querySelectorAll('.go-cards img').length).toBe(1);
    expect(loot!.querySelector('.go-items button')?.getAttribute('aria-label')).toBe('Falchion');
    expect(loot!.querySelector('.go-items img')?.hasAttribute('title')).toBe(false);
    expect(loot!.querySelector('.go-items img')?.getAttribute('data-quality')).toBe('2');
    expect(loot!.querySelector('.go-cards img')?.getAttribute('data-quality')).toBe('3');

    const dps = root.querySelector('[data-testid="summary-dps"]');
    expect(dps).toBeTruthy();
    expect(dps!.querySelectorAll('.dps-row').length).toBe(2);
    expect(root.textContent).toContain('800');
  });

  it.each([
    ['compact', '1.25M · 1.25M DPS', '1M', '33.97K'],
    ['raw', '1250000 · 1250000 DPS', '999995', '33970'],
  ] as const)('結算依 %s 模式顯示本局傷害，金幣維持全域門檻', async (numberDisplay, total, damage, rate) => {
    const root = await render(summary({
      elapsedMs: 1_000,
      totalDamage: 1_250_000,
      zenyEarned: 1_234,
      dps: [{ name: 'skill.bash.name', damage: 999_995, dps: 33_970, ratio: 0.8 }],
    }), 'zh-TW', numberDisplay);
    const dps = root.querySelector('[data-testid="summary-dps"]')!;
    expect(dps.previousElementSibling?.querySelector('b')?.textContent).toBe(total);
    expect(dps.querySelector('.dps-val')?.textContent).toBe(damage);
    expect(dps.querySelector('.dps-rate')?.textContent).toBe(rate);
    expect(dps.querySelector('.dps-share')?.textContent).toBe('80%');
    const zeny = [...root.querySelectorAll('.go-chip')].find(
      (chip) => chip.querySelector('span')?.textContent?.includes('金幣'),
    );
    expect(zeny?.querySelector('b')?.textContent).toBe('1234');
  });

  it('C17 結算畫面列出本局獲得的金幣', async () => {
    const root = await render(summary({ zenyEarned: 6 }), 'zh-TW');
    const chips = [...root.querySelectorAll('.go-chip')];
    const zeny = chips.find((chip) => chip.querySelector('span')?.textContent?.includes('金幣'));
    expect(zeny).toBeTruthy();
    expect(zeny!.querySelector('b')?.textContent).toBe('6');
  });

  it('暫停與結算畫面的戰利品支援滑鼠、鍵盤和 Escape', async () => {
    TestBed.resetTestingModule();
    await TestBed.inject(TranslateService).setLocale('zh-TW');
    await TestBed.inject(TranslateService).preloadDomains(['battle', 'skill', 'monster', 'equipment']);
    const gear = {
      icon: 'assets/items/1104.png', title: '+3 圓月刀', quality: 3,
      subtitle: '稀有 · 武器', details: ['+19 ATK', '精煉 +3', '卡片 · 波利卡片', '到[[鐵匠]]處消耗 **1** 枚'],
    };
    const card = {
      icon: 'assets/cards/4001.png', title: '波利卡片', quality: 3,
      subtitle: '插入 · 鎧甲', details: ['LUK +2'],
    };
    const fixture = TestBed.createComponent(PauseSummaryComponent);
    const root: HTMLElement = fixture.nativeElement;
    fixture.componentRef.setInput('phase', 'paused');
    fixture.componentRef.setInput('pausedLoot', { items: [gear], cards: [card] });
    fixture.detectChanges();

    const gearButton = root.querySelector<HTMLButtonElement>('.go-items button')!;
    const tooltip = () => root.querySelector<HTMLElement>('[role="tooltip"]');
    gearButton.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerType: 'mouse' }));
    fixture.detectChanges();
    expect(tooltip()?.classList.contains('quality-tooltip')).toBe(true);
    expect(tooltip()?.querySelector('a.npc-link')?.textContent).toBe('鐵匠');
    expect(tooltip()?.querySelector('b.num')?.textContent).toBe('1');
    expect(tooltip()?.textContent).toContain('到鐵匠處消耗 1 枚');
    expect(tooltip()?.textContent).toContain('+19 ATK');
    expect(tooltip()?.textContent).toContain('精煉 +3');
    expect(tooltip()?.textContent).toContain('波利卡片');

    const escape = new KeyboardEvent('keydown', { key: 'Escape', cancelable: true });
    document.dispatchEvent(escape);
    fixture.detectChanges();
    expect(escape.defaultPrevented).toBe(true);
    expect(tooltip()).toBeNull();
    expect(root.querySelector('.small-window')).toBeTruthy();
    expect(root.textContent).not.toContain('局內道具');

    fixture.componentRef.setInput('phase', 'victory');
    fixture.componentRef.setInput('summary', {
      ...summary({ lootItems: [gear], lootCards: [card] }),
      runItems: [gear],
    });
    fixture.detectChanges();
    root.querySelector<HTMLButtonElement>('.go-items button')!.dispatchEvent(new FocusEvent('focus'));
    fixture.detectChanges();
    expect(tooltip()?.querySelector('.tooltip-title')?.textContent).toContain(gear.title);
    const cardButton = root.querySelector<HTMLButtonElement>('.go-cards button')!;
    cardButton.dispatchEvent(new FocusEvent('focus'));
    fixture.detectChanges();
    expect(tooltip()?.textContent).toContain('LUK +2');
    expect(tooltip()?.getAttribute('data-quality')).toBe('3');
    expect(tooltip()?.querySelector('.tooltip-title.quality-name')?.textContent).toBe('波利卡片');
    expect(TestBed.inject(OverlayService).tooltip()).toBeNull();
    expect(cardButton.getAttribute('aria-expanded')).toBe('true');
    expect(cardButton.getAttribute('aria-controls')).toBe(tooltip()?.id);
    expect(root.querySelector('[data-testid="summary-run-items"]')).toBeNull();
    expect(root.textContent).not.toContain('局內道具');
  });

  it('DPS 列的技能名稱依語系翻譯，並依原作規則套用深藍／中藍條色與命中字尾', async () => {
    const root = await render(summary({
      dps: [
        { name: 'battle.dataLabel.attackSwordX3456387e', damage: 1850, dps: 30, ratio: 0.67, part: 'Golpe', isBasic: true },
        { name: 'skill.bash.name', damage: 920, dps: 16, ratio: 0.33, part: 'Sangrado' },
      ],
      totalDamage: 2770,
    }), 'zh-TW');

    const rows = [...root.querySelectorAll('[data-testid="summary-dps"] .dps-row')];
    expect(rows.length).toBe(2);

    expect(rows[0]!.classList.contains('full')).toBe(true);
    expect((rows[0]!.querySelector('.dps-fill') as HTMLElement).style.background).toContain('rgb(');
    const firstName = rows[0]!.querySelector('.dps-name')?.textContent ?? '';
    expect(firstName).toContain('攻擊：劍');
    expect(firstName).not.toContain('·');

    expect(rows[1]!.classList.contains('full')).toBe(false);
    const secondName = rows[1]!.querySelector('.dps-name')?.textContent ?? '';
    expect(secondName).toContain('狂擊 · 流血');
  });

  it('無戰利品與 DPS 時不顯示對應區塊', async () => {
    const root = await render(summary({ lootItems: [], lootCards: [], dps: [], totalDamage: 0 }));
    expect(root.querySelector('[data-testid="summary-loot"]')).toBeNull();
    expect(root.querySelector('.dps-empty')).toBeTruthy();
  });

  it('升級時顯示升級訊息與狀態／天賦點數', async () => {
    const root = await render(summary({
      baseLevelsGained: 1,
      newBaseLevel: 5,
      statPointsGained: 3,
      jobLevelsGained: 1,
      newJobLevel: 3,
      talentPointsGained: 1,
    }));
    const text = root.textContent ?? '';
    expect(text).toContain('¡Subes a Base Lv');
    expect(text).toContain('¡Subes a Job Lv');
    expect(root.querySelector<HTMLElement>('.bar.exp.job > div')?.style.width).toBe('50%');
  });

  it('一般關卡依是否可續玩顯示文案，並發出對應動作', async () => {
    const can = await renderPaused({ endless: false, canSuspend: true });
    const buttons = [...can.root.querySelectorAll('button')].map((b) => b.textContent?.trim());
    expect(buttons).toEqual(['Continuar', 'Opciones', 'Pausar y salir (puedes reanudar)']);
    const quit = can.root.querySelectorAll('button')[2] as HTMLButtonElement;
    quit.click();
    expect(can.clicks.suspend).toBe(1);
    expect(can.clicks.abort).toBe(0);

    const cannot = await renderPaused({ endless: false, canSuspend: false });
    const quit2 = cannot.root.querySelectorAll('button')[2] as HTMLButtonElement;
    expect(quit2.textContent?.trim()).toBe('Terminar y salir');
    quit2.click();
    expect(cannot.clicks.suspend).toBe(0);
    expect(cannot.clicks.abort).toBe(1);
  });

  it.each([
    ['zh-TW', '暫停並離開（可續玩）'],
    ['en', 'Pause and leave (resume later)'],
    ['es', 'Pausar y salir (puedes reanudar)'],
    ['pt-BR', 'Pausar e sair (retome depois)'],
    ['ja', '一時中断して退出（再開できます）'],
  ] as const)('可續玩的一般關卡在 %s 明示可以續玩', async (locale, label) => {
    const { root } = await renderPaused({ locale });
    expect(root.querySelector('.pause-btns button:nth-child(3)')?.textContent?.trim()).toBe(label);
  });

  it('無盡之塔樓層模式顯示 Salir (sigues en este piso)，不顯示 Terminar la partida', async () => {
    const f = await renderPaused({ endless: true, floorMode: true, saveUsed: false });
    const buttons = [...f.root.querySelectorAll('button')].map((b) => b.textContent?.trim());
    expect(buttons).toContain('Salir (sigues en este piso)');
    expect(buttons).not.toContain('Terminar la partida');
    const quit = f.root.querySelectorAll('button')[2] as HTMLButtonElement;
    quit.click();
    expect(f.clicks.abort).toBe(1);
  });

  it('無盡之塔未存檔時顯示 Guardar y salir (solo una vez) 並發出 suspend', async () => {
    const f = await renderPaused({ endless: true, floorMode: false, saveUsed: false, canSuspend: true });
    const buttons = [...f.root.querySelectorAll('button')].map((b) => b.textContent?.trim());
    expect(buttons).toContain('Guardar y salir (solo una vez)');
    expect(buttons).toContain('Terminar la partida');
    const quit = f.root.querySelectorAll('button')[2] as HTMLButtonElement;
    quit.click();
    expect(f.clicks.suspend).toBe(1);
  });

  it('無盡之塔已存檔時顯示 Terminar y salir 並發出 abort', async () => {
    const f = await renderPaused({ endless: true, floorMode: false, saveUsed: true });
    const buttons = [...f.root.querySelectorAll('button')].map((b) => b.textContent?.trim());
    expect(buttons).toContain('Terminar y salir');
    expect(buttons).toContain('Terminar la partida');
    const quit = f.root.querySelectorAll('button')[2] as HTMLButtonElement;
    quit.click();
    expect(f.clicks.abort).toBe(1);
  });
});

describe('結算樓層模式（原作 dW）', () => {
  it('Seguir en el piso 按鈕送出正確樓層（startFloor + clearedFloors）', async () => {
    const view = summary({
      endless: {
        floorsNext: 3,
        score: 999,
        bestCombo: 45,
        startFloor: 1,
        clearedFloors: 2,
        pointsEarned: 300,
        freePoints: 500,
      },
    });
    const fixture = TestBed.createComponent(PauseSummaryComponent);
    fixture.componentRef.setInput('summary', view);
    fixture.componentRef.setInput('phase', 'summary');
    fixture.componentRef.setInput('endless', true);
    const emitted: number[] = [];
    fixture.componentInstance.continueFloor.subscribe((n) => emitted.push(n));
    fixture.detectChanges();
    const button = fixture.nativeElement.querySelector('button');
    expect(button).toBeTruthy();
    button.click();
    fixture.detectChanges();
    expect(emitted).toEqual([3]); // 1 + 2
  });
});

it('在戰敗結算列出承受傷害排名與最後一擊', async () => {
  const root = await render(summary({
    victory: false,
    incomingDamage: {
      partial: true,
      total: 50,
      rows: [
        { id: 'melee', label: '盜蟲 · 接觸攻擊', damage: 33, ratio: .66 },
        { id: 'boss', label: '黃金盜蟲 · 黃金大顎', damage: 17, ratio: .34 },
      ],
      fatal: { label: '黃金盜蟲 · 黃金大顎', damage: 17 },
    },
  }), 'zh-TW');
  expect(root.querySelector('#incoming-damage-title')?.textContent).toContain('承受傷害來源');
  expect(root.querySelector('.incoming-fatal')?.textContent).toContain('黃金盜蟲 · 黃金大顎');
  expect(root.querySelector('.incoming-fatal')?.textContent).toContain('17 HP');
  expect(root.querySelector('.incoming-note')?.textContent).toContain('讀取舊存檔後');
  const rows = [...root.querySelectorAll('.incoming-rows li')];
  expect(rows.map(row => row.querySelector('.incoming-row > span')?.textContent?.trim()))
    .toEqual(['盜蟲 · 接觸攻擊', '黃金盜蟲 · 黃金大顎']);
  expect(rows[0]?.textContent).toContain('33 HP');
  expect(rows[0]?.textContent).toContain('66%');
});

describe('結算結果分類', () => {
  it.each([
    ['death', '你死了'],
    ['timeout', '挑戰逾時'],
    ['retreat', '已撤離'],
    ['victory', '你存活下來了！'],
  ] as const)('%s 顯示對應標題', async (outcome, title) => {
    const root = await render(summary({ victory: outcome === 'victory', outcome }), 'zh-TW');
    expect(root.querySelector('ro-window')?.textContent).toContain(title);
  });

  it('逾時顯示首領剩餘血量、輸出差距', async () => {
    const root = await render(summary({
      victory: false,
      outcome: 'timeout',
      boss: { name: '波利之王', remainingRatio: 0.083, effectiveDps: 503, requiredDps: 549, dpsGapRatio: 549 / 503 - 1 },
    }), 'zh-TW');
    const boss = root.querySelector('[data-testid="summary-boss"]')?.textContent ?? '';
    expect(boss).toContain('波利之王 剩餘 8.3% HP');
    expect(boss).toContain('503');
    expect(boss).toContain('549');
    expect(boss).toContain('還差 9.1%');
  });

  it('再次遠征與調整配置只在可重打時顯示，並送出事件', async () => {
    const view = summary();
    TestBed.resetTestingModule();
    await TestBed.configureTestingModule({
      imports: [PauseSummaryComponent],
      providers: [{ provide: PlayerPreferencesRepository, useValue: { preferences: () => ({ numberDisplay: 'compact' }) } }],
    }).compileComponents();
    await TestBed.inject(TranslateService).preloadDomains(['battle']);
    await TestBed.inject(TranslateService).setLocale('zh-TW');
    const fixture = TestBed.createComponent(PauseSummaryComponent);
    fixture.componentRef.setInput('phase', 'victory');
    fixture.componentRef.setInput('summary', view);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('[data-testid="summary-again"]')).toBeNull();
    expect(root.querySelector('[data-testid="summary-practice"]')).toBeNull();
    fixture.componentRef.setInput('canRerun', true);
    fixture.detectChanges();
    let again = 0;
    let adjust = 0;
    fixture.componentInstance.again.subscribe(() => again++);
    fixture.componentInstance.adjust.subscribe(() => adjust++);
    (root.querySelector('[data-testid="summary-again"]') as HTMLButtonElement).click();
    (root.querySelector('[data-testid="summary-adjust"]') as HTMLButtonElement).click();
    expect([again, adjust]).toEqual([1, 1]);
  });


  it('練習按鈕的文字帶有首領名稱', async () => {
    await render(summary(), 'zh-TW');
    const fixture = TestBed.createComponent(PauseSummaryComponent);
    fixture.componentRef.setInput('phase', 'victory');
    fixture.componentRef.setInput('summary', summary());
    fixture.componentRef.setInput('practiceBoss', '巴風特');
    fixture.detectChanges();
    const button = (fixture.nativeElement as HTMLElement).querySelector('[data-testid="summary-practice"]');
    expect(button?.textContent?.trim()).toBe('練習首領（巴風特）');
  });
});

it('暫停和結算分開列出持有的料理，高清圖載入失敗才改用舊圖', async () => {
  TestBed.resetTestingModule();
  await TestBed.configureTestingModule({ imports: [PauseSummaryComponent] }).compileComponents();
  await TestBed.inject(TranslateService).preloadDomains(['battle', 'hud', 'skill', 'equipment']);
  const fixture = TestBed.createComponent(PauseSummaryComponent);
  fixture.componentRef.setInput('phase', 'paused');
  fixture.detectChanges();
  const root = fixture.nativeElement as HTMLElement;
  expect(root.querySelector('.run-bag')).toBeNull();
  const icon = 'assets/items/12204.png';
  const item = { id: 'battle.dataLabel.intDishX7ed08e60', itemId: 'd_int', icon, level: 0 };
  fixture.componentRef.setInput('runItems', [item]);
  fixture.detectChanges();
  const image = root.querySelector<HTMLImageElement>('.run-bag img')!;
  expect(image.getAttribute('src')).toBe('hd/runitems/v1/d_int.webp');
  image.dispatchEvent(new Event('error'));
  fixture.detectChanges();
  expect(image.getAttribute('src')).toBe(icon);
  fixture.componentRef.setInput('phase', 'victory');
  fixture.componentRef.setInput('summary', summary());
  fixture.componentRef.setInput('runItems', [{ ...item, itemId: 'd_dragon_stew' }]);
  fixture.detectChanges();
  expect(root.querySelector('.run-bag img')?.getAttribute('src')).toBe('hd/runitems/v1/d_dragon_stew.webp');
});

describe('房間遠征共用戰鬥結算', () => {
  it.each([
    ['原野勝利', 1, true, '前往斐揚洞穴 1F'],
    ['洞穴勝利', 2, true, '返回普隆德拉'],
    ['原野死亡', 1, false, '返回普隆德拉'],
    ['洞穴死亡', 2, false, '返回普隆德拉'],
  ] as const)('%s 顯示已保存的分區收益、當區掉落與傷害，僅提供一個出口', async (_, areas, victory, action) => {
    TestBed.configureTestingModule({ imports: [PauseSummaryComponent] });
    const i18n = TestBed.inject(TranslateService);
    await i18n.setLocale('zh-TW');
    await i18n.preloadDomains(['battle', 'equipment', 'skill']);
    const fixture = TestBed.createComponent(PauseSummaryComponent);
    const view = summary({
      victory, outcome: victory ? 'victory' : 'death',
      jobExpGained: 0, jobLevelsGained: 0,
      lootItems: [{ title: '鐵盾', quality: 1, details: ['DEF +3'] }],
      lootCards: [{ title: '波利卡片', quality: 3, details: ['LUK +2'] }],
      dps: [{ name: 'battle.rooms.counterDamage', damage: 800, ratio: 1, dps: 12 }],
      incomingDamage: victory ? undefined : {
        partial: false, total: 30, rows: [], fatal: { label: '波利', damage: 30 },
      },
    });
    const history = ['prontera', 'payon_cave'].slice(0, areas).map((stage, index) => ({
      stage, victory: index < areas - 1 || victory, kills: 12, gear: 1, cards: 1, shards: 2,
      exp: index ? 61 : 100, gold: index ? 21 : 51,
    }));
    fixture.componentRef.setInput('phase', view.outcome);
    fixture.componentRef.setInput('summary', view);
    fixture.componentRef.setInput('roomHistory', history);
    let confirmations = 0;
    fixture.componentInstance.confirm.subscribe(() => confirmations++);
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    expect(root.querySelectorAll('[data-room-history] .ledger')).toHaveLength(areas);
    expect(root.querySelector('[data-room-history]')?.textContent).toContain('EXP +100');
    if (areas > 1) expect(root.querySelector('[data-room-history]')?.textContent).toContain('+21 z');
    expect(root.querySelector('.go-chips')?.textContent).toContain('1:05');
    expect(root.querySelector('.go-chips')?.textContent).toContain('12');
    expect(root.querySelector('.go-dps')?.textContent).toContain('機關反擊');
    expect(root.querySelector('.bar.job')).toBeNull();
    expect(!!root.querySelector('.loss')).toBe(!victory);
    expect(!!root.querySelector('.incoming-fatal')).toBe(!victory);
    for (const [selector, detail] of [['.go-items button', 'DEF +3'], ['.go-cards button', 'LUK +2']]) {
      root.querySelector<HTMLButtonElement>(selector)!.click();
      fixture.detectChanges();
      expect(root.querySelector('[role="tooltip"]')?.textContent).toContain(detail);
    }
    const exit = root.querySelector<HTMLButtonElement>('[data-room-return]')!;
    expect(root.querySelectorAll('.btn-row button')).toHaveLength(1);
    expect(exit.textContent?.trim().replace(/\s+/g, ' ')).toBe(action);
    exit.click();
    expect(confirmations).toBe(1);
  });
});
