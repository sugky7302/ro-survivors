import { afterNextRender, ChangeDetectionStrategy, Component, DestroyRef, effect, ElementRef, inject, Injector, input, output, signal, viewChild } from '@angular/core';
import { CHAT_CHANNELS, ChatChannel, ChatLog, COMBAT_CATEGORIES, type ChatMessage } from '@web/adapters/chat-log';
import { PlayerPreferencesRepository } from '@web/adapters/player-settings';
import { CHEAT_USAGE, parseCheatCommand } from '@game/stages';
import { type BattleDebugCommand as CheatCommand } from '@game';
import { AutoBackupService, AutoBackupStatus } from '@web/adapters/auto-backup';
import { APP_BUILD_INFO, formatAppVersion } from '@web/ui/controls';
import { formatCompactNumber } from '@web/shared/number-format';
import { TranslatePipe, TranslateService, type TranslationArgs } from '@web/adapters/locale';

/** 共用的本機聊天面板。頁面負責將已驗證的命令交給目前戰鬥。 */
@Component({
  selector: 'ro-chat-log',
  imports: [TranslatePipe],
  templateUrl: './chat-log.component.html',
  styleUrl: './chat-log.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'data-chat-panel': '', '[class.embedded]': 'embedded()' },
})
export class ChatLogComponent {
  protected readonly log = inject(ChatLog);
  private readonly preferences = inject(PlayerPreferencesRepository);
  private readonly injector = inject(Injector);
  private readonly composer = viewChild<ElementRef<HTMLInputElement>>('composer');
  private readonly scroll = viewChild<ElementRef<HTMLElement>>('scroll');
  protected readonly media = globalThis.matchMedia?.('(max-width: 720px), (pointer: coarse)');
  protected readonly mobile = signal(Boolean(this.media?.matches));
  protected readonly categories = COMBAT_CATEGORIES;
  protected readonly tabs = CHAT_CHANNELS;
  protected readonly filterOpen = signal(false);
  protected readonly text = signal('');
  /** 是否在輸入狀態：只有這時聊天框完全不透明、輸入框可用。 */
  protected readonly typing = signal(false);
  /** 拖曳調整大小時的起始資料。 */
  private resizeStart: { readonly x: number; readonly y: number; readonly w: number; readonly h: number } | null = null;
  /** 拖曳中（用來暫時關閉 transition，避免畫面跟不滑鼠）。 */
  protected readonly resizing = signal(false);
  private readonly history: string[] = [];
  private historyIndex = 0;
  private draft = '';
  private followsNewest = true;
  readonly command = output<CheatCommand>();
  readonly composerFocus = output<void>();
  /** 戰鬥抽屜負責開關，聊天保留頻道、篩選及輸入。 */
  readonly embedded = input(false);
  /** 保留對話紀錄與輸入草稿，抽屜關閉時卸載可見內容。 */
  readonly open = input(true);

  /** 記住裝置的初始收合方式。 */
  constructor() {
    const translate = inject(TranslateService);
    void translate.preloadDomains(['chat']);
    const version = formatAppVersion(inject(APP_BUILD_INFO));
    this.log.systemOnce(version, 'chat.system.version', { version });
    const backup = inject(AutoBackupService);
    effect(() => {
      const view = backup.view();
      if (view.lastBackupAt) this.log.systemOnce(`backup/${view.lastBackupAt}`, 'chat.system.backupOk');
      if (view.status === AutoBackupStatus.Failed) this.log.systemOnce(`backup/error/${view.lastError}/${view.lastBackupAt}`, 'chat.system.backupFailed');
    });
    this.log.setMobile(this.mobile());
    const listener = (event: MediaQueryListEvent) => {
      this.mobile.set(event.matches);
      this.log.setMobile(event.matches);
    };
    this.media?.addEventListener('change', listener);
    effect(() => {
      if (!this.open()) {
        this.typing.set(false);
        return;
      }
      this.log.linesForTab();
      if (this.followsNewest) afterNextRender(() => this.scrollToEnd(), { injector: this.injector });
    });
    inject(DestroyRef).onDestroy(() => this.media?.removeEventListener('change', listener));
  }

  /** 戰鬥數值在顯示時格式化，讓已記錄的訊息隨設定更新。 */
  protected messageArgs(message: ChatMessage): TranslationArgs | undefined {
    const { args, category } = message;
    const amount = args?.['amount'];
    if (!category || typeof amount !== 'number') return args;
    return { ...args, amount: formatCompactNumber(amount, this.preferences.preferences().numberDisplay) };
  }

  /** 回傳目前裝置上實際套用的收合狀態。 */
  protected collapsed(): boolean { return !this.embedded() && (this.log.preferences().collapsed ?? this.mobile()); }

  /**
   * 由頁面的 Enter 快捷鍵呼叫：展開聊天框並進入輸入狀態（輸入框可用、聊天框不透明）。
   * 已經在輸入狀態時不做事（Enter 由輸入框自己處理送出）。
   */
  focusComposer(): void {
    if (this.typing() && !this.collapsed()) return;
    if (this.collapsed()) this.log.collapse(false);
    this.typing.set(true);
    afterNextRender(() => this.composer()?.nativeElement.focus(), { injector: this.injector });
  }

  /** 離開輸入狀態並交還鍵盤。由滑鼠送出時，焦點也可能在送出按鈕上。 */
  endTyping(): void {
    this.typing.set(false);
    const composer = this.composer()?.nativeElement;
    const focused = composer?.ownerDocument.activeElement;
    if (focused instanceof HTMLElement && composer?.form?.contains(focused)) focused.blur();
  }

