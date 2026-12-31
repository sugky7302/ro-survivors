import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { TranslatePipe } from '@web/adapters/locale';
import type { RoomExpedition } from '../model/room-expedition';
import { ROOM_ROUTES, ROUTE_LENGTH, type RouteReward } from '../model/room-route';

/** 將試玩路線投影成橫向或直向的地圖。只提供已清房且尚未選取的出口。 */
@Component({
  selector: 'app-room-route-map',
  standalone: true,
  imports: [TranslatePipe],
  templateUrl: './room-route-map.component.html',
  styleUrl: './room-route-map.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RoomRouteMapComponent {
  readonly run = input.required<RoomExpedition>();
  readonly icons = input.required<Record<RouteReward, string>>();
  readonly visitSide = output<void>();
  protected readonly nodes = computed(() => {
    const run = this.run();
    const route = run.route();
    const doors = run.doors();
    const pursuit = route[Math.max(0, route.length - run.distance() - 1)];
    return ROOM_ROUTES[run.area()].map(node => {
      const available = doors.some(door => door.id === node.id);
      const state = node.id === route.at(-1) ? 'current' : route.includes(node.id) ? 'visited'
        : available ? 'available' : node.boss ? 'boss' : 'fog';
      return {
        ...node, state, pursuit: pursuit === node.id && !node.boss,
        x: 7 + node.depth * 86 / (ROUTE_LENGTH - 1),
        y: 50 + node.lane * (Math.abs(node.lane) === 0.5 ? 40 : 31),
      };
    });
  });
  protected readonly edges = computed(() => {
    const route = this.run().route();
    const nodes = this.nodes();
    // 迷霧中只預告王房位置，不畫出未踏足的深層連線。
    return nodes.flatMap(to => {
      if (to.state === 'visited' && !to.depth) return [];
      const next = to.state === 'available';
      if (!next && to.state !== 'current' && to.state !== 'visited') return [];
      const from = nodes.find(node => node.id === route[to.depth - 1]);
      return from ? [{ from, to, state: next ? 'available' : 'visited' }] : [];
    });
  });
}
