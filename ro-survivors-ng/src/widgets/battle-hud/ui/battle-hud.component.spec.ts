import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { TranslateService } from '@shared/lib/i18n';
import { BattleHudComponent } from './battle-hud.component';
import type { BattleHudView } from '../model/battle-hud.view';

function view(): BattleHudView {
  return {
    hp: 50, maxHp: 100, exp: 25, expNext: 100, level: 3,
    elapsedMs: 65000, kills: 12, combo: 7, banking: false, bankCount: 0,
    playerName: 'QA', jobLabel: 'Espadachín', minimap: null,
    skills: [{ id: 'bash', nameKey: 'Bash', icon: '', cooldownMs: 500, maxCooldownMs: 1000 }],
  };
}

describe('BattleHudComponent', () => {
  it('渲染 HUD 資料與技能冷卻', async () => {
    await TestBed.configureTestingModule({ imports: [BattleHudComponent] }).compileComponents();
    const fixture = TestBed.createComponent(BattleHudComponent);
    fixture.componentRef.setInput('view', view());
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    expect(root.querySelector('[data-testid="hud-hp"]')).toBeTruthy();
    expect(root.querySelector('[data-testid="cd-bash"]')).toBeTruthy();
  });
});

describe('BattleHudComponent 戰鬥狀態', () => {
  async function render(overrides: Partial<BattleHudView>) {
    await TestBed.configureTestingModule({ imports: [BattleHudComponent] }).compileComponents();
    const fixture = TestBed.createComponent(BattleHudComponent);
    fixture.componentRef.setInput('view', { ...view(), ...overrides });
    fixture.detectChanges();
    return fixture;
  }

  it('HP 低於 25% 時 HP 條加上 low（原作 k<25）', async () => {
    const low = await render({ hp: 24, maxHp: 100 });
    expect(low.nativeElement.querySelector('[data-testid="hud-hp"]').classList.contains('low')).toBe(true);
    TestBed.resetTestingModule();
    const ok = await render({ hp: 25, maxHp: 100 });
    expect(ok.nativeElement.querySelector('[data-testid="hud-hp"]').classList.contains('low')).toBe(false);
  });

  it('非累積模式不顯示累積按鈕', async () => {
    const fixture = await render({ banking: false, bankCount: 3 });
    expect(fixture.nativeElement.querySelector('[data-testid="hud-bank"]')).toBeNull();
  });

  it('累積模式顯示待選數，按下時送出 bank', async () => {
    const fixture = await render({ banking: true, bankCount: 2 });
    let pressed = 0;
    fixture.componentInstance.bank.subscribe(() => pressed++);
    const button: HTMLButtonElement = fixture.nativeElement.querySelector('[data-testid="hud-bank"]');
    expect(button.textContent).toContain('2');
    button.click();
    expect(pressed).toBe(1);
  });

  it('局內道具（runItems）有資料時顯示槽位與 +等級', async () => {
    const fixture = await render({
      runItems: [
        { id: 'potion', icon: 'assets/items/501.png', level: 2 },
        { id: 'elixir', icon: 'assets/items/656.png', level: 0 },
      ],
      runItemMaxSlots: 5,
    });
    const root: HTMLElement = fixture.nativeElement;
    expect(root.querySelector('[data-testid="hud-runitems"]')).toBeTruthy();
    expect(root.querySelectorAll('[data-testid="hud-runitems"] .run-slot').length).toBe(5);
    expect(root.querySelector('[data-item="potion"] .lvl')?.textContent).toBe('+2');
    expect(root.querySelector('[data-item="elixir"] .lvl')).toBeNull();
  });

  it('局內道具無資料時不顯示 runitems', async () => {
    const fixture = await render({ runItems: [] });
    expect(fixture.nativeElement.querySelector('[data-testid="hud-runitems"]')).toBeNull();
  });

  it('MVP 倒數使用差值進位，剩餘 30 秒開始提示，到期顯示 00:00', async () => {
    const fixture = await render({ elapsedMs: 65_000, mvpEnrageAtMs: 95_001 });
    await TestBed.inject(TranslateService).setLocale('zh-TW');
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    const timer = root.querySelector<HTMLElement>('.timer')!;
    expect(timer.textContent).toBe('00:31');
    expect(timer.title).toBe('剩餘擊敗 MVP 時間');
    expect(timer.classList.contains('mvp')).toBe(true);
    expect(timer.classList.contains('loot')).toBe(false);

    fixture.componentRef.setInput('view', { ...view(), elapsedMs: 65_001, mvpEnrageAtMs: 95_001 });
    fixture.detectChanges();
    expect(timer.textContent).toBe('00:30');
    expect(timer.classList.contains('loot')).toBe(true);

    fixture.componentRef.setInput('view', { ...view(), elapsedMs: 100_000, mvpEnrageAtMs: 95_001 });
    fixture.detectChanges();
    expect(timer.textContent).toBe('00:00');
  });

  it('勝利後撿寶倒數優先於 MVP 倒數，從 15 秒更新到最後一秒', async () => {
    const fixture = await render({ elapsedMs: 65_000, mvpEnrageAtMs: 100_000, lootUntilMs: 80_000 });
    await TestBed.inject(TranslateService).setLocale('zh-TW');
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    const timer = root.querySelector<HTMLElement>('.timer')!;
    expect(timer.textContent).toBe('00:15');
    expect(timer.title).toBe('剩餘拾取戰利品時間');
    expect(timer.classList.contains('mvp')).toBe(false);
    expect(timer.classList.contains('loot')).toBe(true);

    fixture.componentRef.setInput('view', { ...view(), elapsedMs: 79_999, lootUntilMs: 80_000 });
    fixture.detectChanges();
    expect(timer.textContent).toBe('00:01');
    fixture.componentRef.setInput('view', { ...view(), elapsedMs: 80_000, lootUntilMs: 80_000 });
    fixture.detectChanges();
    expect(timer.textContent).toBe('00:00');
  });

  it('原作 jx=6：超過六個頭目時顯示五條血條與其餘頭目數', async () => {
    const bosses: NonNullable<BattleHudView['bosses']> = [
      { id: 1, nameKey: 'Mastering', tier: 'mvp', hp: 71, maxHp: 100 },
      { id: 2, nameKey: 'Poring', tier: 'mini', hp: 25, maxHp: 50 },
      { id: 3, nameKey: 'Poring', tier: 'mini', hp: 10, maxHp: 50 },
      ...Array.from({ length: 4 }, (_, i) => (
        { id: i + 4, nameKey: 'Poring', tier: 'mini' as const, hp: 50, maxHp: 50 }
      )),
    ];
    const fixture = await render({ bosses });
    await TestBed.inject(TranslateService).setLocale('zh-TW');
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    const row = (id: number) => root.querySelector<HTMLElement>(`[data-boss="${id}"]`)!;
    const fill = (id: number) => row(id).querySelector<HTMLElement>('.bar > div')!;
    expect(root.querySelectorAll('.boss-row')).toHaveLength(6);
    expect(root.querySelectorAll('.boss-row [role="meter"]')).toHaveLength(5);
    expect(root.querySelector('.boss-row:last-child')?.textContent).toContain('還有2個頭目');
    expect(root.querySelector('[data-boss="6"]')).toBeNull();
    expect(row(1).textContent).toContain('波利之王');
    expect(row(2).textContent).toContain('頭目');
    expect(fill(1).style.width).toBe('71%');
    expect(fill(2).style.width).toBe('50%');
    expect(fill(3).style.width).toBe('20%');

    fixture.componentRef.setInput('view', { ...view(), bosses: [
      { ...bosses[0]!, hp: 24 }, { ...bosses[1]!, hp: -5 }, ...bosses.slice(2),
    ] });
    fixture.detectChanges();
    expect(fill(1).style.width).toBe('24%');
    expect(fill(2).style.width).toBe('0%');
    expect(fill(3).style.width).toBe('20%');

    fixture.componentRef.setInput('view', { ...view(), bosses: bosses.slice(0, 6) });
    fixture.detectChanges();
    expect(root.querySelectorAll('.boss-row [role="meter"]')).toHaveLength(6);
    expect(root.querySelector('.boss-more')).toBeNull();
  });

  it('沒有新欄位時沿用經過時間並隱藏頭目血條', async () => {
    const fixture = await render({ elapsedMs: 65_999 });
    const root: HTMLElement = fixture.nativeElement;
    const timer = root.querySelector<HTMLElement>('.timer')!;
    expect(timer.textContent).toBe('01:05');
    expect(timer.title).toBe('');
    expect(timer.classList.contains('loot')).toBe(false);
    expect(root.querySelector('.boss-bar')).toBeNull();
  });
});