  /**
   * 拖曳右上角握把調整大小：往上拖變高、往左拖變寬。
   * 只在 pointerup 後保留結果（拖曳中直接更新訊號，捲動區不會重算列表）。
   */
  protected startResize(event: PointerEvent): void {
    event.preventDefault();
    event.stopPropagation();
    const target = event.currentTarget as HTMLElement;
    target.setPointerCapture?.(event.pointerId);
    this.resizeStart = { x: event.clientX, y: event.clientY, w: this.log.viewWidth(), h: this.log.viewHeight() };
    this.resizing.set(true);
    const move = (moveEvent: PointerEvent) => {
      const start = this.resizeStart;
      if (!start) return;
      this.log.resizeTo(start.w - (moveEvent.clientX - start.x), start.h - (moveEvent.clientY - start.y));
    };
    const up = () => {
      this.resizeStart = null;
      this.resizing.set(false);
      target.removeEventListener('pointermove', move);
      target.removeEventListener('pointerup', up);
      target.removeEventListener('pointercancel', up);
    };
    target.addEventListener('pointermove', move);
    target.addEventListener('pointerup', up);
    target.addEventListener('pointercancel', up);
  }

  /** 切換分頁並移到最新一筆。 */
  protected select(tab: ChatChannel): void {
    this.log.select(tab);
    this.followsNewest = true;
    afterNextRender(() => this.scrollToEnd(), { injector: this.injector });
  }

  /** 支援無 focusgroup 的瀏覽器，讓方向鍵與首末鍵移動選取。 */
  protected tabKey(event: KeyboardEvent, tab: ChatChannel): void {
    const index = this.tabs.indexOf(tab);
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? this.tabs.length - 1
      : event.key === 'ArrowLeft' ? (index + this.tabs.length - 1) % this.tabs.length
      : event.key === 'ArrowRight' ? (index + 1) % this.tabs.length : -1;
    if (next < 0) return;
    event.preventDefault();
    event.stopPropagation();
    this.select(this.tabs[next]!);
    const list = (event.target as HTMLElement).closest('[role=tablist]');
    (list?.querySelectorAll<HTMLButtonElement>('button')[next])?.focus();
  }

  /** 輸入法組字時保留原生 Enter 行為。Esc 先讓輸入框失焦。 */
  protected composerKey(event: KeyboardEvent): void {
    event.stopPropagation();
    if (event.isComposing) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      this.endTyping();
    } else if (event.key === 'Tab' && !event.shiftKey && /^\/[a-z]*$/i.test(this.text())) {
      const matches = Object.keys(CHEAT_USAGE).filter(key => `/${key}`.startsWith(this.text().toLowerCase()));
      if (matches.length === 1 && this.text() !== `/${matches[0]}`) {
        event.preventDefault();
        this.text.set(`/${matches[0]} `);
      } else if (matches.length > 1) {
        event.preventDefault();
        this.log.system('chat.command.suggestions', { list: matches.map(name => `/${name}`).join(', ') });
        this.select(ChatChannel.System);
      }
    } else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      if (!this.history.length) return;
      event.preventDefault();
      if (this.historyIndex === this.history.length) this.draft = this.text();
      const offset = event.key === 'ArrowUp' ? -1 : 1;
      this.historyIndex = Math.max(0, Math.min(this.history.length, this.historyIndex + offset));
      this.text.set(this.history[this.historyIndex] ?? this.draft);
    }
  }

  /** 送出時先交還鍵盤。一般訊息和命令結果分別進入對應頻道。 */
  protected submit(event: SubmitEvent): void {
    event.preventDefault();
    const value = this.text().trim();
    this.endTyping();
    if (!value) return;
    this.text.set('');
    const composer = this.composer()?.nativeElement;
    if (composer) composer.value = '';
    this.draft = '';
    if (!value.startsWith('/')) {
      this.log.general(value);
      if (this.log.selected() !== ChatChannel.All) this.select(ChatChannel.General);
      return;
    }
    if (this.history.at(-1) !== value) this.history.push(value);
    if (this.history.length > 50) this.history.shift();
    this.historyIndex = this.history.length;
    this.select(ChatChannel.System);
    const result = parseCheatCommand(value, this.preferences.preferences().cheatsEnabled);
    switch (result.kind) {
      case 'command': this.command.emit(result.command); break;
      case 'help':
        this.log.system('chat.command.helpIntro');
        for (const name of Object.keys(CHEAT_USAGE)) this.log.system(`chat.help.${name}`, { usage: CHEAT_USAGE[name as keyof typeof CHEAT_USAGE] });
        break;
      case 'disabled': this.log.system('chat.command.disabled'); break;
      case 'unknown': this.log.system('chat.command.unknown', { name: result.name }); break;
      case 'usage': this.log.system('chat.command.usage', { usage: result.usage }); break;
    }
  }

  /** 使用者往上捲動時保留閱讀位置。 */
  protected onScroll(): void {
    const element = this.scroll()?.nativeElement;
    if (element) this.followsNewest = element.scrollHeight - element.scrollTop - element.clientHeight < 56;
  }

  /** 將目前分頁捲至最新一筆。 */
  private scrollToEnd(): void {
    const element = this.scroll()?.nativeElement;
    if (element) element.scrollTop = element.scrollHeight;
  }
}
