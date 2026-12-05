import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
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

describe('BattleHudComponent 低血量與累積升級', () => {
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
});
