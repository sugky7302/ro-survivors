import { TestBed } from '@angular/core/testing';
import { normalizeAccountStash } from '@game/inventory';
import { createCharacter, initialStats, type CharacterStats } from '@game/characters';
import { TranslateService } from '@web/adapters/locale';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { StatsTabComponent } from './stats-tab.component';
import { useLocaleFixtures } from '@web/adapters/locale/testing';

useLocaleFixtures();

/** 以指定素質與等級繪製狀態分頁，並擷取每列文字。 */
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
