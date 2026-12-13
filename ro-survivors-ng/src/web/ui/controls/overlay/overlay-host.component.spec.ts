import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { OverlayHostComponent } from './overlay-host.component';
import { OverlayService } from './overlay-state';
import { type QualityTooltipContent } from './overlay.types';
import { RoQualityTooltipDirective } from './quality-tooltip.directive';

describe('ui-kit/OverlayHostComponent', () => {
  it('依有效縮放及固定定位原點換算座標提示，並使用實際尺寸限制邊界', () => {
    const service = TestBed.inject(OverlayService);
    const fixture = TestBed.createComponent(OverlayHostComponent);
    service.showTooltip({ text: '提示內容', x: 50, y: 80 });
    fixture.detectChanges();
    const panel: HTMLElement = fixture.nativeElement.querySelector('[role="tooltip"]');
    Object.defineProperty(panel, 'currentCSSZoom', { value: 1.55 });
    vi.spyOn(panel, 'getBoundingClientRect').mockReturnValue(new DOMRect(30, 40, 180, 80));

    service.showTooltip({ text: '提示內容', x: 50, y: 80 });
    fixture.detectChanges();
    expect(Number.parseFloat(panel.style.left)).toBeCloseTo((64 - 30) / 1.55);
    expect(Number.parseFloat(panel.style.top)).toBeCloseTo((94 - 40) / 1.55);

    service.showTooltip({ text: '提示內容', x: window.innerWidth, y: window.innerHeight });
    fixture.detectChanges();
    expect(Number.parseFloat(panel.style.left)).toBeCloseTo((window.innerWidth - 12 - 180 - 30) / 1.55);
    expect(Number.parseFloat(panel.style.top)).toBeCloseTo((window.innerHeight - 12 - 80 - 40) / 1.55);
  });

  it('開啟對話框後自動聚焦最後一個按鈕，按 Escape 關閉並還原先前焦點', async () => {
    await TestBed.configureTestingModule({ imports: [OverlayHostComponent] }).compileComponents();
    const service = TestBed.inject(OverlayService);
    service.clearAll();

    const trigger = document.createElement('button');
    trigger.textContent = '觸發按鈕';
    document.body.appendChild(trigger);
    trigger.focus();
    expect(document.activeElement).toBe(trigger);

    const fixture = TestBed.createComponent(OverlayHostComponent);
    fixture.detectChanges();

    // jsdom 尚未提供 showModal 和 close。此案例以 open 模擬其同步狀態。
    Object.defineProperties(HTMLDialogElement.prototype, {
      showModal: { configurable: true,
        /** 模擬瀏覽器開啟對話框。 */
        value(this: HTMLDialogElement) { this.open = true; }
      },
      close: { configurable: true,
        /** 模擬瀏覽器關閉對話框。 */
        value(this: HTMLDialogElement) { this.open = false; }
      },
    });
    const pendingResult = service.openDialog({
      title: '確認重置',
      message: '要重置所有素質嗎？',
      actions: [
        { id: 'cancel', label: '取消' },
        { id: 'confirm', label: '重置', primary: true },
      ],
    });
    fixture.detectChanges();

    const buttons = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('button'),
    );
    expect(buttons).toHaveLength(2);
    expect(document.activeElement).toBe(buttons[1]);

    // 按 Escape 取消並還原焦點回 trigger
    fixture.nativeElement.querySelector('dialog').dispatchEvent(new Event('cancel', { cancelable: true }));
    fixture.detectChanges();

    expect(await pendingResult).toBeNull();
    expect(document.activeElement).toBe(trigger);

    Reflect.deleteProperty(HTMLDialogElement.prototype, 'showModal');
    Reflect.deleteProperty(HTMLDialogElement.prototype, 'close');
    trigger.remove();
  });

  it('支援點擊對話框主要動作回傳動作 ID，並獨立渲染載入遮罩、Toast 與 Tooltip', async () => {
    await TestBed.configureTestingModule({ imports: [OverlayHostComponent] }).compileComponents();
    const service = TestBed.inject(OverlayService);
    service.clearAll();

    const fixture = TestBed.createComponent(OverlayHostComponent);
    fixture.detectChanges();

    const confirmPromise = service.confirm('刪除角色', '確定刪除？', '刪除', '取消', true);
    service.showToast({ text: '存檔已匯入', tone: 'success', durationMs: 0 });
    service.showTooltip({ title: '技能', text: '狂擊 Lv.10', x: 50, y: 80 });
    service.showLoading({ label: '載入地圖', progress: 0.75 });
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('.toast')?.textContent?.trim()).toBe('存檔已匯入');
    expect(element.querySelector('.tooltip')?.textContent).toContain('狂擊 Lv.10');
    expect(element.querySelector('.loading-text')?.textContent?.trim()).toBe('載入地圖');

    const buttons = element.querySelectorAll<HTMLButtonElement>('dialog button');
    buttons[1].click();
    expect(await confirmPromise).toBe(true);

    service.clearAll();
    fixture.detectChanges();
    expect(element.querySelector('dialog')).toBeNull();
    expect(element.querySelector('.toast')).toBeNull();
    expect(element.querySelector('.tooltip')).toBeNull();
    expect(element.querySelector('.loading-overlay')).toBeNull();
  });
});

