import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { PauseSummaryComponent, type PauseSummaryView } from './pause-summary.component';

function summary(overrides: Partial<PauseSummaryView> = {}): PauseSummaryView {
  return {
    victory: true,
    elapsedMs: 65000,
    levelReached: 4,
    kills: 12,
    bossKills: 1,
    baseExpGained: 100,
    jobExpGained: 80,
    zenyEarned: 300,
    kafraEarned: 5,
    lootGearCount: 1,
    lootCardCount: 1,
    ...overrides,
  };
}

async function render(view: PauseSummaryView): Promise<HTMLElement> {
  await TestBed.configureTestingModule({ imports: [PauseSummaryComponent] }).compileComponents();
  const fixture = TestBed.createComponent(PauseSummaryComponent);
  fixture.componentRef.setInput('phase', 'victory');
  fixture.componentRef.setInput('summary', view);
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

describe('PauseSummaryComponent', () => {
  it('結算畫面列出全部戰利品與 DPS 摘要', async () => {
    const root = await render(summary({
      lootItems: [
        { kind: 'gear', icon: 'assets/items/1104.png', name: 'Falchion' },
        { kind: 'card', icon: 'assets/cards/4001.png', name: 'Poring Card' },
        { kind: 'egg', icon: 'assets/items/9001.png', name: 'Poring Egg' },
      ],
      dps: [
        { skillKey: 'Bash', damage: 500, ratio: 0.625 },
        { skillKey: 'Magnum Break', damage: 300, ratio: 0.375 },
      ],
      totalDamage: 800,
    }));

    const loot = root.querySelector('[data-testid="summary-loot"]');
    expect(loot).toBeTruthy();
    expect(loot!.querySelectorAll('.loot-item').length).toBe(3);
    expect(loot!.querySelector('[data-kind="gear"] b')?.textContent).toBe('Falchion');

    const dps = root.querySelector('[data-testid="summary-dps"]');
    expect(dps).toBeTruthy();
    expect(dps!.querySelectorAll('.dps-row').length).toBe(2);
    expect(dps!.querySelector('.dps-total')?.textContent).toContain('800');
  });

  it('無戰利品與 DPS 時不顯示對應區塊', async () => {
    const root = await render(summary({ lootItems: [], dps: [] }));
    expect(root.querySelector('[data-testid="summary-loot"]')).toBeNull();
    expect(root.querySelector('[data-testid="summary-dps"]')).toBeNull();
  });
});
