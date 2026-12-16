import {
  afterNextRender, ChangeDetectionStrategy, Component, computed, ElementRef,
  inject, input, output, signal, viewChild,
} from '@angular/core';
import type { Character } from '@game/characters';
import {
  canInsertForgeSocket, canManageGearSockets,
  forgeSocketContents,
  ForgeSocketKind,
  forgeSocketRemovalCost, insertForgeSocket,
  removeForgeSockets, type ForgeSocketAddress,
  type ForgeSocketRemoval,
} from '@game/equipment';
import type { AccountStash, EquipmentReference, GearInstance } from '@game/inventory';
import {
  cardNameKey, getCardById, getExpandedCardById,
} from '@game/items';
import { TranslatePipe, TranslateService } from '@web/adapters/locale';
import { RoButtonDirective, RoGearIconComponent } from '@web/ui/controls';
import { formatKeyedGearName } from '@web/ui/item';
import type { CharacterPanelChangeEvent } from '../model/character-panel.types';

/** 孔位識別與目前顯示的鑲嵌物。 */
interface ForgeHoleRow extends ForgeSocketAddress {
  readonly id: string;
  readonly value: string | number | null;
}

/** 保留按下確認時的孔位和值，避免選擇改變後拆錯孔。 */
interface PendingSocketRemoval {
  readonly uid: string;
  readonly selection: readonly ForgeSocketRemoval[];
  readonly cost: number;
}

/** 在鐵匠視窗管理卡片孔位。 */
@Component({
  selector: 'ro-gear-socket-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RoGearIconComponent, RoButtonDirective, TranslatePipe],
  templateUrl: './gear-socket-panel.component.html',
  styles: `
    :host { display: block; min-width: 0; }
    .socket-heading, .socket-actions { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
    .socket-heading { margin-bottom: 8px; }
    .socket-heading h2 { flex: 1; margin: 0; font-size: var(--fs-sm); overflow-wrap: anywhere; }
    .socket-actions { margin-top: 10px; justify-content: space-between; }
    .socket-actions p { margin: 0; }
    .work-muted { color: var(--ro-muted); }
    .work-heading { margin-block: 7px; font-size: var(--fs-sm); }
    .work-disclosure { margin-block: 10px; }
    .socket-row { color: var(--ro-text); }
    .j-name { flex: 1; overflow-wrap: anywhere; }
    .j-qty, .j-val { flex: none; }
    .jw-hole-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 175px), 1fr)); gap: 10px; }
    .jw-hole {
      display: grid;
      grid-template-columns: 18px auto minmax(0, 1fr);
      align-items: center;
      gap: 8px;
      min-height: 54px;
      padding: 9px 12px;
      border: 1px solid light-dark(#a3b2db, var(--ro-border));
      border-radius: 10px;
      background: linear-gradient(light-dark(#fcfdff, var(--ro-surface)), light-dark(#e3e9f7, var(--ro-panel-2)));
      color: var(--ro-text);
      font: inherit;
      text-align: start;
      cursor: pointer;
    }
    .jw-hole img { width: 18px; height: 18px; object-fit: contain; image-rendering: pixelated; }
    .jw-hole span { text-align: end; overflow-wrap: anywhere; }
    .jw-hole.current { border-color: #7897e4; background: light-dark(#eaf0fb, var(--ro-panel-2)); }
    .jw-hole.marked { border-color: #ad5c46; background: light-dark(#fdf0ed, var(--ro-warm-panel)); }
    .jw-hole small { grid-column: 2 / -1; color: light-dark(#98503d, #f2cb8d); }
    .jw-stock-title { margin: 12px 0 6px; }
    .jw-stock-empty { display: grid; place-items: center; min-height: 44px; color: var(--ro-muted); }
    .jw-stock-empty p { margin: 0; text-align: center; }
    .j-name small { margin-inline-start: 6px; }
    .socket-confirmation { max-width: min(420px, 90vw); color: var(--ro-ink); background: var(--ro-panel); border: 1px solid var(--ro-line); }
    .socket-confirmation form { display: flex; gap: 8px; justify-content: end; }
    .socket-confirmation:modal, .socket-confirmation::backdrop { overscroll-behavior: contain; }
    .socket-confirmation::backdrop { overflow: hidden; }

    .socket-list {
      display: flex;
      flex-direction: column;
      gap: 4px;
      max-height: 260px;
      overflow-y: auto;
    }

    .socket-row {
      display: flex;
      align-items: center;
      gap: 7px;
      padding: 5px 8px;
      border-radius: 9px;
      border: 1px solid var(--ro-line);
      background: var(--ro-surface);
      font: inherit;
      font-size: var(--fs-xs);
      text-align: left;
      cursor: pointer;
    }

    .dot {
      width: 11px;
      height: 11px;
      border-radius: 50%;
      flex: none;
      display: inline-block;
    }

  `,
})
/** 以角色視窗的即時庫存處理鑲入與拆卸。 */
export class GearSocketPanelComponent {
  private readonly i18n = inject(TranslateService);
  private readonly heading = viewChild<ElementRef<HTMLHeadingElement>>('heading');

