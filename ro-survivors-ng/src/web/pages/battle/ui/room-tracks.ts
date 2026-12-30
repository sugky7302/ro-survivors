import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, computed, inject, input, output, signal } from '@angular/core';
import { ACTIVE_SKILL_SPECS, skillPrimaryCount } from '@game/skills';
import type { BattleState, RoomTrackSkill } from '@game';
import { resolveManifestIconUrl, type AssetManifest } from '@web/adapters/assets';
import { TranslatePipe } from '@web/adapters/locale';
import { RoItemIconDirective } from '@web/ui/controls';
import {
  acceptsBoost, linkSource, previewMove, targetCard, type RoomCard, type RoomTrack, type RoomTracks,
} from '../model/room-tracks';

/** 保留起手的指標與卡片，預覽期間不改寫戰鬥中的技能配置。 */
interface Drag {
  pointer: number;
  uid: number;
  x: number;
  y: number;
  ready: boolean;
  moved: boolean;
  timer?: ReturnType<typeof setTimeout>;
  target?: [number, number];
}

/** 整理本局技能與強化。戰鬥持續推進，只有確認操作後才通知宿主重算施放設定。 */
@Component({
  selector: 'app-room-tracks',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, RoItemIconDirective],
  templateUrl: './room-tracks.html',
  styleUrl: './room-tracks.css',
  host: {
    '(pointermove)': 'move($event)',
    '(pointerup)': 'end($event)',
    '(pointercancel)': 'cancel($event)',
    '(lostpointercapture)': 'cancel($event)',
    '(window:blur)': 'cancel()',
    '(contextmenu)': '$event.preventDefault()',
    '(keydown.escape)': 'close()',
  },
})
export class RoomTracksComponent {
  readonly tracks = input.required<RoomTracks>();
  readonly manifest = input<AssetManifest | null>();
  readonly skills = input<BattleState['player']['skills']>();
  readonly changed = output<void>();
  protected readonly slots = [1, 2, 3, 4, 5, 6];
  protected readonly open = signal(false);
  protected readonly selected = signal<number[]>([]);
  protected readonly confirm = signal(false);
  protected readonly placing = signal(false);
  protected readonly dragging = signal<number | null>(null);
  protected readonly preview = signal<RoomTrack[] | null>(null);
  protected readonly rows = computed(() => this.preview() ?? this.tracks().rows());
  protected readonly selectedCard = computed(() => this.tracks().rows()
    .flatMap(row => row.cards).find(card => card.uid === this.selected()[0]));
  protected readonly current = computed(() => this.tracks().active().find(skill => skill.id === this.selectedCard()?.id));
  protected readonly shortcuts = computed(() => this.tracks().rows().slice(0, -1)
    .flatMap(row => row.cards).filter(card => card.kind === 'skill').slice(0, 3));
  protected readonly selectedReason = computed(() => {
    const card = this.selectedCard();
    const row = card && this.rows().find(item => item.cards.includes(card));
    return row && this.reason(row, card!, row.cards.indexOf(card!));
  });
  protected readonly glyphs = { spread: '↗', burst: '⨠', giant: '✥', quick: '◷', onHit: '➜' };
  private readonly host = inject(ElementRef<HTMLElement>);
  private drag?: Drag;
  private suppressClick = false;

  /** 顯示原生數量、軌道加成與目前冷卻秒數。 */
  protected summary(skill: RoomTrackSkill): Record<string, number> {
    const base = skillPrimaryCount(ACTIVE_SKILL_SPECS[skill.id]);
    return { count: base + skill.extraCount + skill.extraTargets, shots: skill.burst,
      cooldown: this.cooldown(skill.id), rate: Math.round(skill.cooldownFactor * 100) };
  }

  /** 離開戰鬥或切換場次時撤銷尚未啟動的長按。 */
  constructor() {
    inject(DestroyRef).onDestroy(() => this.cancel());
  }

  /** 使用與既有技能列相同的圖示。未載入時由格子顯示文字。 */
  protected icon(card: RoomCard): string | null {
    const manifest = this.manifest();
    return manifest && card.icon ? resolveManifestIconUrl(manifest, card.icon) : null;
  }

  /** 備用欄與無作用對象的強化卡不染上啟用色。 */
  protected reason(row: RoomTrack, card: RoomCard, index: number): string | undefined {
    if (row === this.rows().at(-1)) return 'skill.roomTracks.stored';
    if (card.kind === 'skill') return;
    const target = targetCard(row, index);
    if (!target) return 'skill.roomTracks.noTarget';
    if (card.id === 'onHit' && !linkSource(row, index)) return 'skill.roomTracks.needAttack';
    return acceptsBoost(target.id, card.id) ? undefined : 'skill.roomTracks.incompatible';
  }

