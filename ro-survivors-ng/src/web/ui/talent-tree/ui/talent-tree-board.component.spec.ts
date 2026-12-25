import { TestBed } from '@angular/core/testing';
import { expect, it } from 'vitest';
import { TranslateService } from '@web/adapters/locale';
import { useLocaleFixtures } from '@web/adapters/locale/testing';
import { TalentTreeBoardComponent } from './talent-tree-board.component';

useLocaleFixtures();

it('角色卡片分開顯示點數缺額與裝備限制，並可清除空清單的篩選', async () => {
  const i18n = TestBed.inject(TranslateService);
  await i18n.preloadDomains(['character', 'talent', 'skill']);
  const fixture = TestBed.createComponent(TalentTreeBoardComponent);
  fixture.componentRef.setInput('appearance', 'character');
  fixture.componentRef.setInput('treeJobId', 'swordsman');
  fixture.componentRef.setInput('allocations', {});
  fixture.componentRef.setInput('hasShield', false);
  fixture.componentRef.setInput('jobLevel', 0);
  fixture.detectChanges();
  const root: HTMLElement = fixture.nativeElement;
  const count = root.querySelector('[data-talent-card-count]')!;
  expect(count?.textContent).toContain(String(root.querySelectorAll('[data-talent-id]').length));
  expect(root.querySelector('[data-talent-id]')?.textContent)
    .toContain(i18n.t('talent.pool.shortfall', { n: 1 }));
  expect(root.querySelector('.missing')?.textContent)
    .toContain(i18n.t('character.expedition.missing'));
  const status = root.querySelectorAll('select')[2];
  status.value = 'ready';
  status.dispatchEvent(new Event('change'));
  fixture.detectChanges();
  expect(count.textContent?.trim()).toMatch(/0/);
  const clear = root.querySelector<HTMLButtonElement>('[data-clear-talent-filters]')!;
  expect(clear).toBeTruthy();
  clear.click();
  fixture.detectChanges();
  expect(status.value).toBe('all');
  expect(root.querySelector('[data-talent-id]')).toBeTruthy();
});

it('依稀有度和譯名排序，交集篩選後仍能還原原始順序', async () => {
  const i18n = TestBed.inject(TranslateService);
  await i18n.preloadDomains(['talent', 'skill']);
  const fixture = TestBed.createComponent(TalentTreeBoardComponent);
  fixture.componentRef.setInput('treeJobId', 'mage');
  fixture.componentRef.setInput('allocations', {});
  fixture.detectChanges();
  const root: HTMLElement = fixture.nativeElement;
  const controls = root.querySelectorAll('select');
  const board = fixture.componentInstance;
  const original = board.cards();
  const ranks = original.map(card => card.rarity).sort((a, b) => a - b);
  expect(new Set(ranks).size).toBeGreaterThan(1);
  /** 透過實際選單觸發更新，確保樣板與篩選條件同步。 */
  function select(index: number, value: string): void {
    controls[index].value = value;
    controls[index].dispatchEvent(new Event('change'));
    fixture.detectChanges();
  }

  select(0, 'asc');
  expect(board.visibleCards().map(card => card.rarity)).toEqual(ranks);
  select(0, 'desc');
  expect(board.visibleCards().map(card => card.rarity)).toEqual(ranks.reverse());
  select(0, 'name');
  const names = Array.from(root.querySelectorAll('.heading b'), el => el.textContent);
  expect(names).toEqual(original.map(card => i18n.t(card.name)).sort(new Intl.Collator(i18n.locale()).compare));
  select(0, 'default');
  expect(board.visibleCards()).toEqual(original);
  const first = original[0];
  select(1, String(first.rarity));
  expect(board.visibleCards()).toEqual(original.filter(card => card.rarity === first.rarity));
  select(2, 'ready');
  expect(root.querySelector('[role=status]')).toBeTruthy();
  fixture.componentRef.setInput('allocations', { [first.id]: first.cost });
  fixture.detectChanges();
  expect(board.visibleCards().map(card => card.id)).toEqual([first.id]);
  expect(root.querySelector('.tier')?.textContent?.trim()).toBe(i18n.t(board.tiers[first.rarity].key));
  select(2, 'locked');
  expect(board.visibleCards().some(card => card.id === first.id)).toBe(false);
});
