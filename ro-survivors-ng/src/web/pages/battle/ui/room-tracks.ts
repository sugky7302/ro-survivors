import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, computed, effect, inject, input, output, signal } from '@angular/core';
import { ACTIVE_SKILL_SPECS, skillPrimaryCount } from '@game/skills';
import type { BattleState, RoomTrackSkill } from '@game';
import { resolveManifestIconUrl, type AssetManifest } from '@web/adapters/assets';
import { TranslatePipe } from '@web/adapters/locale';
import type { SkillCooldownView } from '@web/ui/battle-hud';
import { SkillTooltipDirective, type SkillTooltipData } from '@web/ui/skill';
import { RoomCooldownComponent } from './room-cooldown.component';
import { RoItemIconDirective, RoWindowComponent } from '@web/ui/controls';
import {
  acceptsBoost, linkSource, previewMove, roomBoostEffect, roomBoostIcon, targetCard, trackCells, type RoomCard, type RoomTrack, type RoomTracks,
} from '../model/room-tracks';

/** 保留起手的指標與卡片，預覽期間不改寫戰鬥中的技能配置。 */
interface Drag {
  pointer: number;
  card: RoomCard;
  source: HTMLElement;
  hover?: HTMLElement | null;
  rows: readonly RoomTrack[];
  startX: number;
  startY: number;
  touch: boolean;
  timer?: ReturnType<typeof setTimeout>;
}

/** 浮卡獨立於軌道排列，以面板為原點。指標放開前不改寫技能資料。 */
interface LiftedCard {
  readonly card: RoomCard;
  readonly left: number;
  readonly top: number;
}

/** 手指或游標所指的實際格位，包含已擴充的空格。 */
interface Destination {
  readonly row: number;
  readonly index: number;
}

/** 整理本局技能與強化。戰鬥持續推進，只有確認操作後才通知宿主重算施放設定。 */
@Component({
  selector: 'app-room-tracks',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SkillTooltipDirective, TranslatePipe, RoItemIconDirective, RoWindowComponent, RoomCooldownComponent],
  templateUrl: './room-tracks.html',
  styleUrl: './room-tracks.css',
  host: {
    'data-ro-tooltip-region': '',
    '[class.editing]': 'open()',
    '(pointermove)': 'move($event)',
    '(pointerup)': 'end($event)',
    '(pointercancel)': 'cancel($event)',
    '(lostpointercapture)': 'cancel($event)',
    '(window:blur)': 'cancel()',
    '(window:resize)': 'dismissTooltip()',
    '(document:pointerdown)': 'dismissTooltip($event)',
    '(contextmenu)': '$event.preventDefault()',
    '(keydown.escape)': 'escape($event)',
  },
})
export class RoomTracksComponent {
  readonly tracks = input.required<RoomTracks>();
  readonly hudSkills = input<readonly SkillCooldownView[]>([]);
  readonly manifest = input<AssetManifest | null>();
  readonly skills = input<BattleState['player']['skills']>();
  readonly canFuse = input(false);
  readonly changed = output<void>();
  protected readonly fusionAllowed = computed(() => this.canFuse() && this.tracks().canFuse());
  protected readonly cells = computed(() => this.rows().map(trackCells));
  protected readonly slots = [1, 2, 3, 4, 5, 6];
  protected readonly open = signal(false);
  protected readonly selected = signal<number[]>([]);
  protected readonly confirm = signal(false);
  protected readonly placing = signal(false);
  protected readonly lifted = signal<LiftedCard | null>(null);
  protected readonly destination = signal<Destination | null>(null);
  protected readonly landed = signal<number | null>(null);
  protected readonly rows = computed(() => this.tracks().rows());
  protected readonly tooltips = computed(() => {
    const result = new Map<number, SkillTooltipData>();
    if (this.lifted() || this.placing()) return result;
    const skills = this.hudSkills();
    for (const row of this.rows()) {
      row.cards.forEach((card, index) => {
        const inactive = this.reason(row, card, index);
        const icon = this.icon(card) ?? undefined;
        if (card.kind === 'skill') {
          // 備用欄沒有可施放的技能槽。只讀目錄說明，不沿用移動前的戰鬥數值。
          const live = !inactive && skills.find(skill => skill.id === card.id)?.tooltip;
          result.set(card.uid, live || { id: card.id, nameKey: card.name, level: card.level, icon, categoryKey: inactive });
          return;
        }
        const { bonus, cooldown } = roomBoostEffect(card);
        result.set(card.uid, {
          id: 'room-boost:' + card.id, nameKey: card.name, level: card.level, icon,
          categoryKey: inactive ?? 'skill.tooltip.history',
          descriptionKey: 'skill.roomTracks.' + card.id + 'Info',
          rows: [
            ...(bonus ? [{ label: card.name, value: '+' + bonus + (card.id === 'giant' ? '%' : '') }] : []),
            ...(cooldown ? [{ label: 'battle.ui.cooldown', value: (cooldown > 0 ? '+' : '') + cooldown + '%' }] : []),
          ],
        });
      });
    }
    return result;
  });
  protected readonly selectedCard = computed(() => this.tracks().rows()
    .flatMap(row => row.cards).find(card => card.uid === this.selected()[0]));
  protected readonly current = computed(() => this.tracks().active().find(skill => skill.id === this.selectedCard()?.id));
  protected readonly shortcuts = computed(() => this.tracks().rows().slice(0, -1)
    .flatMap(row => row.cards).filter(card => card.kind === 'skill'));
  protected readonly featured = computed(() => {
    const first = this.shortcuts()[0];
    if (!first) return undefined;
    const row = this.rows().find(track => track.cards.includes(first))!;
    const boosts = row.cards.slice(0, row.cards.indexOf(first)).filter(card => !this.reason(row, card, row.cards.indexOf(card)));
    return { card: first, boosts };
  });
  protected readonly expandedSlots = computed(() => Math.max(...this.rows().slice(0, -1).map(row => row.capacity)));
  protected readonly selectedReason = computed(() => {
    const card = this.selectedCard();
    const row = card && this.rows().find(item => item.cards.includes(card));
    return row && this.reason(row, card!, row.cards.indexOf(card!));
  });
  private readonly host = inject(ElementRef<HTMLElement>);
  private drag?: Drag;
  private suppressClick = false;

