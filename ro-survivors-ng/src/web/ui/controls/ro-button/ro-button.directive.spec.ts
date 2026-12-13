import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { RoButtonDirective, type RoButtonSize, type RoButtonVariant } from '../index';

@Component({
  imports: [RoButtonDirective],
  template: `
    <button type="button" roButton [variant]="variant()" [size]="size()" [active]="active()">
      確定
    </button>
  `,
})
class ButtonHostComponent {
  readonly variant = signal<RoButtonVariant>('primary');
  readonly size = signal<RoButtonSize>('small');
  readonly active = signal(true);
}

describe('ui-kit/RoButtonDirective', () => {
  it('依 variant、size 與 active 訊號套用 RO 按鈕樣式類別', async () => {
    await TestBed.configureTestingModule({ imports: [ButtonHostComponent] }).compileComponents();
    const fixture = TestBed.createComponent(ButtonHostComponent);
    fixture.detectChanges();

    const button = (fixture.nativeElement as HTMLElement).querySelector('button')!;
    expect(button.classList.contains('ro-btn')).toBe(true);
    expect(button.classList.contains('primary')).toBe(true);
    expect(button.classList.contains('small')).toBe(true);
    expect(button.classList.contains('active')).toBe(true);

    fixture.componentInstance.variant.set('danger');
    fixture.componentInstance.size.set('normal');
    fixture.componentInstance.active.set(false);
    fixture.detectChanges();

    expect(button.classList.contains('primary')).toBe(false);
    expect(button.classList.contains('danger')).toBe(true);
    expect(button.classList.contains('small')).toBe(false);
    expect(button.classList.contains('active')).toBe(false);
  });
});
