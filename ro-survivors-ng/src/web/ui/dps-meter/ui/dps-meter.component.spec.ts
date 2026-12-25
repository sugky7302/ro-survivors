import { TestBed } from '@angular/core/testing';
import { PlayerPreferencesRepository } from '@web/adapters/player-settings';
import { LOCAL_STORAGE_PORT } from '@web/adapters/storage';
import { buildDpsViewFromEntries } from '../model/dps-meter.rules';
import type { DpsView } from '../model/dps-meter.view';
import { DpsMeterComponent } from './dps-meter.component';

import { describe, expect, it } from 'vitest';

/** 提供傷害面板的測試樣本。 */
function view(): DpsView {
  return {
    totalDamage: 1500,
    entries: [
      { skillKey: 'Bash', damage: 900, ratio: 0.6 },
      { skillKey: 'Magnum Break', damage: 600, ratio: 0.4 },
    ],
  };
}

describe('DpsMeterComponent', () => {
  it('渲染每個技能傷害與總傷害', async () => {
    await TestBed.configureTestingModule({ imports: [DpsMeterComponent] }).compileComponents();
    const fixture = TestBed.createComponent(DpsMeterComponent);
    fixture.componentRef.setInput('view', view());
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    expect(root.querySelectorAll('.dps-row')).toHaveLength(2);
    expect(root.querySelector('.dps-total')?.textContent).toContain('1.5K');
  });

  it('抽屜以整列開啟詳情，總計交由外部標題列顯示', async () => {
    await TestBed.configureTestingModule({ imports: [DpsMeterComponent] }).compileComponents();
    const fixture = TestBed.createComponent(DpsMeterComponent);
    fixture.componentRef.setInput('view', view());
    fixture.componentRef.setInput('embedded', true);
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    expect(root.querySelector('.dps-total')).toBeNull();
    root.querySelector<HTMLElement>('.dps-val')!.click();
    fixture.detectChanges();
    expect(root.querySelector('.dps-detail')?.textContent).toContain('Bash');
    expect(root.querySelector('.dps-list')?.hasAttribute('hidden')).toBe(true);
  });

  it('切換原始數字時還原總傷害、技能傷害、DPS 與最高單擊', async () => {
    const storage = { keys: () => [], read: () => null, write: () => undefined, remove: () => undefined };
    await TestBed.configureTestingModule({
      imports: [DpsMeterComponent],
      providers: [{ provide: LOCAL_STORAGE_PORT, useValue: storage }],
    }).compileComponents();
    const fixture = TestBed.createComponent(DpsMeterComponent);
    fixture.componentRef.setInput('view', {
      totalDamage: 999_995,
      totalDps: 33_970,
      entries: [{ key: 'bash', skillKey: 'Bash', damage: 999_995, dps: 33_970, maxHit: 1_234, ratio: 1 }],
    } satisfies DpsView);
    fixture.detectChanges();

    const root: HTMLElement = fixture.nativeElement;
    root.querySelector('.dps-row')?.dispatchEvent(new MouseEvent('mouseenter'));
    fixture.detectChanges();
    const total = root.querySelector('[data-testid="dps-total"] b')!;
    const row = root.querySelector('.dps-val')!;
    const hit = root.querySelector('[data-testid="dps-max-hit"]')!;
    expect(total.textContent).toContain('1M · 33.97K');
    expect(row.textContent).toContain('1M');
    expect(row.parentElement?.textContent).toContain('33.97K');
    expect(hit.textContent?.trim()).toBe('1.23K');

    TestBed.inject(PlayerPreferencesRepository).patch({ numberDisplay: 'raw' });
    fixture.detectChanges();
    expect(total.textContent).toContain('999995 · 33970');
    expect(row.textContent).toContain('999995');
    expect(row.parentElement?.textContent).toContain('33970');
    expect(hit.textContent?.trim()).toBe('1234');
  });

  it('顯示各來源 DPS、相對百分比、欄位，懸停時呈現最高單擊與開始時間', async () => {
    await TestBed.configureTestingModule({ imports: [DpsMeterComponent] }).compileComponents();
    const fixture = TestBed.createComponent(DpsMeterComponent);
    const computedView = buildDpsViewFromEntries(
      [
        { key: 'bash', skillKey: 'Bash', damage: 18000, maxHit: 4200, sinceSec: 10 },
        { key: 'magnum', skillKey: 'Magnum Break', damage: 2000, maxHit: 950, sinceSec: 20 },
      ],
      30,
    );
    fixture.componentRef.setInput('view', computedView);
    fixture.detectChanges();

    const root: HTMLElement = fixture.nativeElement;
    const rows = root.querySelectorAll<HTMLElement>('.dps-row');
    expect(rows).toHaveLength(2);
    expect(root.querySelectorAll('th')).toHaveLength(4);
    expect(rows[0].textContent).toContain('18K');
    expect(rows[0].textContent).toContain('600');
    expect(rows[0].textContent).toContain('90%');
    expect(rows[1].textContent).toContain('2K');
    expect(rows[1].textContent).toContain('67');
    expect(rows[1].textContent).toContain('10%');
    expect(root.querySelector('[data-testid="dps-total"]')?.textContent).toContain('20K');
    expect(root.querySelector('[data-testid="dps-total"]')?.textContent).toContain('667');

    // 懸停第一列應顯示最高單擊（4200）與開始時間（0:10）。
    rows[0].dispatchEvent(new MouseEvent('mouseenter', { bubbles: true }));
    fixture.detectChanges();
    const detail = root.querySelector('[data-testid="dps-detail"]');
    expect(detail?.querySelector('[data-testid="dps-max-hit"]')?.textContent?.trim()).toBe('4.2K');
    expect(detail?.textContent).toContain('90.0%');
    expect(detail?.textContent).toContain('0:10');

    // 無傷害時顯示空狀態
    fixture.componentRef.setInput('view', buildDpsViewFromEntries([], 10));
    fixture.detectChanges();
    expect(root.querySelector('[data-testid="dps-empty"]')).toBeTruthy();
  });
});