  readonly gear = input.required<GearInstance>();
  readonly character = input.required<Character>();
  readonly stash = input.required<AccountStash>();
  readonly otherCharacters = input<readonly EquipmentReference[]>([]);
  readonly stateChanged = output<CharacterPanelChangeEvent>();
  readonly closed = output<void>();

  readonly selectedGear = computed(() => {
    const gear = this.stash().inventory.find(({ uid }) => uid === this.gear().uid);
    return gear && canManageGearSockets(gear, this.character().id, this.otherCharacters()) ? gear : undefined;
  });
  readonly gearName = computed(() =>
    formatKeyedGearName(this.gear(), (key) => this.i18n.t(key), this.i18n.locale()));

  /** 將焦點移到原地開啟的裝備詳情。 */
  constructor() {
    void this.i18n.preloadDomains(['npc', 'equipment', 'skill', 'card', 'talent']);
    afterNextRender(() => this.heading()?.nativeElement.focus());
  }

  /** 以種類和索引區分孔位。 */
  readonly forgeHoleId = signal<string | null>(null);
  /** 本輪待拆卸的孔位。 */
  readonly removalIds = signal<readonly string[]>([]);
  /** 確認中使用的原始拆卸內容。 */
  readonly pendingRemoval = signal<PendingSocketRemoval | null>(null);

  /** 依各類孔位的原順序建立顯示列。 */
  forgeHoles(gear: GearInstance): readonly ForgeHoleRow[] {
    return forgeSocketContents(gear, ForgeSocketKind.Card).map((value, index) => ({
      id: `${ForgeSocketKind.Card}-${index}`, kind: ForgeSocketKind.Card, index, value,
    }));
  }

  /** 切換裝備後預設選擇第一孔。 */
  readonly forgeHole = computed(() => {
    const gear = this.selectedGear();
    if (!gear || (!gear.baseProgress && gear.forge === undefined)) return undefined;
    const holes = this.forgeHoles(gear);
    return holes.find(({ id }) => id === this.forgeHoleId()) ?? holes.find(({ value }) => value === null) ?? holes[0];
  });

  /** 只列出可鑲入目前空孔的已持有物件。 */
  readonly forgeChoices = computed(() => {
    const gear = this.selectedGear();
    const hole = this.forgeHole();
    if (!gear || !hole || hole.value !== null) return [];
    const character = this.character();
    return Object.entries(this.stash().cards).flatMap(([key, count]) => {
      const value = Number(key);
      if (count <= 0 || !canInsertForgeSocket(gear, hole, value, character.promotion ?? character.job)) return [];
      const rune = hole.kind === ForgeSocketKind.Rune && isRuneId(value) ? value : undefined;
      const preview = rune ? matchRuneWord({
        ...gear, runes: gear.runes?.map((id, index) => index === hole.index ? rune : id),
      }) : undefined;
      return [{ value, count, label: this.socketName({ ...hole, value }), rune: rune && !gear.baseProgress ? RUNES[rune].effectKey : undefined, preview }];
    });
  });

