import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import {
  OverlayService,
  applyTouchMode,
  applyUiScale,
  clampTooltipPosition,
} from '../index';

describe('ui-kit/overlay-state', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('將介面縮放夾限寫入根元素 --ui 並切換觸控樣式類別', () => {
    const root = document.createElement('div');
    expect(applyUiScale(1.25, root)).toBe(1.25);
    expect(root.style.getPropertyValue('--ui')).toBe('1.25');

    expect(applyUiScale(5, root)).toBe(2);
    expect(applyUiScale(0, root)).toBe(0);
    expect(root.style.getPropertyValue('--ui')).toBe('');

    applyTouchMode(true, root);
    expect(root.classList.contains('touch')).toBe(true);
    applyTouchMode(false, root);
    expect(root.classList.contains('touch')).toBe(false);
  });

  it('將 Tooltip 座標夾限於視窗範圍內', () => {
    const pos = clampTooltipPosition(1200, 700, 1280, 720, 260, 120, 12);
    expect(pos.left).toBe(1280 - 260 - 12);
    expect(pos.top).toBe(720 - 120 - 12);
  });

  it('Toast 到期後自動清除，clearAll 可一次清空全部暫態覆蓋層與計時器', () => {
    vi.useFakeTimers();
    TestBed.configureTestingModule({});
    const service = TestBed.inject(OverlayService);
    service.clearAll();

    service.showToast({ text: '獲得波利卡片', tone: 'r4', durationMs: 1000 });
    service.showTooltip({ text: '提示內容', x: 100, y: 100 });
    service.showLoading({ label: '載入中', progress: 0.5 });

    expect(service.toasts()).toHaveLength(1);
    expect(service.tooltip()?.text).toBe('提示內容');
    expect(service.loading()?.progress).toBe(0.5);

    vi.advanceTimersByTime(1000);
    expect(service.toasts()).toHaveLength(0);

    service.showToast({ text: '殘留訊息', durationMs: 5000 });
    service.clearAll();
    expect(service.toasts()).toHaveLength(0);
    expect(service.tooltip()).toBeNull();
    expect(service.loading()).toBeNull();
  });
});
