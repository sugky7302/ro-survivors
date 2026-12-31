import { computed, ChangeDetectionStrategy, Component, DestroyRef, NgZone, afterNextRender, inject, input, output, signal } from '@angular/core';
import type { BattleState } from '@game';
import { resolveAssetUrl } from '@web/adapters/assets';
import type { BattleScene } from '@web/adapters/battle';
import { TranslatePipe } from '@web/adapters/locale';
import { RoButtonDirective, RoItemIconDirective } from '@web/ui/controls';
import type { RoomChoice, RoomExpedition } from '../model/room-expedition';

/** 一張展台的顯示資料。付款時仍交由遠征驗證原選項與餘額。 */
export interface MarketProduct {
  readonly choice: RoomChoice;
  readonly icon: string;
  readonly name: string;
  readonly description: string;
  readonly appliesToKeys?: readonly string[];
}

/** 房間物件以世界平面座標定位，投影結果採用 CSS 像素。 */
interface Point {
  readonly x: number;
  readonly y: number;
}

/** 商店相機固定，只在換房與視窗尺寸改變時重排展台。 */
interface MarketView {
  readonly scale: number;
  readonly merchant: Point;
  readonly smith: Point;
  readonly target: Point;
  readonly goods: readonly Point[];
}

/** 商品標價直接跟隨展台。停留或點一下查看內容，另按購買才會付款。 */
@Component({
  selector: 'app-room-market',
  imports: [TranslatePipe, RoItemIconDirective, RoButtonDirective],
  templateUrl: './room-market.component.html',
  styleUrl: './room-market.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(keydown.escape)': 'hide($event)' },
})
export class RoomMarketComponent {
  readonly run = input.required<RoomExpedition>();
  readonly room = input.required<NonNullable<BattleState['roomCombat']>>();
  readonly scene = input.required<BattleScene | null | undefined>();
  readonly products = input.required<readonly MarketProduct[]>();
  readonly action = output<'smith' | 'dummy' | 'reset'>();
  readonly buy = output<RoomChoice>();
  protected readonly selected = signal<number | null>(null);
  protected readonly view = signal<MarketView | null>(null);
  protected readonly spriteScale = computed(() => Math.max(.53, Math.min(1.25, (this.view()?.scale ?? 1) * .85)));
  protected readonly vendor = 'url("' + resolveAssetUrl('sprites/npc_vendor.png') + '")';
  protected readonly smith = 'url("' + resolveAssetUrl('sprites/npc_smith.png') + '")';

  /** 等候首次相機就緒。以投影的左右端點計算真實縮放，避免小螢幕套用血條最小倍率。 */
  constructor() {
    const zone = inject(NgZone);
    const destroy = inject(DestroyRef);
    afterNextRender(() => zone.runOutsideAngular(() => {
      let frame: number;
      /** 以原點的投影判斷是否需要重新放置人物與商品。 */
      const align = () => {
        const scene = this.scene();
        const room = this.room();
        const shop = room.shop;
        if (scene && shop) {
          const x = room.centerX, y = room.centerY;
          const l = scene.projectPlayerFeet(x - 256, y), r = scene.projectPlayerFeet(x + 256, y);
          const npc = scene.projectPlayerFeet(shop.merchant.x, shop.merchant.y);
          if (l && r && npc && r.x > l.x) {
            const scale = (r.x - l.x) / 512;
            const previous = this.view();
            if (scale !== previous?.scale || previous.merchant.x !== npc.x || previous.merchant.y !== npc.y) {
              const smith = scene.projectPlayerFeet(shop.smith.x, shop.smith.y);
              const target = scene.projectPlayerFeet(shop.dummy.x, shop.dummy.y);
              const step = room.layout.tileSize;
              const goods = [[-2,-1],[0,-1],[2,-1],[-1,1],[1,1]].flatMap(([u,v]) => {
                const base = scene.projectPlayerFeet(x + u * step, y + v * step);
                return base ? [{ x: base.x, y: base.y - 35 * scale }] : [];
              });
              if (smith && target && goods.length === 5) this.view.set({ scale, merchant: npc, smith, target, goods });
            }
          }
        }
        frame = requestAnimationFrame(align);
      };
      align();
      destroy.onDestroy(() => cancelAnimationFrame(frame));
    }));
  }

  /** 滑鼠移到商品即預覽。手指直接點選，滑過和捲動不觸發購買。 */
  protected preview(event: PointerEvent, index: number): void {
    if (event.pointerType === 'mouse') this.selected.set(index);
  }

  /** 先收起商品說明，避免 Escape 同時暫停戰鬥。 */
  protected hide(event: Event): void {
    if (this.selected() === null) return;
    event.preventDefault();
    event.stopPropagation();
    this.selected.set(null);
  }
}
