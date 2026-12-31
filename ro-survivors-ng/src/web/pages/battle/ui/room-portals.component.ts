import {
  ChangeDetectionStrategy, Component, DestroyRef, NgZone, afterNextRender, computed, inject, input, output, signal,
} from '@angular/core';
import type { BattleState } from '@game';
import { resolveAssetUrl } from '@web/adapters/assets';
import type { BattleScene } from '@web/adapters/battle';
import { TranslatePipe } from '@web/adapters/locale';
import type { RoomExpedition } from '../model/room-expedition';
import { projectPortals, type PortalAnchor } from '../model/room-portals';
import { roomTextKey, type RouteReward } from '../model/room-route';

/** 清房時將可操作的獎勵圖示貼在北牆傳送門。選路或離開場景時同步終止投影。 */
@Component({
  selector: 'app-room-portals',
  imports: [TranslatePipe],
  templateUrl: './room-portals.component.html',
  styleUrl: './room-portals.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RoomPortalsComponent {
  readonly run = input.required<RoomExpedition>();
  protected readonly roomTextKey = roomTextKey;
  readonly room = input.required<NonNullable<BattleState['roomCombat']>>();
  readonly scene = input.required<BattleScene | null | undefined>();
  readonly icons = input.required<Record<RouteReward | 'shop' | 'chest', string>>();
  readonly approach = output<number>();
  protected readonly chestIcon = resolveAssetUrl('sprites/chest_silver.png');
  protected readonly chest = signal<PortalAnchor | null>(null);
  protected readonly anchors = signal<readonly PortalAnchor[]>([]);
  protected readonly spacing = computed(() => {
    const points = this.anchors();
    return Math.max(44, Math.min(148, ...points.slice(1).map((point, i) => point.x - points[i].x - 4)));
  });

  /** 隨角色和鏡頭移動，將下一房的預告和當房寶箱投影到實際地板。 */
  constructor() {
    const zone = inject(NgZone);
    const destroy = inject(DestroyRef);
    afterNextRender(() => zone.runOutsideAngular(() => {
      let frame: number;
      /** 只在投影實際變動時更新樣板，門的位置不會受玩家開關技能軌道影響。 */
      const align = () => {
        const scene = this.scene();
        const next = scene ? projectPortals(this.room(), (x, y) => scene.projectPlayerFeet(x, y)) : [];
        const trip = this.run();
        const marker = trip.chestVisible() && scene ? scene.projectPlayerFeet(trip.chest.x, trip.chest.y) : null;
        const scale = next[0]?.scale ?? marker?.scale ?? 1;
        const priorChest = this.chest();
        if (marker && (marker.x !== priorChest?.x || marker.y - 8 * scale !== priorChest.y || scale !== priorChest.scale)) {
          this.chest.set({ x: marker.x, y: marker.y - 8 * scale, scale });
        } else if (!marker && priorChest) this.chest.set(null);
        const previous = this.anchors();
        if (previous.length !== next.length || next.some((p, i) =>
          p.x !== previous[i].x || p.y !== previous[i].y || p.scale !== previous[i].scale)) {
          this.anchors.set(next);
        }
        frame = requestAnimationFrame(align);
      };
      align();
      destroy.onDestroy(() => cancelAnimationFrame(frame));
    }));
  }
}
