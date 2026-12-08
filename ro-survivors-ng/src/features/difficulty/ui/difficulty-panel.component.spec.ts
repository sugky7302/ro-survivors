import { TestBed } from '@angular/core/testing';
import { expect, it } from 'vitest';
import { DifficultyPanelComponent } from './difficulty-panel.component';

it('E2 五項單機滑桿可達 soloMax，基礎倍率最高 2.5 倍，三種節奏的掉落倍率相同', () => {
  const fixture = TestBed.createComponent(DifficultyPanelComponent);
  fixture.detectChanges();
  const root: HTMLElement = fixture.nativeElement;
  const sliders = Array.from(root.querySelectorAll<HTMLInputElement>('input[type="range"]'));
  expect(sliders.map(({ max }) => Number(max))).toEqual([3.5, 1.75, 2.5, 1.75, 2.5]);
  for (const slider of sliders) {
    slider.value = slider.max;
    slider.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
  }
  expect(root.querySelector('.mult-badge b')?.textContent).toBe('×2.50');
  for (const pace of [2, 3]) {
    const button = root.querySelector<HTMLButtonElement>('[data-pace="' + pace + '"]')!;
    button.click();
    fixture.detectChanges();
    expect(button.getAttribute('aria-pressed')).toBe('true');
    expect(root.querySelector('.mult-badge b')?.textContent).toBe('×2.50');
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
