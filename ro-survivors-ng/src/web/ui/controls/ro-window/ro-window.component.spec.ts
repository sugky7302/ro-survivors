import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { RoWindowComponent } from '../index';

@Component({
  imports: [RoWindowComponent],
  template: `
    <ro-window
      [windowTitle]="'角色資訊'"
      [closable]="true"
      [width]="'480px'"
      (closed)="closedCount.set(closedCount() + 1)"
    >
      <p class="body-content">主體內容</p>
      <div roWindowFooter class="footer-content">頁尾按鈕</div>
    </ro-window>
  `,
})
class WindowHostComponent {
  readonly closedCount = signal(0);
}

describe('ui-kit/RoWindowComponent', () => {
  it('投影標題、主體、頁尾內容並於點擊關閉鈕發出 closed 事件', async () => {
    await TestBed.configureTestingModule({ imports: [WindowHostComponent] }).compileComponents();
    const fixture = TestBed.createComponent(WindowHostComponent);
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('.ro-title-text')?.textContent?.trim()).toBe('角色資訊');
    expect(element.querySelector('.body-content')?.textContent?.trim()).toBe('主體內容');
    expect(element.querySelector('.footer-content')?.textContent?.trim()).toBe('頁尾按鈕');

    const closeBtn = element.querySelector('.ro-window-close') as HTMLButtonElement | null;
    expect(closeBtn).not.toBeNull();
    closeBtn?.click();
    expect(fixture.componentInstance.closedCount()).toBe(1);
  });
});
