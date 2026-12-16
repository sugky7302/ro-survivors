import { TestBed } from '@angular/core/testing';
import { expect, it } from 'vitest';
import { DifficultyPanelComponent } from './difficulty-panel.component';

it('E2 不顯示數值滑桿與基礎倍率區塊，三種節奏的掉落倍率相同', () => {
  const fixture = TestBed.createComponent(DifficultyPanelComponent);
  fixture.detectChanges();
  const root: HTMLElement = fixture.nativeElement;
  expect(root.querySelector('input[type="range"]')).toBeNull();
  root.querySelector<HTMLButtonElement>('[data-level="hell6"]')!.click();
  fixture.detectChanges();
  expect(root.querySelector('.mult-badge')).toBeNull();
  expect(root.querySelector('.quick-btns')).toBeNull();
  const base = fixture.componentInstance.rewards().base;
  expect(base).toBeCloseTo(2.5, 5);
  for (const pace of [2, 3]) {
    const button = root.querySelector<HTMLButtonElement>('[data-pace="' + pace + '"]')!;
    button.click();
    fixture.detectChanges();
    expect(button.getAttribute('aria-pressed')).toBe('true');
    expect(fixture.componentInstance.rewards().base).toBe(base);
  }
});

it('E2 只有 Tier 3 提供四項詞綴，啟用 easy 後停用並清除詞綴', () => {
  const fixture = TestBed.createComponent(DifficultyPanelComponent);
  fixture.detectChanges();
  const root: HTMLElement = fixture.nativeElement;
  expect(root.querySelector('.diff-t3')).toBeNull();
  fixture.componentRef.setInput('stageTier', 2);
  fixture.detectChanges();
  expect(root.querySelector('.diff-t3')).toBeNull();
  fixture.componentRef.setInput('stageTier', 3);
  fixture.detectChanges();
  const modifiers = Array.from(root.querySelectorAll<HTMLInputElement>('.diff-t3 input'));
  expect(modifiers).toHaveLength(4);
  modifiers.forEach((modifier) => modifier.click());
  fixture.detectChanges();
  expect(root.querySelector('.t3-chip')?.textContent).toContain('+80%');
  root.querySelector<HTMLInputElement>('[data-flag="easy"]')!.click();
  fixture.detectChanges();
  expect(modifiers.every((modifier) => modifier.disabled && !modifier.checked)).toBe(true);
  expect(fixture.componentInstance.config()).toMatchObject({ easy: 1, count: 2.5, events: 2 });
});

it('九級難度與區域獎勵即時同步，無首領或簡單模式不給首領加成', () => {
  const fixture = TestBed.createComponent(DifficultyPanelComponent);
  const root: HTMLElement = fixture.nativeElement;
  fixture.componentRef.setInput('entryId', 'hunt_geffen');
  fixture.componentRef.setInput('stageTier', 3);
  fixture.detectChanges();
  expect(root.querySelectorAll('[data-level]')).toHaveLength(9);
  root.querySelector<HTMLButtonElement>('[data-level="hell6"]')!.click();
  fixture.detectChanges();
  expect(fixture.componentInstance.config().count).toBe(3.5);
  const salvage = root.querySelector<HTMLInputElement>('[data-salvage]')!;
  expect(salvage.checked).toBe(false);
  salvage.click();
  expect(fixture.componentInstance.config().autoSalvage).toBe(1);
  expect(root.querySelectorAll('.rewards strong')).toHaveLength(3);
  for (const rule of root.querySelectorAll<HTMLInputElement>('[data-rule]')) rule.click();
  fixture.detectChanges();
  expect([...root.querySelectorAll('.rewards strong')].map(el => el.textContent)).toEqual(['×3.00', '×3.50', '×2.50']);
  fixture.componentRef.setInput('entryId', 'hunt_prontera');
  fixture.componentRef.setInput('hasBoss', false);
  fixture.detectChanges();
  expect(root.querySelector<HTMLInputElement>('[data-rule="bossUp"]')!.disabled).toBe(true);
  expect(root.querySelectorAll('.rewards strong')).toHaveLength(2);
  expect(root.querySelector('.t3-chip')?.textContent).toContain('+60%');
});