  /** 把所選孔位的目前鑲嵌物傳給報價與確認。 */
  readonly markedHoles = computed<readonly ForgeSocketRemoval[]>(() => {
    const gear = this.selectedGear();
    if (!gear || (!gear.baseProgress && gear.forge === undefined)) return [];
    return this.forgeHoles(gear).flatMap(({ id, kind, index, value }) =>
      value !== null && this.isMarked(id) ? [{ kind, index, value }] : []);
  });

  /** 顯示這一批拆卸的總費用。 */
  readonly removalCost = computed(() => forgeSocketRemovalCost(this.markedHoles()));

  /** 翻譯鑲入的卡片或空孔。 */
  socketName({ kind, value }: ForgeHoleRow): string {
    if (value === null) return this.i18n.t('equipment.sockets.empty');
    if (kind === ForgeSocketKind.Card && typeof value === 'number') {
      const card = getCardById(value) ?? getExpandedCardById(value);
      if (card) return this.i18n.t(cardNameKey(card.id));
    }
    return String(value);
  }

  /** 檢查該孔是否在目前拆卸選擇中。 */
  isMarked(id: string): boolean {
    return this.removalIds().includes(id);
  }

  /** 勾選或取消單一孔位。 */
  toggleRemove(id: string): void {
    this.removalIds.update((ids) => ids.includes(id) ? ids.filter((key) => key !== id) : [...ids, id]);
  }

  /** 提交有效的鑲嵌變更。 */
  insert(gear: GearInstance, hole: ForgeSocketAddress, value: string | number): void {
    if (hole.kind === ForgeSocketKind.Jewel) return;
    const stash = insertForgeSocket(this.stash(), gear, hole, value, this.character(), this.otherCharacters());
    if (stash) {
      this.forgeHoleId.set(null);
      this.stateChanged.emit({ stash, character: this.character() });
    }
  }

  /** 空孔可接收倉庫物品。點選已有鑲嵌物的孔則切換拆卸標記。 */
  chooseForgeHole(hole: ForgeHoleRow): void {
    this.forgeHoleId.set(hole.id);
    if (hole.value !== null) this.toggleRemove(hole.id);
  }

  /** 使用遊戲素材標識孔位種類。 */
  holeIcon(kind: ForgeSocketKind): string {
    switch (kind) {
      case ForgeSocketKind.Card: return 'assets/icons/card.png';
      case ForgeSocketKind.Jewel: return '';
    }
  }

  /** 在原生對話框中確認總費用。 */
  confirmRemoval(dialog: HTMLDialogElement, gear: GearInstance): void {
    const selection = this.markedHoles();
    if (selection.length === 0 || dialog.open) return;
    this.pendingRemoval.set({ uid: gear.uid, selection, cost: this.removalCost() });
    dialog.showModal();
  }

  /** 送出確認時核對最新庫存。原生表單隨後關閉對話框。 */
  submitRemoval(event: SubmitEvent): void {
    const request = this.pendingRemoval();
    this.pendingRemoval.set(null);
    if (!request || !(event.submitter instanceof HTMLButtonElement) || event.submitter.value !== 'confirm') return;
    const gear = this.stash().inventory.find(({ uid }) => uid === request.uid);
    if (!gear) return;
    const stash = removeForgeSockets(this.stash(), gear, request.selection, this.character().id, this.otherCharacters());
    if (!stash) return;
    this.removalIds.set([]);
    this.stateChanged.emit({ stash, character: this.character() });
  }
}
