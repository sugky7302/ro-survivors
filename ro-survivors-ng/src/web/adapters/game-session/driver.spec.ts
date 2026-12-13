import { expect, it, vi } from 'vitest';
import { GameSessionDriver } from './driver';

/** 使用可人工推進的單一影格，保留已取消的回呼以模擬換局後晚到的通知。 */
function harness() {
  const driver = new GameSessionDriver();
  const input = { attach: vi.fn(), detach: vi.fn() };
  const checkpoint = vi.fn();
  const visibility = vi.fn();
  const scheduled: FrameRequestCallback[] = [];
  const requestFrame = vi.fn((callback: FrameRequestCallback) => scheduled.push(callback));
  const cancelFrame = vi.fn();
  const onUpdate = vi.fn();
  const onRender = vi.fn();
  const options = { fixedStepMs: 10, requestFrame, cancelFrame, onUpdate, onRender };
  driver.mount(document, checkpoint, visibility);
  return { driver, input, checkpoint, visibility, scheduled, options };
}

it('重載時只有新場次收到檢查點、輸入和影格，重複啟動及離場不會增加監聽', () => {
  const old = harness();
  expect(old.driver.mount(document, old.checkpoint, old.visibility)).toBe(false);
  old.driver.start(old.input, old.options, 60);
  old.driver.start(old.input, old.options, 60);
  expect(old.scheduled).toHaveLength(1);
  old.driver.dispose();
  old.driver.dispose();
  expect(old.driver.signal.aborted).toBe(true);
  expect(old.options.cancelFrame).toHaveBeenCalledExactlyOnceWith(1);
  expect(old.input.detach).toHaveBeenCalledTimes(1);

  const next = harness();
  try {
    next.driver.setInputEnabled(false);
    next.driver.start(next.input, next.options, 60);
    expect(next.input.attach).not.toHaveBeenCalled();
    next.driver.setInputEnabled(true);
    expect(next.input.attach).toHaveBeenCalledTimes(1);
    old.scheduled[0](10);
    window.dispatchEvent(new Event('pagehide'));
    document.dispatchEvent(new Event('visibilitychange'));
    expect(old.checkpoint).not.toHaveBeenCalled();
    expect(old.visibility).not.toHaveBeenCalled();
    expect(old.options.onRender).not.toHaveBeenCalled();
    expect(next.checkpoint).toHaveBeenCalledTimes(1);
    expect(next.visibility).toHaveBeenCalledTimes(1);
  } finally {
    next.driver.dispose();
  }
});

it('載入中離場後不再安裝輸入與排程', () => {
  const { driver, input, options } = harness();
  driver.dispose();
  driver.start(input, options, 0);
  expect(input.attach).not.toHaveBeenCalled();
  expect(options.requestFrame).not.toHaveBeenCalled();
});

it('同一幀第一步觸發離場時，剩餘固定步及繪製一起取消', () => {
  const { driver, input, options, scheduled } = harness();
  options.onUpdate.mockImplementation(() => driver.dispose());
  driver.start(input, options, 0);
  scheduled[0](0);
  options.onRender.mockClear();
  scheduled[1](35);
  expect(options.onUpdate).toHaveBeenCalledTimes(1);
  expect(options.onRender).not.toHaveBeenCalled();
  expect(scheduled).toHaveLength(2);
});
