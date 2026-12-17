import { TestBed } from '@angular/core/testing';
import { TranslateService } from '@web/adapters/locale';
import { useLocaleFixtures } from '@web/adapters/locale/testing';
import { BattleStatWindowComponent } from './battle-stat-window.component';
import type { BattleStatWindowView } from '../model/battle-stat-window.view';

import { describe, expect, it, vi } from 'vitest';

useLocaleFixtures();

const view: BattleStatWindowView = {
  characterName: 'Marina',
  jobLabel: 'Swordsman',
  level: 12,
  rows: [
    { key: 'str', base: 20, gear: 3, run: 0, total: 23, unit: 'flat' },
    { key: 'critChance', base: 5, gear: 2, run: 4, total: 11, unit: 'percent' },
  ],
};

/** 掛載角色能力值視窗供互動測試。 */
async function openWindow(data: BattleStatWindowView = view) {
  await TestBed.configureTestingModule({ imports: [BattleStatWindowComponent] }).compileComponents();
  const i18n = TestBed.inject(TranslateService);
  await i18n.setLocale('zh-TW');
  await i18n.preloadDomains(['battle']);
  const fixture = TestBed.createComponent(BattleStatWindowComponent);
  fixture.componentRef.setInput('view', data);
  fixture.detectChanges();
  return { fixture, root: fixture.nativeElement as HTMLElement };
}

describe('戰鬥角色資訊視窗', () => {
  it('以四欄表格呈現每一項分項，百分比欄位帶 %', async () => {
    const { root } = await openWindow();
    const headers = [...root.querySelectorAll('.stat-table thead th')].map((th) => th.textContent?.trim());
    expect(headers).toHaveLength(5);

    const strength = root.querySelector<HTMLElement>('tr[data-stat="str"]')!;
    expect([...strength.querySelectorAll('td')].map((td) => td.textContent?.trim()))
      .toEqual(['20', '3', '0', '23']);

    const crit = root.querySelector<HTMLElement>('tr[data-stat="critChance"]')!;
    expect([...crit.querySelectorAll('td')].map((td) => td.textContent?.trim()))
      .toEqual(['5%', '2%', '4%', '11%']);
  });

  it('有效倍率使用整列寬度，保留來源欄位的標題', async () => {
    const { root } = await openWindow({
      ...view,
      metrics: [{ label: 'battle.overflow.attackRate', value: '7.14 次／秒' }],
    });
    const metric = root.querySelector('.stat-metric')!;
    expect(metric.querySelector('th')?.textContent?.trim()).toBe('每秒普攻次數');
    expect(metric.querySelector('td')?.getAttribute('colspan')).toBe('4');
    expect(metric.textContent).toContain('7.14 次／秒');
  });

  it('攻擊速度列顯示 ASPD（每秒次數）與裝備、局內差值', async () => {
    const { root } = await openWindow({
      ...view,
      attackSpeed: { base: '185（3.33 次/s）', gear: '+2', run: '+3', total: '190（5 次/s）' },
    });
    const row = root.querySelector<HTMLElement>('tr[data-stat="attackSpeed"]')!;
    expect(row.querySelector('th')?.textContent?.trim()).toBe('ASPD');
    expect([...row.querySelectorAll('td')].map((td) => td.textContent?.trim()))
      .toEqual(['185（3.33 次/s）', '+2', '+3', '190（5 次/s）']);
    expect(row.querySelectorAll('td.negative')).toHaveLength(0);
  });

  it('攻擊速度差值為負時顯示紅色負值', async () => {
    const { root } = await openWindow({
      ...view,
      attackSpeed: { base: '190（5 次/s）', gear: '−3', gearNegative: true, run: '0', total: '187（3.85 次/s）' },
    });
    const row = root.querySelector<HTMLElement>('tr[data-stat="attackSpeed"]')!;
    const cells = [...row.querySelectorAll('td')];
    expect(cells[1]?.textContent?.trim()).toBe('−3');
    expect(cells[1]?.classList.contains('negative')).toBe(true);
  });

  it('內容可捲動，關閉鈕送出 close', async () => {
    const { fixture, root } = await openWindow();
    const close = vi.fn();
    fixture.componentInstance.close.subscribe(close);
    const scroll = root.querySelector<HTMLElement>('[data-testid="battle-stat-rows"]')!;
    expect(getComputedStyle(scroll).overflowY).toBe('auto');
    root.querySelector<HTMLButtonElement>('.ro-window-close')!.click();
    expect(close).toHaveBeenCalledTimes(1);
  });
});

it('技能表依序保留詠唱、固定動作和冷卻的零秒值', async () => {
  const { root } = await openWindow({
    ...view, timings: [{ id: 'bash', name: 'battle.stats.title', seconds: ['0.000', '0.300', '0.000'] }],
  });
  expect([...root.querySelectorAll('.stat-scroll .skill-times td')].map(cell => cell.textContent?.trim()))
    .toEqual(['0.000', '0.300', '0.000']);
});

it('全域傷害來源緊接在傷害加成下方，保留每級成長的小數', async () => {
  const { root } = await openWindow({
    ...view, rows: [{ key: 'damageMult', unit: 'percent', base: 0, gear: 8, run: 7, total: 15 }],
    damageSources: [{ label: '局內升級（每級 +3%，連乘 2 次）', value: '+6.09%' }],
  });
  expect(root.querySelector('[data-stat="damageMult"] + .damage-sources')?.textContent).toContain('+6.09%');
});
