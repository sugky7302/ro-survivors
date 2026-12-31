import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { TranslatePipe } from '@web/adapters/locale';
import { RoButtonDirective, RoWindowComponent } from '@web/ui/controls';
import type { RoomExpedition } from '../model/room-expedition';
import { roomTextKey, type RouteNode, type RouteReward } from '../model/room-route';

/** 已探索的地形會記住座標。兩種長寬各保留可讀間距，轉向不會改變連線或獎勵。 */
const portrait = [[13,84],[16,59],[51,69],[37,86],[13,34],[41,47],[84,64],[71,83],[31,15],[56,27],[85,40],[66,50],[83,11]] as const;
const landscape = [[8,71],[22,35],[33,67],[20,83],[37,16],[47,43],[57,74],[40,87],[62,16],[76,43],[86,73],[68,60],[91,17]] as const;

/** 使用樓層的固定種子擺放節點。擾動上限低於相鄰圖示的觸控間距。 */
function chartPoint(id: number, seed: number, wide: boolean) {
  const [x, y] = (wide ? landscape : portrait)[id - 1];
  const phase = 6.283185 * seed;
  return { x: x + 2.3 * Math.sin(phase * 7 + id * 8.3), y: y + 2.1 * Math.cos(phase * 9 + id * 5.8) };
}

/** 依實際的門和走訪紀錄繪製地圖。只有當前房間的相鄰門可交給戰鬥尋路。 */
@Component({
  selector: 'app-room-route-map',
  imports: [TranslatePipe, RoButtonDirective, RoWindowComponent],
  templateUrl: './room-route-map.component.html',
  styleUrl: './room-route-map.component.css',
  host: { '(window:resize)': 'resize()' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RoomRouteMapComponent {
  readonly run = input.required<RoomExpedition>();
  readonly icons = input.required<Record<RouteReward | 'shop' | 'chest', string>>();
  readonly portrait = input<string>();
  readonly approach = output<number>();
  protected readonly legend = ['skill', 'shop', 'boost', 'material'] as const;
  protected readonly titleKey = roomTextKey;
  protected readonly selected = signal<number | null>(null);
  protected readonly wide = signal(window.innerWidth > window.innerHeight);
  protected readonly king = computed(() => this.run().area() ? 'battle.rooms.moon' : 'battle.rooms.poring');
  protected readonly nodes = computed(() => {
    const run = this.run();
    const path = run.pathHistory();
    const current = path.at(-1)!;
    const pursuit = path[path.length - 1 - run.distance()];
    const known = new Set(path.flatMap(id => run.knownDoors(id).map(door => door.id)));
    return run.nodes().map(node => {
      const index = run.doors().findIndex(door => door.id === node.id);
      const position = chartPoint(node.id, run.routeSeed(), this.wide());
      const state = node.id === current ? 'current' : path.includes(node.id) ? 'visited'
        : index >= 0 ? 'available' : node.boss ? 'boss' : known.has(node.id) ? 'known' : 'fog';
      const title = roomTextKey(node.reward) ?? this.king();
      const icon = this.legend.find(key => node.reward === key);
      return { ...node, ...position, index, state, title, icon, pursuit: node.id === pursuit && !node.boss };
    });
  });
  protected readonly preview = computed(() => {
    const available = this.nodes().filter(node => node.index >= 0);
    return available.find(node => node.id === this.selected()) ?? available[0];
  });
  protected readonly edges = computed(() => {
    const run = this.run();
    const path = run.pathHistory();
    const nodes = this.nodes();
    return path.flatMap((id, i) => {
      const from = nodes.find(node => node.id === id)!;
      return run.knownDoors(id).map(target => {
        const to = nodes.find(node => node.id === target.id)!;
        const bend = Math.sin((id + target.id * 5) * 1.7 + run.routeSeed() * 9) * 5;
        const x = (from.x + to.x) / 2 + bend;
        const y = (from.y + to.y) / 2 - bend * .65;
        const state = path[i + 1] === to.id ? 'visited' : i === path.length - 1 ? 'available' : 'known';
        return { from, to, state, d: `M${from.x} ${from.y} Q${x} ${y} ${to.x} ${to.y}` };
      });
    }).sort((a,b) => Number(b.state === 'known') - Number(a.state === 'known'));
  });

  /** 尺寸變化只調整構圖，不重擲路線。 */
  protected resize(): void {
    this.wide.set(window.innerWidth > window.innerHeight);
  }

  /** 顯示已知代價或目前無法前進的原因，尚未探索的房間不揭露內容。 */
  protected hint(node: RouteNode): string {
    const run = this.run();
    if (run.screen() !== 'doors') return 'battle.rooms.mapHint';
    if (!run.exitReady()) return 'battle.rooms.approach';
    if (node.boss) return 'battle.rooms.nextBoss';
    if (node.lane === 2 && run.distance() === 1) return 'battle.rooms.mapAmbush';
    return node.lane === 2 ? 'battle.rooms.detour' : 'battle.rooms.' + node.reward + 'Hint';
  }
}
