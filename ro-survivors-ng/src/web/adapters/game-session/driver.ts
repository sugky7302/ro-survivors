import type { InputRouter } from '../input';
import { GameLoop } from './game-loop';
import type { GameLoopOptions } from './types';

/** 單局只建立一條排程。離場時先撤銷瀏覽器事件，再停止步進並拆除輸入。 */
export class GameSessionDriver {
  private readonly lifetime = new AbortController();
  private loop?: GameLoop;
  private input?: Pick<InputRouter, 'attach' | 'detach'>;
  private enabled = true;
  private mounted = false;

  /** 載入與頁面監聽共用的取消訊號。下一局須建立新實例。 */
  get signal(): AbortSignal { return this.lifetime.signal; }

  /** 載入開始前註冊一次檢查點與分頁通知。重複掛載或已離場時回傳 false。 */
  mount(document: Document, checkpoint: () => void, visibility: () => void): boolean {
    if (this.signal.aborted || this.mounted) return false;
    this.mounted = true;
    const options = { signal: this.signal };
    document.defaultView?.addEventListener('pagehide', checkpoint, options);
    document.addEventListener('visibilitychange', visibility, options);
    return true;
  }

  /** 資源就緒後在 Angular 外啟動。舊局晚到的完成通知不能重建排程。 */
  start(input: Pick<InputRouter, 'attach' | 'detach'>, options: GameLoopOptions, fps: number): void {
    if (!this.mounted || this.signal.aborted || this.loop) return;
    this.input = input;
    this.loop = new GameLoop(options);
    this.setFpsLimit(fps);
    if (this.enabled) input.attach();
    else input.detach();
    this.loop.start();
  }

  /** 只有選單交還焦點後才重新接收裝置輸入。 */
  setInputEnabled(enabled: boolean): void {
    if (this.signal.aborted || this.enabled === enabled) return;
    this.enabled = enabled;
    if (enabled) this.input?.attach();
    else this.input?.detach();
  }

  /** 更新呈現上限，固定步頻率保持不變。 */
  setFpsLimit(fps: number): void { this.loop?.setFpsLimit(fps); }

  /** 永久停止本局。重複呼叫不影響後來掛載的場次。 */
  dispose(): void {
    if (this.signal.aborted) return;
    this.lifetime.abort();
    this.loop?.stop();
    this.loop = undefined;
    this.input?.detach();
    this.input = undefined;
  }
}
