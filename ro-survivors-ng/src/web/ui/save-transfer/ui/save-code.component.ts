import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { encodeSaveCodes, SaveCodeFormat, type GameSave } from '@game';
import { TranslatePipe } from '@web/adapters/locale';
import { compressSave } from '@web/adapters/save-transfer';
import { RoButtonDirective } from '@web/ui/controls';

/** 顯示一份固定預覽的存檔碼。只在記憶體保存壓縮結果，切換分段不重讀進度。 */
@Component({
  selector: 'app-save-code',
  imports: [TranslatePipe, RoButtonDirective],
  templateUrl: './save-code.component.html',
  styleUrl: './save-code.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SaveCodeComponent {
  readonly save = input.required<GameSave>();
  protected readonly format = signal<SaveCodeFormat>(SaveCodeFormat.Base64);
  protected readonly formats = SaveCodeFormat;
  protected readonly limit = signal(0);
  protected readonly index = signal(0);
  protected readonly status = signal('character.save.compressing');
  protected readonly copying = signal(false);
  private readonly compressed = signal<Uint8Array | null>(null);
  protected readonly parts = computed(() => {
    const bytes = this.compressed();
    return bytes ? encodeSaveCodes(bytes, this.format(), this.limit()) : [];
  });

  /** 僅壓縮玩家已選擇的匯出版本。瀏覽器不支援壓縮時仍可回到 JSON 匯出。 */
  async ngOnInit(): Promise<void> {
    try {
      this.compressed.set(await compressSave(this.save()));
      this.status.set('');
    } catch {
      this.status.set('character.save.compressionFailed');
    }
  }

  /** 編碼或每段上限改變時從第一段開始。 */
  protected configure(dense: boolean, limit: string): void {
    this.format.set(dense ? SaveCodeFormat.Dense : SaveCodeFormat.Base64);
    this.limit.set(Number(limit));
    this.select(0);
  }

  /** 只允許切換到這份存檔碼已有的段落。 */
  protected select(index: number): void {
    if (index < 0 || index >= this.parts().length) return;
    this.index.set(index);
    this.status.set('');
  }

  /** 只在玩家按下按鈕後寫入剪貼簿。拒絕存取時保留選取範圍供手動複製。 */
  protected async copy(area: HTMLTextAreaElement): Promise<void> {
    if (this.copying()) return;
    this.copying.set(true);
    try {
      await navigator.clipboard.writeText(area.value);
      this.status.set('character.save.copied');
    } catch {
      area.focus();
      area.select();
      this.status.set('character.save.copyManually');
    } finally {
      this.copying.set(false);
    }
  }
}