/** 提供帶有詳細提示的選卡按鈕與外部點擊目標。 */
@Component({
  imports: [OverlayHostComponent, RoQualityTooltipDirective],
  template: `
    <button id="item" aria-describedby="help" [roQualityTooltip]="tip()"
      [qualityTooltipTouchSelect]="true" (click)="picks = picks + 1">道具</button>
    <button id="other">其他操作</button><ro-overlay-host />
  `,
})
class QualityTooltipFixture {
  readonly tip = signal<QualityTooltipContent>({ title: '測試道具', quality: 3, body: { lines: ['+4 INT'] } });
  picks = 0;
}

describe('品質提示', () => {
  it('鍵盤聚焦顯示、更新數值，Escape 只關閉提示並復原描述', async () => {
    const fixture = TestBed.createComponent(QualityTooltipFixture);
    fixture.detectChanges();
    const trigger: HTMLButtonElement = fixture.nativeElement.querySelector('#item');
    trigger.focus();
    fixture.detectChanges();
    await fixture.whenStable();
    const popup = () => fixture.nativeElement.querySelector('[role="tooltip"]');
    expect(popup()?.textContent).toContain('+4 INT');
    expect(trigger.getAttribute('aria-describedby')).toContain(popup()?.id);

    fixture.componentInstance.tip.set({ title: '測試道具', quality: 3, body: { lines: ['+8 INT'] } });
    fixture.detectChanges();
    await fixture.whenStable();
    expect(popup()?.textContent).toContain('+8 INT');
    const escape = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    trigger.dispatchEvent(escape);
    fixture.detectChanges();
    expect(escape.defaultPrevented).toBe(true);
    expect(popup()).toBeNull();
    expect(trigger.getAttribute('aria-describedby')).toBe('help');
  });

  it('游標顯示簡短品質提示時，其他按鈕上的 Esc 先關閉提示', () => {
    const fixture = TestBed.createComponent(QualityTooltipFixture);
    fixture.componentInstance.tip.set({ title: '測試品質名稱', quality: 2 });
    fixture.detectChanges();
    const trigger: HTMLButtonElement = fixture.nativeElement.querySelector('#item');
    const other: HTMLButtonElement = fixture.nativeElement.querySelector('#other');
    other.focus();
    trigger.dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse' }));
    const overlay = TestBed.inject(OverlayService);
    expect(overlay.tooltip()?.title).toBe('測試品質名稱');

    const escape = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    other.dispatchEvent(escape);
    expect(escape.defaultPrevented).toBe(true);
    expect(overlay.tooltip()).toBeNull();
    expect(trigger.getAttribute('aria-describedby')).toBe('help');
  });

  it('簡短品質提示以實際尺寸定位，捲動後重新量測並翻至物品格下方', async () => {
    const fixture = TestBed.createComponent(QualityTooltipFixture);
    fixture.componentInstance.tip.set({ title: '測試品質名稱', quality: 2 });
    fixture.detectChanges();

    const trigger: HTMLButtonElement = fixture.nativeElement.querySelector('#item');
    const anchorRect = vi.spyOn(trigger, 'getBoundingClientRect').mockReturnValue(new DOMRect(200, 200, 40, 20));
    trigger.focus();
    fixture.detectChanges();
    await fixture.whenStable();

    const panel: HTMLElement = fixture.nativeElement.querySelector('[role="tooltip"]');
    vi.spyOn(panel, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 128, 48));
    const measureAfterScroll = async () => {
      trigger.parentElement!.dispatchEvent(new Event('scroll'));
      await new Promise<void>((resolve) => window.requestAnimationFrame(() => resolve()));
    };

    await measureAfterScroll();
    expect(TestBed.inject(OverlayService).tooltip()?.anchor).toBe(trigger);
    expect(panel.style.left).toBe('156px');
    expect(panel.style.top).toBe('144px');

    anchorRect.mockReturnValue(new DOMRect(200, 5, 40, 20));
    await measureAfterScroll();
    expect(panel.style.top).toBe('33px');
    expect(document.activeElement).toBe(trigger);
  });

  it('第一下觸控顯示提示，點外面關閉，下一次可連續觸控選卡', () => {
    const fixture = TestBed.createComponent(QualityTooltipFixture);
    fixture.detectChanges();
    const trigger: HTMLButtonElement = fixture.nativeElement.querySelector('#item');
    const other: HTMLButtonElement = fixture.nativeElement.querySelector('#other');
    const overlay = TestBed.inject(OverlayService);
    const touch = (target: HTMLElement) => target.dispatchEvent(
      new PointerEvent('pointerdown', { pointerType: 'touch', bubbles: true }),
    );
    const click = () => trigger.dispatchEvent(new MouseEvent('click', { detail: 1, bubbles: true, cancelable: true }));
    touch(trigger);
    click();
    expect(overlay.tooltip()?.title).toBe('測試道具');
    expect(fixture.componentInstance.picks).toBe(0);
    touch(other);
    expect(overlay.tooltip()).toBeNull();

    touch(trigger);
    click();
    touch(trigger);
    click();
    expect(fixture.componentInstance.picks).toBe(1);
    expect(overlay.tooltip()).toBeNull();
  });
});
