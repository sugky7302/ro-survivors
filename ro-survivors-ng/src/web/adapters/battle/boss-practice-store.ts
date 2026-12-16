import { Injectable, signal } from '@angular/core';
import type { BossPracticeCapture } from '@game/stages';

/** 保存最近一局的首領練習快照。只放記憶體，重新整理頁面即捨棄，不影響存檔。 */
@Injectable({ providedIn: 'root' })
export class BossPracticeStore {
  private readonly current = signal<BossPracticeCapture | null>(null);
  readonly capture = this.current.asReadonly();

  /** 收下新快照。同一局只會收到一次。 */
  save(capture: BossPracticeCapture): void {
    this.current.set(capture);
  }

  /** 開新局時清除上一局的快照。 */
  clear(): void {
    this.current.set(null);
  }
}
