import {
  ChangeDetectionStrategy, Component, DestroyRef, ElementRef, afterRenderEffect, computed, inject, input, linkedSignal,
  output, signal, untracked, viewChild,
} from '@angular/core';
import type { WorldEntry } from '@game/stages';
import { AssetManifestService, resolveManifestMapUrl, resolveStageBannerUrl } from '@web/adapters/assets';
import { TranslatePipe } from '@web/adapters/locale';
import { stageTranslationKey } from '@web/ui/stage';
import { WorldNavigation, entryStateKey, type Destination, type Landmark, type MapView } from '../model/world-navigation';

/** 用靜態底圖和選取的小地圖導覽，不建立戰場或載入場景資料。 */
@Component({
  selector: 'ro-world-map',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe],
  templateUrl: './world-map.component.html',
  styleUrl: './world-map.component.css',
})
export class WorldMapComponent {
  readonly places = input.required<readonly Landmark[]>();
  readonly current = input.required<Destination>();
  readonly characterId = input.required<string>();
  /** 已追蹤冒險目標的入口及其簡短進度，例如「★ 45/200」。 */
  readonly badges = input<ReadonlyMap<string, string>>(new Map());
  readonly chosen = output<Destination>();
  private readonly assets = inject(AssetManifestService);
  private readonly navigation = inject(WorldNavigation);
  private readonly viewport = viewChild.required<ElementRef<HTMLElement>>('viewport');
  private readonly key = computed(() => this.characterId() + '/' + this.current().entry.worldId);
  private readonly hovered = signal<Destination | null>(null);
  private drag?: { id: number; x: number; y: number; left: number; top: number };
  private moved = false;
  private pending?: MapView;
  protected readonly zoom = linkedSignal(() => this.navigation.views.get(this.key())?.zoom ?? 1);
  readonly closedLabel = input<string>();

  /** 房間地圖可區分尚未開放的地點與已關閉的劇情。 */
  protected stateKey(status: Destination['status']): string {
    return status.closed ? this.closedLabel() ?? entryStateKey(status) : entryStateKey(status);
  }
  protected readonly stageText = stageTranslationKey;
  protected readonly legendRows = computed(() => Math.ceil(this.places().length / 2));
  protected readonly preview = computed(() => this.hovered() ?? this.current());
  protected readonly art = computed(() => this.current().entry.worldId === 'international'
    ? resolveStageBannerUrl('louyang', this.assets.base()) : 'world/midgard.jpg');
  protected readonly thumbnail = computed(() => {
    const manifest = this.assets.manifest();
    if (!manifest) return null;
    const path = resolveManifestMapUrl(manifest, this.preview().entry.mapId, this.assets.base());
    return path?.replace(/map\.json$/, 'minimap.png');
  });

  /** 切換世界或重新開啟視窗後，等底圖尺寸更新再還原中心點。 */
  constructor() {
    let previousKey: string | undefined;
    let location: string | undefined;
    afterRenderEffect(() => {
      const key = this.key();
      const entry = this.current().entry;
      this.zoom();
      const saved = this.navigation.views.get(key);
      const changedWorld = key !== previousKey;
      untracked(() => {
        if (changedWorld || location !== entry.locationId) this.hovered.set(null);
        if (changedWorld && saved?.location === entry.locationId) this.position(saved);
        else if (this.pending && !changedWorld) this.position(this.pending);
        else if (changedWorld || location !== entry.locationId) {
          this.ensureVisible();
          this.remember();
        }
        this.pending = undefined;
        previousKey = key;
        location = entry.locationId;
      });
    });
    if (typeof ResizeObserver !== 'undefined') {
      // 首次通知只回報現有尺寸，不能蓋掉剛還原的平移位置。
      let initialized = false;
      const observer = new ResizeObserver(() => {
        if (initialized) this.ensureVisible();
        initialized = true;
      });
      afterRenderEffect(() => observer.observe(this.viewport().nativeElement));
      inject(DestroyRef).onDestroy(() => observer.disconnect());
    }
  }

  /** 從清單跳轉或改變視窗尺寸後，只在地標超出可視範圍時移動底圖。 */
  private ensureVisible(): void {
    const viewport = this.viewport().nativeElement;
    const pin = viewport.querySelector('.pin[aria-pressed="true"]')?.getBoundingClientRect();
    const box = viewport.getBoundingClientRect();
    if (pin && (pin.left < box.left || pin.right > box.right || pin.top < box.top || pin.bottom > box.bottom)) {
      this.locate();
    }
  }

