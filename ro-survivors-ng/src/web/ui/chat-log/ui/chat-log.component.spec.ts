import { TestBed } from '@angular/core/testing';
import { ChatChannel, ChatLog } from '@web/adapters/chat-log';
import { PlayerPreferencesRepository } from '@web/adapters/player-settings';
import { useLocaleFixtures } from '@web/adapters/locale/testing';
import { ChatLogComponent } from './chat-log.component';

import { describe, expect, it } from 'vitest';

/** 開啟聊天面板與測試床。呼叫端可透過實際 DOM 驗證輸入操作。 */
async function open() {
  await TestBed.configureTestingModule({ imports: [ChatLogComponent] }).compileComponents();
  const fixture = TestBed.createComponent(ChatLogComponent);
  fixture.detectChanges();
  const log = TestBed.inject(ChatLog);
  return { fixture, root: fixture.nativeElement as HTMLElement, log };
}

useLocaleFixtures();

describe('聊天視窗輸入狀態（使用者 2026-12-09）', () => {
  it('Enter 啟用輸入框並讓面板不透明；空字串 Enter 停用並回到透明', async () => {
    const { fixture, root, log } = await open();
    log.collapse(false);
    fixture.detectChanges();
    const input = root.querySelector<HTMLInputElement>('[data-chat-input]')!;
    expect(input.disabled).toBe(true);
    expect(root.querySelector('.chat-panel')!.classList.contains('typing')).toBe(false);

    // 未輸入狀態按 Enter：啟用＋取得焦點＋不透明。
    fixture.componentInstance.focusComposer();
    fixture.detectChanges();
    expect(input.disabled).toBe(false);
    expect(root.querySelector('.chat-panel')!.classList.contains('typing')).toBe(true);

    // 輸入狀態、空字串按 Enter：停用＋離開輸入狀態（透明），不會新增訊息。
    const before = log.linesForTab().length;
    root.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    fixture.detectChanges();
    expect(input.disabled).toBe(true);
    expect(root.querySelector('.chat-panel')!.classList.contains('typing')).toBe(false);
    expect(log.linesForTab()).toHaveLength(before);

    // 再按一次 Enter 重新啟用。
    fixture.componentInstance.focusComposer();
    fixture.detectChanges();
    expect(input.disabled).toBe(false);
  });

  it('送出一般訊息後關閉輸入，再啟用時可用 Esc 離開', async () => {
    const { fixture, root, log } = await open();
    log.collapse(false);
    log.select(ChatChannel.General);
    fixture.detectChanges();
    fixture.componentInstance.focusComposer();
    fixture.detectChanges();

    const input = root.querySelector<HTMLInputElement>('[data-chat-input]')!;
    input.value = 'hello';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    root.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    fixture.detectChanges();

    expect(log.linesForTab().some((line) => line.text === 'hello')).toBe(true);
    expect(input.disabled).toBe(true);
    expect(document.activeElement).not.toBe(input);
    await fixture.whenStable();
    fixture.componentInstance.focusComposer();
    fixture.detectChanges();
    expect(input.disabled).toBe(false);

    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();
    expect(root.querySelector('.chat-panel')!.classList.contains('typing')).toBe(false);
  });

  it('按下送出按鈕後，結束輸入可將鍵盤焦點交回遊戲', async () => {
    const { fixture, root } = await open();
    fixture.componentInstance.focusComposer();
    fixture.detectChanges();
    await fixture.whenStable();
    const input = root.querySelector<HTMLInputElement>('[data-chat-input]')!;
    const send = root.querySelector<HTMLButtonElement>('button[type=submit]')!;
    input.value = '/time 15:00';
    input.dispatchEvent(new Event('input'));
    TestBed.inject(PlayerPreferencesRepository).patch({ cheatsEnabled: true });
    const commands: string[] = [];
    fixture.componentInstance.command.subscribe(({ kind }) => commands.push(kind));
    send.focus();
    expect(document.activeElement).toBe(send);
    send.click();
    fixture.detectChanges();
    expect(input.disabled).toBe(true);
    expect(document.activeElement).not.toBe(send);
    expect(commands).toEqual(['time']);
  });

  it.each([
    ['/help', true, 'chat.command.helpIntro'],
    ['/missing', true, 'chat.command.unknown'],
    ['/crit nope', true, 'chat.command.usage'],
    ['/crit 100', false, 'chat.command.disabled'],
  ] as const)('送出 %s 後顯示結果並離開輸入', async (value, cheatsEnabled, resultKey) => {
    const { fixture, root, log } = await open();
    TestBed.inject(PlayerPreferencesRepository).patch({ cheatsEnabled });
    fixture.componentInstance.focusComposer();
    fixture.detectChanges();
    await fixture.whenStable();
    const input = root.querySelector<HTMLInputElement>('[data-chat-input]')!;
    expect(document.activeElement).toBe(input);
    input.value = value;
    input.dispatchEvent(new Event('input'));
    root.querySelector('form')!.requestSubmit();
    fixture.detectChanges();

    expect(log.linesForTab().some(({ key }) => key === resultKey)).toBe(true);
    expect(input.disabled).toBe(true);
    expect(input.value).toBe('');
    expect(document.activeElement).not.toBe(input);
  });

  it('離開輸入後以滑鼠送出保留的草稿，也交還送出按鈕的焦點', async () => {
    const { fixture, root, log } = await open();
    fixture.componentInstance.focusComposer();
    fixture.detectChanges();
    await fixture.whenStable();
    const input = root.querySelector<HTMLInputElement>('[data-chat-input]')!;
    input.value = 'draft';
    input.dispatchEvent(new Event('input'));
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();
    expect(input.disabled).toBe(true);

    const send = root.querySelector<HTMLButtonElement>('button[type=submit]')!;
    send.focus();
    send.click();
    fixture.detectChanges();
    expect(log.linesForTab().some(({ text }) => text === 'draft')).toBe(true);
    expect(document.activeElement).not.toBe(send);
  });

  it('聊天框預設 90% 透明，輸入狀態不透明（CSS 契約）', async () => {
    const { fixture, root, log } = await open();
    log.collapse(false);
    fixture.detectChanges();
    const host = getComputedStyle(root as HTMLElement);
    expect(host.opacity).toBe('0.1');
    fixture.componentInstance.focusComposer();
    fixture.detectChanges();
    const panel = root.querySelector('.chat-panel')!;
    expect(panel.classList.contains('typing')).toBe(true);
    // 不透明由 `:host(:has(.chat-panel.typing))` 控制，這裡確認選擇器存在於樣式表。
    const rules = Array.from(document.styleSheets).flatMap((sheet) => {
      try { return Array.from(sheet.cssRules, (rule) => rule.cssText); } catch { return []; }
    });
    expect(rules.some((rule) => rule.includes(':has(.chat-panel.typing)'))).toBe(true);
  });
});
