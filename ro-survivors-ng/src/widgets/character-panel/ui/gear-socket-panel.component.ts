import {
  afterNextRender, ChangeDetectionStrategy, Component, computed, DestroyRef, ElementRef,
  inject, input, output, signal, viewChild,
} from '@angular/core';
import type { AccountStash, EquipmentReference, GearInstance } from '@entities/account-stash';
import { cardNameKey, getCardById, getExpandedCardById } from '@entities/card';
import type { Character } from '@entities/character';
import {
  activeRuneWord, equippedRuneWords, ForgeSocketKind, forgeSocketContents, formatKeyedGearName,
  getEquipmentById, isRuneId, matchRuneWord, possibleRuneWords, RUNES, WIND_FEATHER_SKILLS,
  type WindFeatherSkill,
} from '@entities/item';
import {
  canSocketJewelInSlot, formatJewelLabel, formatJewelValue, JEWEL_COLOR_META, parseJewelKey,
} from '@entities/jewel';
import { ACTIVE_SKILL_SPECS, getJobSkillPool } from '@entities/skill';
import { getJobLineage } from '@entities/talent';
import { localeKeySegment, TranslatePipe, TranslateService } from '@shared/lib/i18n';
import { OverlayService, RoButtonDirective, RoGearIconComponent } from '@shared/ui';
import {
  canInsertForgeSocket, canManageGearSockets, forgeSocketRemovalCost, insertForgeSocket,
  jewelSocketCount, removeForgeSockets, socketOrRemoveJewelOnGear,
  type ForgeSocketAddress, type ForgeSocketRemoval,
} from '../model/gear-socket.rules';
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