  /** 只為啟用中的技能顯示真實剩餘冷卻。 */
  protected cooldown(id: string): number {
    const slot = this.skills()?.find(skill => skill.id === id);
    return slot ? Math.ceil(slot.cooldownMs / 100) / 10 : 0;
  }

  /** 同一技能與其左側強化使用同一組邊框，依軌道內技能次序輪替。 */
  protected group(row: RoomTrack, index: number): number {
    return row.cards.slice(0, index).filter(card => card.kind === 'skill').length % 3;
  }

  /** 觸控長按才開始拖曳。滑鼠與觸控筆在游標離開起點後即可拖曳。 */
  protected start(event: PointerEvent, card?: RoomCard): void {
    this.suppressClick = false;
    if (this.drag || !card || this.placing() || event.button !== 0) return;
    const element = event.currentTarget as HTMLElement;
    element.setPointerCapture(event.pointerId);
    const drag: Drag = {
      pointer: event.pointerId, uid: card.uid, x: event.clientX, y: event.clientY,
      ready: event.pointerType !== 'touch', moved: false,
    };
    this.drag = drag;
    if (!drag.ready) drag.timer = setTimeout(() => {
      drag.ready = true;
      this.dragging.set(drag.uid);
    }, 300);
  }

  /** 指標捕捉期間以實際座標辨識落點，讓預覽卡留在目標格，避免遮住相鄰格。 */
  protected move(event: PointerEvent): void {
    const drag = this.drag;
    if (!drag || drag.pointer !== event.pointerId) return;
    const distance = Math.hypot(event.clientX - drag.x, event.clientY - drag.y);
    if (!drag.ready) {
      if (distance > 12) this.cancel();
      return;
    }
    if (!drag.moved && distance < 5) return;
    drag.moved = true;
    this.dragging.set(drag.uid);
    const root: HTMLElement = this.host.nativeElement;
    const cell = root.ownerDocument.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>('[data-track-row]');
    if (!cell || !root.contains(cell)) {
      drag.target = undefined;
      this.preview.set(null);
      return;
    }
    const row = Number(cell.dataset['trackRow']);
    const index = Number(cell.dataset['trackIndex']);
    if (drag.target?.[0] === row && drag.target[1] === index) return;
    drag.target = [row, index];
    this.preview.set(previewMove(this.tracks().rows(), drag.uid, row, index) ?? null);
  }

  /** 僅接受同一指標在格內放手，抬起前重新核對落點。 */
  protected end(event: PointerEvent): void {
    const drag = this.drag;
    if (!drag || drag.pointer !== event.pointerId) return;
    this.move(event);
    this.suppressClick = drag.moved;
    this.cancel();
    if (drag.moved && drag.target && this.tracks().move(drag.uid, ...drag.target)) this.commit();
  }

  /** 中止長按與預覽，不變更原有順序。 */
  protected cancel(event?: PointerEvent): void {
    if (!this.drag || (event && this.drag.pointer !== event.pointerId)) return;
    clearTimeout(this.drag.timer);
    this.drag = undefined;
    this.dragging.set(null);
    this.preview.set(null);
  }

  /** 點選技能看數值。點選同名同階強化卡可指定合成素材，鍵盤也可逐格移動。 */
  protected select(row: number, index: number, event: MouseEvent): void {
    if (this.suppressClick && event.detail) return;
    const ids = this.selected();
    if (this.placing() && ids.length) {
      if (this.tracks().move(ids[0], row, index)) this.commit();
      return;
    }
    const card = this.tracks().rows()[row].cards[index];
    const first = this.selectedCard();
    this.confirm.set(false);
    if (!card) this.selected.set([]);
    else if (ids.includes(card.uid)) this.selected.set(ids.filter(uid => uid !== card.uid));
    else if (card.kind === 'boost' && card.id === first?.id && first.level === card.level &&
      card.level < 5 && ids.length < 3) this.selected.set([...ids, card.uid]);
    else this.selected.set([card.uid]);
  }

  /** 再次驗證三張卡仍存在，避免選取後配置已改變。 */
  protected fuse(): void {
    if (this.tracks().fuse(this.selected())) this.commit();
  }

  /** 僅在確認畫面移除一張卡片。 */
  protected discard(): void {
    const card = this.selectedCard();
    if (!this.confirm() || !card) return;
    this.tracks().discard(card.uid);
    this.commit();
  }

  /** 收合面板，同時撤銷未完成操作。 */
  protected close(): void {
    this.cancel();
    this.reset();
    this.open.set(false);
  }

  /** 清除上次選取，保留面板展開狀態。 */
  protected reset(): void {
    this.selected.set([]);
    this.placing.set(false);
    this.confirm.set(false);
  }

  /** 變更已套用後通知宿主同步戰鬥模擬器。 */
  private commit(): void {
    this.reset();
    this.changed.emit();
  }
}