  /** 只更換預覽。移出標記時回到已選取的目的地。 */
  protected peek(place: Destination | null): void {
    if (!this.drag) this.hovered.set(place);
  }

  /** 將目標移至可視範圍。靠近邊界時由瀏覽器限制捲動距離。 */
  locate(): void {
    const [x, y] = this.current().entry.position;
    this.position({ x, y });
  }

  /** 取得目前可視中心，避免縮放時跳回左上角。 */
  private center(): MapView {
    const el = this.viewport().nativeElement;
    return {
      location: this.current().entry.locationId,
      x: (el.scrollLeft + el.clientWidth / 2) / (el.scrollWidth || 1),
      y: (el.scrollTop + el.clientHeight / 2) / (el.scrollHeight || 1),
      zoom: this.zoom(),
    };
  }

  /** 只有可見的地圖可以覆寫上次的位置。 */
  protected remember(): void {
    if (this.viewport().nativeElement.clientWidth) this.navigation.views.set(this.key(), this.center());
  }

  /** 依底圖寬高換算捲動座標，立即記錄沒有觸發捲動事件的縮放。 */
  private position(view: Pick<MapView, 'x' | 'y'>): void {
    const el = this.viewport().nativeElement;
    el.scrollLeft = view.x * el.scrollWidth - el.clientWidth / 2;
    el.scrollTop = view.y * el.scrollHeight - el.clientHeight / 2;
    this.remember();
  }

  /** 分級縮放，保留足夠空間讓相鄰標記可獨立操作。 */
  protected scale(step: number): void {
    const zoom = Math.max(1, Math.min(3, this.zoom() + step));
    if (zoom === this.zoom()) return;
    this.pending = { ...this.center(), zoom };
    this.zoom.set(zoom);
  }

  /** 保留捲動容器原生方向鍵與 Tab 行為。 */
  protected shortcut(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key === '+' || event.key === '=') this.scale(0.5);
    else if (event.key === '-') this.scale(-0.5);
    else if (event.key === 'Home') this.locate();
    else return;
    event.preventDefault();
  }

  /** 觸控沿用原生捲動。滑鼠拖曳超過門檻後才捕捉指標，保留按鈕點擊。 */
  protected begin(event: PointerEvent): void {
    this.moved = false;
    if (event.pointerType === 'touch' || event.button !== 0) return;
    const el = this.viewport().nativeElement;
    this.drag = { id: event.pointerId, x: event.clientX, y: event.clientY, left: el.scrollLeft, top: el.scrollTop };
  }

  /** 拖曳時不選取途經的入口。 */
  protected pan(event: PointerEvent): void {
    const drag = this.drag;
    if (!drag || event.pointerId !== drag.id) return;
    if (!(event.buttons & 1)) return this.end();
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (!this.moved && Math.hypot(dx, dy) < 5) return;
    const el = this.viewport().nativeElement;
    if (!this.moved) el.setPointerCapture(event.pointerId);
    this.moved = true;
    this.hovered.set(null);
    const scale = el.getBoundingClientRect().width / el.offsetWidth;
    el.scrollLeft = drag.left - dx / scale;
    el.scrollTop = drag.top - dy / scale;
  }

  /** 結束或取消拖曳，不保留過期的指標座標。 */
  protected end(): void {
    this.drag = undefined;
  }

  /** 同址服務及巢穴以地名顯示，其他入口沿用關卡名稱。 */
  protected landmarkText(entry: WorldEntry): string {
    if (entry.locationId === 'plaza') return 'stage.world.plaza';
    if (entry.stageId === 'ant_nest') return 'stage.antNest.place';
    return this.stageText(entry.stageId);
  }

  /** 鍵盤啟用按鈕不受上次滑鼠拖曳影響。 */
  protected choose(event: MouseEvent, place: Destination): void {
    if (this.moved && event.detail) return;
    this.selectPlace(place);
  }

  /** 地圖標記與地標對照都切換到同一個入口。 */
  protected selectPlace(place: Destination): void {
    this.hovered.set(null);
    this.chosen.emit(place);
  }
}
