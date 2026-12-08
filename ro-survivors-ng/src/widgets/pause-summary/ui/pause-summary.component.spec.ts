import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { TranslateService } from '@shared/lib/i18n';
import { PauseSummaryComponent, type PauseSummaryView } from './pause-summary.component';

function summary(overrides: Partial<PauseSummaryView> = {}): PauseSummaryView {
  return {
    victory: true,
    elapsedMs: 65000,
    levelReached: 4,
    kills: 12,
    bossKills: 1,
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

async function render(view: PauseSummaryView, locale?: 'zh-TW'): Promise<HTMLElement> {
  TestBed.resetTestingModule();
  await TestBed.configureTestingModule({ imports: [PauseSummaryComponent] }).compileComponents();
  if (locale) await TestBed.inject(TranslateService).setLocale(locale);
  const fixture = TestBed.createComponent(PauseSummaryComponent);
  fixture.componentRef.setInput('phase', 'victory');
  fixture.componentRef.setInput('summary', view);
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

interface PauseFixture {
  root: HTMLElement;
  component: PauseSummaryComponent;
  clicks: { resume: number; suspend: number; abort: number; openOptions: number };
}

async function renderPaused(overrides: { endless?: boolean; floorMode?: boolean; saveUsed?: boolean; canSuspend?: boolean } = {}): Promise<PauseFixture> {
  TestBed.resetTestingModule();
  await TestBed.configureTestingModule({ imports: [PauseSummaryComponent] }).compileComponents();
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
  it('結算畫面列出全部戰利品與 DPS 摘要', async () => {
    const root = await render(summary({
      lootItems: [
        { icon: 'assets/items/1104.png', title: 'Falchion', quality: 2 },
        { icon: 'assets/items/9001.png', title: 'Poring Egg', quality: 0 },
      ],
      lootCards: [{ icon: 'assets/cards/4001.png', title: 'Poring Card', quality: 0 }],
      dps: [
        { name: 'Bash', damage: 500, dps: 50, ratio: 0.625 },
        { name: 'Magnum Break', damage: 300, dps: 30, ratio: 0.375 },
      ],
      totalDamage: 800,
    }));

    const loot = root.querySelector('[data-testid="summary-loot"]');
    expect(loot).toBeTruthy();
    expect(loot!.querySelectorAll('.go-items img').length).toBe(2);
    expect(loot!.querySelectorAll('.go-cards img').length).toBe(1);
    expect(loot!.querySelector('.go-items img')?.getAttribute('aria-label')).toBe('Falchion');

    const dps = root.querySelector('[data-testid="summary-dps"]');
    expect(dps).toBeTruthy();
    expect(dps!.querySelectorAll('.dps-row').length).toBe(2);
    expect(root.textContent).toContain('800');
  });

  it('結算畫面顯示局內道具列（含 E4 擴充料理圖示與翻譯名稱），未傳入時省略區塊', async () => {
    const emptyRoot = await render(summary(), 'zh-TW');
    expect(emptyRoot.querySelector('[data-testid="summary-run-items"]')).toBeNull();

    const root = await render(
      summary({
        runItems: [
          { icon: 'assets/items/554.png', title: '艾草麻糬', quality: 2 },
          { icon: 'assets/items/607.png', title: '天地樹果釀 ×2', quality: 3 },
        ],
      }),
      'zh-TW',
    );
    const section = root.querySelector('[data-testid="summary-run-items"]');
    expect(section).toBeTruthy();
    expect(section!.textContent).toContain('局內道具');
    const imgs = [...section!.querySelectorAll('img')];
    expect(imgs).toHaveLength(2);
    expect(imgs[0]!.getAttribute('src')).toBe('assets/items/554.png');
    expect(imgs[0]!.getAttribute('aria-label')).toBe('艾草麻糬');
    expect(imgs[1]!.getAttribute('src')).toBe('assets/items/607.png');
    expect(imgs[1]!.getAttribute('aria-label')).toBe('天地樹果釀 ×2');
  });

  it('DPS 列的技能名稱依語系翻譯，並依原作規則套用深藍／中藍條色與命中字尾', async () => {
    const root = await render(summary({
      dps: [
        { name: 'Ataque: Espada', damage: 1850, dps: 30, ratio: 0.67, part: 'Golpe', isBasic: true },
        { name: 'Bash', damage: 920, dps: 16, ratio: 0.33, part: 'Sangrado' },
      ],
      totalDamage: 2770,
    }), 'zh-TW');

    const rows = [...root.querySelectorAll('[data-testid="summary-dps"] .dps-row')];
    expect(rows.length).toBe(2);

    expect(rows[0]!.classList.contains('dark')).toBe(true);
    expect(rows[0]!.classList.contains('full')).toBe(true);
    expect((rows[0]!.querySelector('.dps-fill') as HTMLElement).style.background).toContain('rgb(');
    const firstName = rows[0]!.querySelector('.dps-name')?.textContent ?? '';
    expect(firstName).toContain('攻擊：劍');
    expect(firstName).not.toContain('·');

    expect(rows[1]!.classList.contains('dark')).toBe(true);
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

  it('一般關卡暫停選單只顯示三個按鈕，Salir al menú 依 canSuspend 發出 suspend 或 abort', async () => {
    const can = await renderPaused({ endless: false, canSuspend: true });
    const buttons = [...can.root.querySelectorAll('button')].map((b) => b.textContent?.trim());
    expect(buttons).toEqual(['Continuar', 'Opciones', 'Salir al menú']);
    const quit = can.root.querySelectorAll('button')[2] as HTMLButtonElement;
    quit.click();
    expect(can.clicks.suspend).toBe(1);
    expect(can.clicks.abort).toBe(0);

    const cannot = await renderPaused({ endless: false, canSuspend: false });
    const quit2 = cannot.root.querySelectorAll('button')[2] as HTMLButtonElement;
    quit2.click();
    expect(cannot.clicks.suspend).toBe(0);
    expect(cannot.clicks.abort).toBe(1);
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