  /** 顯示原生數量、軌道加成與目前冷卻秒數。 */
  protected summary(skill: RoomTrackSkill): Record<string, number> {
    const base = skillPrimaryCount(ACTIVE_SKILL_SPECS[skill.id]);
    return { count: base + skill.extraCount + skill.extraTargets, shots: skill.burst,
      cooldown: this.cooldown(skill.id), rate: Math.round(skill.cooldownFactor * 100) };
  }

  /** 隔離拖曳後瀏覽器合成的點擊，避免原格換卡後提示又開啟。離開戰鬥時撤銷長按和監聽。 */
  constructor() {
    // 權限變更時清除舊的選取，離開後不能延用上次挑好的合成素材。
    effect(() => {
      if (!this.fusionAllowed()) this.reset();
    });
    const element: HTMLElement = this.host.nativeElement;
    const listener = new AbortController();
    const capture = { capture: true, signal: listener.signal };
    // 收起一張技能會讓常駐列橫移。瀏覽器可能對靜止游標補送進入事件，
    // 要等指標實際移動後才恢復懸停。觸控直接交給短按，避免長按途中閃出提示。
    let settling = false;
    element.addEventListener('pointerup', () => {
      if (!this.lifted()) return;
      settling = true;
      element.ownerDocument.addEventListener('pointermove', () => { settling = false; }, { ...capture, once: true });
    }, capture);
    element.addEventListener('pointerenter', event => {
      if ((settling || event.pointerType === 'touch') && event.target instanceof Element &&
          event.target.matches('.cell, .shortcut')) event.stopPropagation();
    }, capture);
    element.addEventListener('click', event => {
      if (this.suppressClick && event.detail && event.target instanceof Element && event.target.closest('.cell')) {
        event.stopImmediatePropagation();
        this.dismissTooltip();
      }
    }, capture);
    inject(DestroyRef).onDestroy(() => {
      listener.abort();
      this.cancel();
    });
  }

