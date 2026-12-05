import { TestBed } from '@angular/core/testing';
import { OverlayHostComponent, OverlayService } from './index';

describe('ui-kit/OverlayHostComponent', () => {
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
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();

    expect(await pendingResult).toBeNull();
    expect(document.activeElement).toBe(trigger);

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

    const buttons = element.querySelectorAll<HTMLButtonElement>('[role="dialog"] button');
    buttons[1].click();
    expect(await confirmPromise).toBe(true);

    service.clearAll();
    fixture.detectChanges();
    expect(element.querySelector('[role="dialog"]')).toBeNull();
    expect(element.querySelector('.toast')).toBeNull();
    expect(element.querySelector('.tooltip')).toBeNull();
    expect(element.querySelector('.loading-overlay')).toBeNull();
  });
});
