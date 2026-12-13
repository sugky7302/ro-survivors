import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { RoTabsComponent, type RoTabItem } from '../index';

@Component({
  imports: [RoTabsComponent],
  template: `<ro-tabs [tabs]="tabs" [(activeId)]="activeId" />`,
})
class TabsHostComponent {
  readonly tabs: readonly RoTabItem[] = [
    { id: 'equip', label: '裝備', hasNew: true },
    { id: 'locked', label: '停用', disabled: true },
    { id: 'cards', label: '卡片', badge: 5 },
  ];
  readonly activeId = signal('equip');
}

describe('ui-kit/RoTabsComponent', () => {
  it('支援點擊與鍵盤方向鍵跳過停用頁籤並更新 activeId', async () => {
    await TestBed.configureTestingModule({ imports: [TabsHostComponent] }).compileComponents();
    const fixture = TestBed.createComponent(TabsHostComponent);
    fixture.detectChanges();

    const buttons = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('[role="tab"]'),
    );
    expect(buttons).toHaveLength(3);
    expect(buttons[0].classList.contains('has-new')).toBe(true);
    expect(buttons[1].disabled).toBe(true);
    expect(buttons[2].textContent).toContain('5');

    // 按右鍵應跳過停用的 locked，切到 cards
    buttons[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    fixture.detectChanges();
    expect(fixture.componentInstance.activeId()).toBe('cards');
    expect(buttons[2].getAttribute('aria-selected')).toBe('true');

    // 按 Home 回到第一個可用頁籤
    buttons[2].dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true }));
    fixture.detectChanges();
    expect(fixture.componentInstance.activeId()).toBe('equip');
  });
});