  /** 觸控裝置未必產生失焦事件。點到卡片與提示以外或裝置轉向時，關閉目前軌道的提示。 */
  protected dismissTooltip(event?: Event): void {
    const element: HTMLElement = this.host.nativeElement;
    const anchor = element.querySelector('[aria-describedby*="ro-skill-tooltip-"]');
    if (!anchor) return;
    const target = event?.target;
    if (target instanceof Element && (anchor.contains(target) || target.closest('ro-skill-tooltip'))) return;
    element.ownerDocument.defaultView?.dispatchEvent(new Event('ro-close-tooltips'));
  }

  /** 使用與既有技能列相同的圖示。未載入時由格子顯示文字。 */
  protected icon(card: RoomCard): string | null {
    if (card.kind === 'boost') return roomBoostIcon(card.id);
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

  /** 從常駐技能列開啟對應卡片的說明，不修改戰鬥中的卡片配置。 */
  protected inspect(uid: number): void {
    this.reset();
    this.open.set(true);
    this.selected.set([uid]);
  }

  /** 只有裝在有效軌道上的技能會取得冷卻計時，強化與備用卡不啟動動畫。 */
  protected timing(id: string) {
    return this.skills()?.find(skill => skill.id === id);
  }

  /** 只為啟用中的技能顯示真實剩餘冷卻。 */
  protected cooldown(id: string): number {
    const slot = this.timing(id);
    return slot && !slot.retrying ? Math.ceil(slot.cooldownMs / 100) / 10 : 0;
  }

  /** 同一技能與其左側強化使用同一組邊框，依軌道內技能次序輪替。 */
  protected group(row: RoomTrack, index: number): number {
    return row.cards.slice(0, index).filter(card => card.kind === 'skill').length % 3;
  }

  /** 觸控需長按。滑鼠或筆則在離開點擊範圍後拾起，短按仍可選取或合成。 */
  protected start(event: PointerEvent, card?: RoomCard): void {
    if (this.drag || event.button !== 0) return;
    this.suppressClick = false;
    if (!card || this.placing()) return;
    const source = event.currentTarget as HTMLElement;
    source.setPointerCapture(event.pointerId);
    const drag: Drag = {
      pointer: event.pointerId, card, source, rows: this.rows(), startX: event.clientX, startY: event.clientY,
      touch: event.pointerType === 'touch',
    };
    this.drag = drag;
    this.landed.set(null);
    if (drag.touch) drag.timer = setTimeout(() => {
      if (this.drag === drag) this.follow(drag, drag.startX, drag.startY);
    }, 250);
  }

  /** 依指標的視窗座標定位浮卡，讓卡片在指尖上方，避免擋住落點與手指。 */
  private follow(drag: Drag, x: number, y: number): void {
    const root: HTMLElement = this.host.nativeElement;
    const bounds = root.getBoundingClientRect();
    const left = Math.max(32, Math.min(x, root.ownerDocument.documentElement.clientWidth - 32));
    // 以浮卡中心為準，觸控比游標再多留四像素，避免手指完全蓋住卡面。
    const top = y - 22 - (drag.touch ? 33 : 29);
    this.lifted.set({ card: drag.card, left: left - bounds.left, top: (top < 4 ? y + 24 : top) - bounds.top });
  }

  /** 拖放時容許超出格子各邊三像素。先命中實格，只有落在間隙時才比較相鄰格心。 */
  private dropCell(x: number, y: number): HTMLElement | undefined {
    const root: HTMLElement = this.host.nativeElement;
    const hit = root.ownerDocument.elementFromPoint(x, y);
    if (!hit || !root.contains(hit)) return;
    const direct = hit.closest<HTMLElement>('[data-track-row]');
    if (direct) return direct;
    const section = hit.closest('section');
    if (!section || hit.closest('button, footer')) return;
    let nearest: HTMLElement | undefined;
    let best = Infinity;
    for (const cell of section.querySelectorAll<HTMLElement>('[data-track-row]')) {
      const rect = cell.getBoundingClientRect();
      const dx = x - (rect.left + rect.width / 2);
      const dy = y - (rect.top + rect.height / 2);
      if (!rect.width || !rect.height || Math.abs(dx) > rect.width / 2 + 3 || Math.abs(dy) > rect.height / 2 + 3) continue;
      const distance = dx * dx + dy * dy;
      if (distance < best) {
        best = distance;
        nearest = cell;
      }
    }
    return nearest;
  }

  /** 只高亮預定位置。保持既有卡片和空格不動，避免手指越過相鄰格時整列跳動。 */
  protected move(event: PointerEvent): void {
    const drag = this.drag;
    if (!drag || drag.pointer !== event.pointerId) return;
    const { clientX: x, clientY: y } = event;
    if (!this.lifted()) {
      const distance = Math.hypot(x - drag.startX, y - drag.startY);
      if (drag.touch) {
        if (distance > 12) this.cancel();
        return;
      }
      if (distance < 5) return;
    }
    // 其他操作若同步改變了軌道，原來的格子就不再代表同一張卡。
    if (drag.rows !== this.rows()) {
      this.cancel();
      return;
    }
    this.follow(drag, x, y);
    const cell = this.dropCell(x, y);
    if (cell === drag.hover) return;
    drag.hover = cell;
    if (!cell || cell === drag.source) {
      this.destination.set(null);
      return;
    }
    const row = Number(cell.dataset['trackRow']);
    const index = Number(cell.dataset['trackIndex']);
    const rows = this.rows();
    const next = previewMove(rows, drag.card.uid, row, index);
    this.destination.set(next ? { row, index } : null);
  }

  /** 放手時重新檢查落點。長按未移動或在原格放手，都不產生點擊或重複同步。 */
  protected end(event: PointerEvent): void {
    const drag = this.drag;
    if (!drag || drag.pointer !== event.pointerId) return;
    this.move(event);
    if (this.drag !== drag) return;
    const target = this.destination();
    this.suppressClick = !!this.lifted();
    this.release(drag);
    if (target && this.tracks().move(drag.card.uid, target.row, target.index)) {
      this.landed.set(drag.card.uid);
      this.commit();
    }
  }

  /** 清除計時器並歸還指標。先解除目前拖曳，避免失去捕捉的事件取消下一次操作。 */
  private release(drag: Drag): void {
    this.drag = undefined;
    clearTimeout(drag.timer);
    this.lifted.set(null);
    this.destination.set(null);
    if (drag.source.hasPointerCapture?.(drag.pointer)) drag.source.releasePointerCapture(drag.pointer);
  }

  /** 拖曳中斷或長按前手指已滑開時復原原位，忽略接續的合成點擊事件。 */
  protected cancel(event?: PointerEvent): void {
    if (!this.drag || (event && this.drag.pointer !== event.pointerId)) return;
    this.suppressClick = true;
    this.release(this.drag);
  }

  /** 優先中止未完成的拖曳，讓玩家不必重開面板即可再試。 */
  protected escape(event: Event): void {
    event.preventDefault();
    if (this.drag) this.cancel();
    else this.close();
  }

  /** 點選技能看數值。點選同名同階強化卡可指定合成素材，鍵盤也可逐格移動。 */
  protected select(row: number, index: number, event: MouseEvent): void {
    if (this.drag || (this.suppressClick && event.detail)) return;
    const ids = this.selected();
    if (this.placing() && ids.length) {
      if (this.tracks().move(ids[0], row, index)) this.commit();
      return;
    }
    const card = this.cells()[row][index];
    const first = this.selectedCard();
    this.confirm.set(false);
    if (!card) this.selected.set([]);
    else if (ids.includes(card.uid)) this.selected.set(ids.filter(uid => uid !== card.uid));
    else if (this.fusionAllowed() && card.kind === 'boost' && card.id === first?.id && first.level === card.level &&
      card.level < 5 && ids.length < 3) this.selected.set([...ids, card.uid]);
    else this.selected.set([card.uid]);
  }

  /** 再次驗證三張卡仍存在，避免選取後配置已改變。 */
  protected fuse(): void {
    if (this.fusionAllowed() && this.tracks().fuse(this.selected())) this.commit();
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
