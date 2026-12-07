import { describe, expect, it, vi } from 'vitest';
import { signal } from '@angular/core';
import { BattlePage } from './battle.page';

/** 用頁面原型呼叫實際的 togglePause／resume／openOptions／closeOptions，省略 DOM、場景與模擬器。 */
function makePage() {
  const phase = signal('running');
  const showOptions = signal(false);
  const calls: string[] = [];
  const page = BattlePage.prototype as unknown as {
    simulator: { setPaused: (paused: boolean) => { phase: string } };
    state: { phase: string; summary: boolean } | null;
    story: { dialogue: boolean } | undefined;
    phase: ReturnType<typeof signal<string>>;
    showOptions: ReturnType<typeof signal<boolean>>;
    input: { detach: () => void; attach: () => void };
    hasActiveDropReveal: () => boolean;
    togglePause(): void;
    resume(): void;
    touchPause(): void;
    openOptions(): void;
    closeOptions(): void;
  };
  const simulator = {
    setPaused: (paused: boolean) => {
      calls.push(`setPaused:${paused}`);
      return { phase: paused ? 'paused' : 'running' };
    },
  };
  const input = {
    detach: () => calls.push('detach'),
    attach: () => calls.push('attach'),
  };
  page.simulator = simulator;
  page.state = { phase: 'running', summary: false };
  page.story = undefined;
  page.phase = phase;
  page.showOptions = showOptions;
  page.input = input;
  page.hasActiveDropReveal = () => false;
  return { page, phase, showOptions, calls };
}

describe('戰鬥頁暫停選單', () => {
  it('Escape 暫停（togglePause）：running → paused，並同步 phase signal', () => {
    const { page, phase } = makePage();
    page.togglePause();
    expect(page.state!.phase).toBe('paused');
    expect(phase()).toBe('paused');
  });

  it('觸控／按鈕恢復（resume）：paused → running', () => {
    const { page, phase } = makePage();
    page.state = { phase: 'paused', summary: false };
    page.resume();
    expect(page.state!.phase).toBe('running');
    expect(phase()).toBe('running');
  });

  it('觸控暫停鈕（touchPause）：running → paused', () => {
    const { page, phase } = makePage();
    page.touchPause();
    expect(page.state!.phase).toBe('paused');
    expect(phase()).toBe('paused');
  });

  it('由暫停選單開啟系統設定再關閉，仍保持暫停直到按繼續', () => {
    const { page, phase, showOptions, calls } = makePage();
    page.togglePause();
    expect(page.state!.phase).toBe('paused');

    page.openOptions();
    expect(showOptions()).toBe(true);
    expect(calls).toContain('detach');

    page.closeOptions();
    expect(showOptions()).toBe(false);
    expect(calls).toContain('attach');
    // 關閉選項後仍未恢復（phase 仍為 paused），直到 resume。
    expect(page.state!.phase).toBe('paused');
    expect(phase()).toBe('paused');

    page.resume();
    expect(page.state!.phase).toBe('running');
    expect(phase()).toBe('running');
  });

  it('故事對話或結算時 togglePause 不作用', () => {
    const { page } = makePage();
    page.story = { dialogue: true };
    page.togglePause();
    expect(page.state!.phase).toBe('running');

    page.story = undefined;
    page.state = { phase: 'running', summary: true };
    page.togglePause();
    expect(page.state!.phase).toBe('running');
  });
});
