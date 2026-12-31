import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { resolveAssetUrl } from '@web/adapters/assets';
import { TranslatePipe } from '@web/adapters/locale';
import { RoButtonDirective, RoItemIconDirective } from '@web/ui/controls';
import type { RoomSmith } from '../model/room-smith';

/** 顯示本趟可加工的戰利品與目前報價。交易由遠征持有，關閉面板不寫入城鎮倉庫。 */
@Component({
  selector: 'app-room-smith',
  imports: [TranslatePipe, RoButtonDirective, RoItemIconDirective],
  templateUrl: './room-smith.component.html',
  styleUrl: './room-smith.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RoomSmithComponent {
  readonly smith = input.required<RoomSmith>();

  /** 道具與礦石共用遊戲的物品圖來源，並由圖示指令提供高清版本。 */
  protected icon(itemId: number): string {
    return resolveAssetUrl(`items/${itemId}.png`);
  }
}