/** 在選取的裝備詳情內編輯寶石與新制孔位。 */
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
    .jewel-row { color: var(--ro-text); }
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
    .forge-word { margin-block: 8px; }
    .forge-word small, .j-name small { margin-inline-start: 6px; }
    fieldset select { margin-inline: 6px; font: inherit; }
    .socket-confirmation { max-width: min(420px, 90vw); color: var(--ro-ink); background: var(--ro-panel); border: 1px solid var(--ro-line); }
    .socket-confirmation form { display: flex; gap: 8px; justify-content: end; }
    .socket-confirmation:modal, .socket-confirmation::backdrop { overscroll-behavior: contain; }
    .socket-confirmation::backdrop { overflow: hidden; }

    .jewel-list {
      display: flex;
      flex-direction: column;
      gap: 4px;
      max-height: 260px;
      overflow-y: auto;
    }

    .jewel-row {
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
  private readonly destroyRef = inject(DestroyRef);
  private readonly i18n = inject(TranslateService);
  private readonly overlay = inject(OverlayService);
  private readonly heading = viewChild<ElementRef<HTMLHeadingElement>>('heading');

  readonly gear = input.required<GearInstance>();
  readonly character = input.required<Character>();
  readonly stash = input.required<AccountStash>();
  readonly otherCharacters = input<readonly EquipmentReference[]>([]);
  readonly stateChanged = output<CharacterPanelChangeEvent>();
  readonly closed = output<void>();

  readonly selectedHole = signal(0);
  readonly selectedGear = computed(() => {
    const gear = this.stash().inventory.find(({ uid }) => uid === this.gear().uid);
    return gear && canManageGearSockets(gear, this.character().id, this.otherCharacters()) ? gear : undefined;
  });
  readonly gearName = computed(() =>
    formatKeyedGearName(this.gear(), (key) => this.i18n.t(key), this.i18n.locale()));

  /** 將焦點移到原地開啟的裝備詳情。 */
  constructor() {
    void this.i18n.preloadDomains(['npc', 'equipment', 'skill', 'card']);
    afterNextRender(() => this.heading()?.nativeElement.focus());
  }

  /** 新制孔位選擇獨立於舊制寶石索引。 */
  readonly forgeHoleId = signal<string | null>(null);
  /** 本輪待拆卸的孔位。 */
  readonly removalIds = signal<readonly string[]>([]);
  /** 確認中使用的原始拆卸內容。 */
  readonly pendingRemoval = signal<PendingSocketRemoval | null>(null);

  /** 依各類孔位的原順序建立顯示列。 */
  forgeHoles(gear: GearInstance): readonly ForgeHoleRow[] {
    return Object.values(ForgeSocketKind).flatMap((kind) =>
      forgeSocketContents(gear, kind).map((value, index) => ({ id: `${kind}-${index}`, kind, index, value })));
  }

  /** 切換裝備後預設選擇第一孔。 */
  readonly forgeHole = computed(() => {
    const gear = this.selectedGear();
    if (!gear || gear.forge === undefined) return undefined;
    const holes = this.forgeHoles(gear);
    return holes.find(({ id }) => id === this.forgeHoleId()) ?? holes.find(({ value }) => value === null) ?? holes[0];
  });

  /** 依穿戴欄位排序顯示可啟用的配方。 */
  readonly equippedWords = computed(() => equippedRuneWords(this.character().equipped, this.stash().inventory));
  /** 顯示已實際啟用的配方，與暫存的選單不同。 */
  readonly activeWord = computed(() => activeRuneWord(
    this.character().equipped, this.stash().inventory, this.character().runeWordChoice));
  /** 顯示所選裝備已完成的配方。 */
  readonly matchedWord = computed(() => {
    const gear = this.selectedGear();
    return gear && matchRuneWord(gear);
  });
  /** 列出仍能依孔序完成的配方及缺少的符文。 */
  readonly recipePreviews = computed(() => {
    const gear = this.selectedGear();
    return gear ? possibleRuneWords(gear).filter((word) => word.id !== this.matchedWord()?.id).map((word) => ({
      word, missing: word.runes.filter((id, index) => gear.runes?.[index] !== id)
        .map((id) => this.i18n.t(RUNES[id].nameKey)),
    })) : [];
  });
  /** 選擇先保存在視窗，直到玩家送出。 */
  readonly requestedUid = signal<string | undefined>(undefined);
  /** 疾風翎所選技能需再次通過配戴和職業檢查。 */
  readonly requestedSkill = signal<WindFeatherSkill | undefined>(undefined);
  /** 保留同一個啟用選項的既有技能。 */
  readonly activationUid = computed(() => this.requestedUid() ?? this.activeWord()?.uid ?? '');
  /** 找出目前編輯中的配方。 */
  readonly activationWord = computed(() => this.equippedWords().find(({ uid }) => uid === this.activationUid()));
  /** 找出目前編輯中的技能。 */
  readonly assignment = computed(() => this.requestedSkill() ??
    (this.activationUid() === this.character().runeWordChoice?.uid ? this.character().runeWordChoice?.skill : undefined));
  /** 疾風翎只列出當前職業與武器可用的技能。 */
  readonly windSkills = computed(() => {
    const c = this.character();
    const weapon = this.stash().inventory.find(({ uid }) => uid === c.equipped['weapon']);
    const weaponType = weapon && getEquipmentById(weapon.itemId)?.wtype;
    return WIND_FEATHER_SKILLS.filter((id) => {
      const spec = ACTIVE_SKILL_SPECS[id];
      return spec && weaponType && getJobLineage(c.promotion ?? c.job).some((job) => getJobSkillPool(job).includes(id)) &&
        (!spec.weapons || spec.weapons.includes(weaponType));
    });
  });

  /** 用語系的技能名稱顯示已指派項目。 */
  skillName(id: WindFeatherSkill): string {
    return this.i18n.t(`skill.${localeKeySegment(id)}.name`);
  }

  /** 切換配方時清除其他配方的暫存技能。 */
  selectActivation(uid: string): void {
    this.requestedUid.set(uid);
    this.requestedSkill.set(undefined);
  }

  /** 暫存目前職業可用的技能。 */
  assignSkill(value: string): void {
    this.requestedSkill.set(this.windSkills().find((id) => id === value));
  }

  /** 儲存唯一啟用項。選擇關閉時明確保存 null。 */
  saveActivation(event: Event): void {
    event.preventDefault();
    const entry = this.activationWord();
    const skill = this.assignment();
    if ((this.activationUid() && !entry) ||
        (entry?.word.assignsSkill && (!skill || !this.windSkills().includes(skill)))) return;
    const runeWordChoice = { uid: entry?.uid ?? null, ...(entry?.word.assignsSkill && { skill }) };
    this.stateChanged.emit({ stash: this.stash(), character: { ...this.character(), runeWordChoice } });
    this.requestedUid.set(undefined);
    this.requestedSkill.set(undefined);
  }

  /** 只列出可鑲入目前空孔的已持有物件。 */
  readonly forgeChoices = computed(() => {
    const gear = this.selectedGear();
    const hole = this.forgeHole();
    if (!gear || !hole || hole.value !== null) return [];
    const character = this.character();
    const stock = hole.kind === ForgeSocketKind.Card ? this.stash().cards
      : hole.kind === ForgeSocketKind.Jewel ? this.stash().jewels ?? {} : this.stash().runes ?? {};
    return Object.entries(stock).flatMap(([key, count]) => {
      const value = hole.kind === ForgeSocketKind.Card ? Number(key) : key;
      if (count <= 0 || !canInsertForgeSocket(gear, hole, value, character.promotion ?? character.job)) return [];
      const rune = hole.kind === ForgeSocketKind.Rune && isRuneId(value) ? value : undefined;
      const preview = rune ? matchRuneWord({
        ...gear, runes: gear.runes?.map((id, index) => index === hole.index ? rune : id),
      }) : undefined;
      return [{ value, count, label: this.socketName({ ...hole, value }), rune: rune ? RUNES[rune].effectKey : undefined, preview }];
    });
  });

  /** 把所選孔位的目前鑲嵌物傳給報價與確認。 */
  readonly markedHoles = computed<readonly ForgeSocketRemoval[]>(() => {
    const gear = this.selectedGear();
    if (!gear || gear.forge === undefined) return [];
    return this.forgeHoles(gear).flatMap(({ id, kind, index, value }) =>
      value !== null && this.isMarked(id) ? [{ kind, index, value }] : []);
  });

  /** 顯示這一批拆卸的總費用。 */
  readonly removalCost = computed(() => forgeSocketRemovalCost(this.markedHoles()));

  /** 翻譯鑲入的卡片、寶石或空孔。未知符文仍能從舊存檔拆卸。 */
  socketName({ kind, value }: ForgeHoleRow): string {
    if (value === null) return this.i18n.t('equipment.sockets.empty');
    if (kind === ForgeSocketKind.Rune) {
      return this.i18n.t(isRuneId(value) ? RUNES[value].nameKey : 'equipment.rune.unknown');
    }
    if (kind === ForgeSocketKind.Jewel && typeof value === 'string') return this.formatJewelLabel(value);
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
      case ForgeSocketKind.Rune: return 'assets/icons/rk_runemastery.png';
      case ForgeSocketKind.Jewel: return 'assets/icons/jewel_o.png';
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

  readonly currentHoleKey = computed<string | null>(() => {
    const gear = this.selectedGear();
    if (!gear) return null;
    return this.holesOf(gear)[this.selectedHole()] ?? null;
  });

  readonly compatibleOwnedJewels = computed(() => {
    const gear = this.selectedGear();
    if (!gear) return [];
    const def = getEquipmentById(gear.itemId);
    if (!def) return [];
    return Object.entries(this.stash().jewels ?? {}).flatMap(([key, count]) => {
      const parsed = parseJewelKey(key);
      if (count <= 0 || !parsed || !canSocketJewelInSlot(parsed.color, def.slot)) return [];
      return [{ key, count, parsed, label: this.formatJewelLabel(key), valueText: formatJewelValue(key),
        colorCss: JEWEL_COLOR_META[parsed.color].css }];
    }).sort((a, b) => b.parsed.quality - a.parsed.quality || a.key.localeCompare(b.key));
  });

  /** 依舊制孔數補足存檔省略的空孔。 */
  holesOf(gear: GearInstance): readonly (string | null)[] {
    const count = jewelSocketCount(gear);
    return Array.from({ length: count }, (_, idx) => (gear.jewels?.[idx] as string | null) ?? null);
  }

  /** 取得寶石品質階供名稱著色。無效的鑲嵌鍵回傳空值。 */
  protected jewelQuality(key: string): number | null {
    return parseJewelKey(key)?.quality ?? null;
  }

  /** 顯示同一語系的寶石顏色和效果。 */
  formatJewelLabel(key: string): string {
    return formatJewelLabel(key, (label) => this.i18n.t(label));
  }

  /** 確認舊制寶石的銷毀。確認後仍須核對孔位及寶石，才可更新庫存。 */
  async changeLegacyJewel(gearUid: string, jewelKey: string | null): Promise<void> {
    const index = this.selectedHole();
    const existing = this.currentHoleKey();
    if (existing) {
      const action = jewelKey === null ? 'npc.jeweler.unequip' : 'npc.jeweler.socket';
      const accepted = await this.overlay.openDialog({
        title: this.i18n.t(action),
        message: this.i18n.t('npc.jeweler.replacementWarning', { what: this.formatJewelLabel(existing) }),
        actions: [
          { id: 'ok', label: this.i18n.t(action), danger: true },
          { id: 'cancel', label: this.i18n.t('global.close') },
        ],
      });
      if (accepted !== 'ok' || this.destroyRef.destroyed) return;
    }
    const gear = this.selectedGear();
    if (!gear || gear.uid !== gearUid || this.holesOf(gear)[index] !== existing) return;
    const res = socketOrRemoveJewelOnGear(this.stash(), gearUid, index, jewelKey);
    if (res.ok) this.stateChanged.emit({ stash: res.stash, character: this.character() });
  }
}
