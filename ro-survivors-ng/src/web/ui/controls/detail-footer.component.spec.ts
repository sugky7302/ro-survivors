import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { DetailFooterComponent } from './detail-footer.component';

describe('DetailFooterComponent', () => {
  it('只讓指定的列可選，並回傳該列的索引', () => {
    const fixture = TestBed.createComponent(DetailFooterComponent);
    const selected: number[] = [];
    fixture.componentInstance.rowSelected.subscribe((index) => selected.push(index));
    fixture.componentRef.setInput('details', {
      rows: [
        { shape: 'card', label: '波利卡片', filled: true, icon: 'assets/cards/4001.png' },
        { shape: 'card', label: '空的插槽', filled: false },
        { shape: 'gem', label: '空的鑲嵌', filled: false },
      ],
      badge: 'GS 20',
    });
    fixture.componentRef.setInput('selectableCount', 2);
    fixture.componentRef.setInput('selectedIndex', 0);
    fixture.detectChanges();

    const footer: HTMLElement = fixture.nativeElement;
    const buttons = [...footer.querySelectorAll<HTMLButtonElement>('li button')];
    expect(buttons.map((button) => button.getAttribute('aria-pressed'))).toEqual(['true', 'false']);
    expect(footer.querySelector('li[data-shape="gem"] button')).toBeNull();
    expect(buttons[0].querySelector('img')?.getAttribute('alt')).toBe('');
    expect(buttons[1].querySelector('.slot-icon.card')?.getAttribute('aria-hidden')).toBe('true');
    buttons[1].click();
    expect(selected).toEqual([1]);
    expect(footer.lastElementChild?.textContent).toBe('GS 20');
  });

  it('沒有孔位時只顯示底部標籤', () => {
    const fixture = TestBed.createComponent(DetailFooterComponent);
    fixture.componentRef.setInput('details', { rows: [], badge: 'GS 0' });
    fixture.detectChanges();

    const footer: HTMLElement = fixture.nativeElement;
    expect(footer.querySelector('ul')).toBeNull();
    expect(footer.lastElementChild?.textContent).toBe('GS 0');
  });
});
