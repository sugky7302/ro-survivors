import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { RoGearSocketRowComponent, type DetailIconRow } from './gear-socket-row.component';

/** 以真實模板檢查孔位內容和輸入狀態。 */
function renderRow(row: DetailIconRow) {
  const fixture = TestBed.createComponent(RoGearSocketRowComponent);
  fixture.componentRef.setInput('row', row);
  fixture.detectChanges();
  return fixture;
}

describe('裝備插槽列', () => {
  it.each([
    ['card', '空的插槽'],
    ['gem', '空的鑲嵌'],
  ] as const)('以未鑲嵌樣式呈現 %s，保留一個空孔名稱', (shape, label) => {
    const { nativeElement } = renderRow({ label, shape, filled: false });
    const root: HTMLElement = nativeElement;
    const row = root.querySelector('[data-state="empty"]')!;
    expect(row.tagName).toBe('DIV');
    expect(row.querySelector(`.slot-icon.${shape}`)).toBeTruthy();
    expect(row.textContent?.trim()).toBe(label);
    expect(row.querySelector('img, .slot-bonus')).toBeNull();
  });

  it('以鑲嵌物的品質調色，顯示像素圖、名稱與加成', () => {
    const { nativeElement } = renderRow({
      label: '波利卡片', icon: 'assets/cards/4001.png', shape: 'card', filled: true, quality: 4, bonus: '+2 LUK',
    });
    const root: HTMLElement = nativeElement;
    expect(root.dataset['quality']).toBe('4');
    const row = root.querySelector('[data-state="socketed"]')!;
    expect(row.querySelector('img')?.getAttribute('src')).toBe('assets/cards/4001.png');
    expect(row.querySelector('.slot-bonus')?.textContent?.trim()).toBe('+2 LUK');
  });

  it('已鑲嵌且無圖片時使用符文符號。可選時以原生按鈕發出啟用事件', () => {
    const fixture = renderRow({ label: '符文', shape: 'gem', filled: true });
    const root: HTMLElement = fixture.nativeElement;
    expect(root.querySelector('.gem .rune-symbol')).toBeTruthy();
    expect(root.querySelector('button')).toBeNull();
    fixture.componentRef.setInput('selectable', true);
    fixture.componentRef.setInput('selected', true);
    const activation = vi.fn();
    fixture.componentInstance.activated.subscribe(activation);
    fixture.detectChanges();
    const button = root.querySelector('button')!;
    expect(button.getAttribute('aria-pressed')).toBe('true');
    button.click();
    expect(activation).toHaveBeenCalledTimes(1);
  });
});
