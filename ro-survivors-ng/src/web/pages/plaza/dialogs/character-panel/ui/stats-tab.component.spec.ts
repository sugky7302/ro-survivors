import { TestBed } from '@angular/core/testing';
import { normalizeAccountStash } from '@game/inventory';
import { createCharacter, initialStats, type CharacterStats } from '@game/characters';
import { TranslateService } from '@web/adapters/locale';
import { describe, expect, it } from 'vitest';
import { StatsTabComponent } from './stats-tab.component';
import { useLocaleFixtures } from '@web/adapters/locale/testing';

useLocaleFixtures();

function render(stats: CharacterStats, level: number) {
  const character = {
    ...createCharacter(
      { name: 'Stat test', job: 'swordsman', slot: 0, look: { gender: 'm', hair: 1, hairColor: 0, cloth: 0 }, stats: initialStats() },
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

it('展開配點預覽時只試算指定素質，不寫入角色或送出配點', () => {
  const { root, fixture } = render(initialStats(), 5);
  const panel = fixture.componentInstance;
  const original = panel.character().stats;
  const events: unknown[] = [];
  panel.adjustStat.subscribe(event => events.push(event));
  const details = root.querySelector('details')!;
  details.open = true;
  details.dispatchEvent(new Event('toggle'));
  fixture.detectChanges();
  for (const key of ['str', 'agi', 'int', 'dex', 'luk', 'vit']) {
    panel.choosePreview(key);
    fixture.detectChanges();
    const row = panel.nextPoint()!;
    expect(row.before).not.toBe(row.after);
    expect(details.textContent).toContain('→');
  }
  expect(events).toEqual([]);
  expect(panel.character().stats).toEqual(original);
});
