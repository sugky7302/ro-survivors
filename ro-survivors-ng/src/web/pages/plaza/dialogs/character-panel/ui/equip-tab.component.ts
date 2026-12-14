/**
 * 角色面板 — 裝備分頁（#cp-tab-equip）。
 * 對齊原作 main-B5fPZH1M.js 的 `z()` / `D()` / `R()`：
 * 左 5 格（頭頂、頭中、護甲、披肩、飾品）、右 5 格（頭下、武器、盾牌、鞋子、飾品）、
 * 中間只有紙娃娃；下方為「當前裝備（部位 · 已裝備）／比較／此欄位 (n)」。
 */

import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
  type TemplateRef,
} from '@angular/core';
import { ItemPagesComponent, itemPages } from './item-pages.component';
import { NgTemplateOutlet } from '@angular/common';
import type { AccountStash, GearInstance, WornCosmetics } from '@game/inventory';
import type { Character } from '@game/characters';
import {
  activeRuneWord, matchRuneWord, canEquipInSlot, computeRefinedBaseStats, getCardSlotCount,
  getEquipmentById, getGearStatEffects, canJobEquipItem, findOtherHolderName, canManageGearSockets,
} from '@game/equipment';
import {
  buildKeyedGearAffixLines, formatGearAffixLine, formatGearStatEffect, formatKeyedGearName,
  gearBaseStatsSummary, gearMetaText, gearSlotId, GEAR_SLOT_LABEL_KEYS,
} from '@web/ui/item';
import { getRarityByIndex } from '@web/shared/rarity';
import { EquipmentSlotId } from '@game/items';
import { AssetManifestService } from '@web/adapters/assets';
import { localeKeySegment, TranslatePipe, TranslateService } from '@web/adapters/locale';
import {
  RoGearIconComponent, DetailFooterComponent, RoButtonDirective, RoQualityTooltipDirective,
  type QualityTooltipContent,
} from '@web/ui/controls';
import { CharacterPaperdollComponent } from '@web/ui/manage-cosmetics';
import { buildGearDetailFooter, buildGearTooltip, computeGearInstanceScore } from '@web/ui/inspect-gear';
import { getSkill } from '@game/skills';

/** 原作 z()：左欄與右欄的欄位順序。 */
const LEFT_SLOT_IDS: readonly EquipmentSlotId[] = [
  'head_top',
  'head_mid',
  'armor',
  'garment',
  'acc1',
];

const RIGHT_SLOT_IDS: readonly EquipmentSlotId[] = [
  'head_low',
  'weapon',
  'shield',
  'shoes',
  'acc2',
];

/** 裝備欄位的翻譯 key。 */
/** 欄位顯示名稱沿用裝備提示的共用對照表。 */
const SLOT_LABEL_KEYS = GEAR_SLOT_LABEL_KEYS;

/** 呈現裝備欄的品名與數值。空欄沒有裝備提示。 */
interface SlotCardVm {
  readonly id: EquipmentSlotId;
  readonly labelKey: string;
  readonly gear: GearInstance | null;
  readonly name: string;
  readonly tooltip: QualityTooltipContent | null;
  readonly rarityCls: string;
  readonly score: number;
  readonly filledCards: number;
  readonly maxCards: number;
  readonly socketText: string;
}

/** 呈現可放入選取欄位的裝備、比較分數及詳細提示。 */
interface CandidateGearVm {
  readonly gear: GearInstance;
  readonly name: string;
  readonly tooltip: QualityTooltipContent;
  readonly rarityCls: string;
  readonly score: number;
  readonly diff: number;
  readonly holder: string | null;
  readonly isEquippedHere: boolean;
}

/** 顯示已裝備欄與候選裝備，並從實際裝備資料提供比較與提示。 */
@Component({
  selector: 'ro-equip-tab',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ItemPagesComponent, RoGearIconComponent, NgTemplateOutlet, RoButtonDirective, RoQualityTooltipDirective, TranslatePipe, CharacterPaperdollComponent, DetailFooterComponent],
  templateUrl: './equip-tab.component.html',
  styleUrls: ['./equip-tab.component.css'],
})
/** 顯示角色裝備與背包，將換裝及插槽操作交由角色面板處理。 */
export class EquipTabComponent {
  private readonly manifestService = inject(AssetManifestService);
  private readonly i18n = inject(TranslateService);

  readonly character = input.required<Character>();
  readonly wornCosmetics = input<WornCosmetics>({});
  readonly stash = input.required<AccountStash>();
  /** 插卡時原地取代已穿戴詳情。 */
  readonly socketPanel = input<TemplateRef<unknown> | null>(null);
  readonly otherCharacters = input<
    readonly {
      readonly id: string;
      readonly name: string;
      readonly equipped: Readonly<Record<string, string>>;
    }[]
  >([]);

  readonly equipItem = output<{ readonly uid: string; readonly slotId: EquipmentSlotId }>();
  readonly unequipSlot = output<EquipmentSlotId>();
  readonly stripAll = output<void>();
  readonly stripEquippedCards = output<number>();
  readonly readGear = output<string>();
  readonly openSocketCards = output<string>();
  readonly openGearSockets = output<string>();
  readonly selectedSlotChanged = output<void>();

  readonly selectedSlot = signal<EquipmentSlotId>('weapon');
  readonly hoveredCandidateUid = signal<string | null>(null);

  readonly avatarDirection = signal(0);

  rotateAvatar(): void {
    this.avatarDirection.update((direction) => (direction + 1) % 8);
  }

  readonly equippedCardCount = computed(() => {
    const equipped = new Set(Object.values(this.character().equipped));
    return this.stash().inventory.reduce((count, gear) =>
      count + (equipped.has(gear.uid) ? gear.cards.filter(Boolean).length : 0), 0);
  });
  readonly selectedSlotLabelKey = computed(() => SLOT_LABEL_KEYS[this.selectedSlot()]);

  /** 由配裝與倉庫解析欄位的畫面資料。已裝備的提示使用該欄位。 */
  private buildSlotVm(slotId: EquipmentSlotId): SlotCardVm {
    const char = this.character();
    const uid = char.equipped[slotId];
    const gear = uid ? (this.stash().inventory.find((g) => g.uid === uid) ?? null) : null;
    if (!gear) {
      return {
        id: slotId,
        labelKey: SLOT_LABEL_KEYS[slotId],
        gear: null,
        name: '',
        tooltip: null,
        rarityCls: 'r0',
        score: 0,
        filledCards: 0,
        maxCards: 0,
        socketText: '',
      };
    }
    const filledCards = gear.cards.filter((c) => c !== null).length;
    const maxCards = getCardSlotCount(gear.itemId, gear.quality ?? 0, gear);
    const name = this.displayName(gear);
    return {
      id: slotId,
      labelKey: SLOT_LABEL_KEYS[slotId],
      gear,
      name,
      tooltip: this.gearTooltip(gear, slotId),
      rarityCls: getRarityByIndex(gear.quality ?? 0).cls,
      score: computeGearInstanceScore(gear, char.job),
      filledCards,
      maxCards,
      socketText: maxCards > 0 ? '◆'.repeat(filledCards) + '◇'.repeat(maxCards - filledCards) : '',
    };
  }

  readonly leftSlots = computed(() => LEFT_SLOT_IDS.map((id) => this.buildSlotVm(id)));
  readonly rightSlots = computed(() => RIGHT_SLOT_IDS.map((id) => this.buildSlotVm(id)));

  readonly currentEquippedGear = computed<GearInstance | null>(() => {
    const uid = this.character().equipped[this.selectedSlot()];
    if (!uid) return null;
    return this.stash().inventory.find((g) => g.uid === uid) ?? null;
  });

  readonly candidates = computed(() => {
    const char = this.character();
    const slotId = this.selectedSlot();
    const equippedSet = new Set(Object.values(char.equipped));

    return this.stash()
      .inventory.filter((gear) => {
        if (gear.owner && gear.owner !== char.id) return false;
        if (equippedSet.has(gear.uid)) return false;
        const def = getEquipmentById(gear.itemId);
        const job = char.promotion ?? char.job;
        return canEquipInSlot(def, slotId, job) && canJobEquipItem(job, gear.itemId);
      })
      .map(gear => ({ gear, score: computeGearInstanceScore(gear, char.job) }))
      .sort((a, b) => b.score - a.score);
  });

  readonly pager = itemPages(24, () => this.candidates().length, () => this.character().id + '/' + this.selectedSlot());
  /** 只替目前頁面建立屬性提示，避免替倉庫內每件裝備重算比較文字。 */
  readonly visibleCandidates = computed<readonly CandidateGearVm[]>(() => {
    const first = this.pager.offset();
    const current = this.currentEquippedGear();
    const char = this.character();
    const currentScore = current ? computeGearInstanceScore(current, char.job) : 0;
    return this.candidates().slice(first, first + this.pager.size).map(({ gear, score }) => ({
      gear, score, name: this.displayName(gear), tooltip: this.gearTooltip(gear, this.selectedSlot()),
      rarityCls: getRarityByIndex(gear.quality ?? 0).cls, diff: score - currentScore,
      holder: findOtherHolderName(gear.uid, char.id, this.otherCharacters()), isEquippedHere: false,
    }));
  });

  readonly comparedCandidate = computed<CandidateGearVm | null>(() => {
    const list = this.visibleCandidates();
    const hover = this.hoveredCandidateUid();
    if (hover) {
      const found = list.find((c) => c.gear.uid === hover);
      if (found) return found;
    }
    return null;
  });

  /** 對齊原作 `B7` / `T`：比對目前穿戴與候選裝備的基礎攻防及詞條差值，產出 Ganas（▲）／Pierdes（▼）。 */
  readonly comparisonDelta = computed<{ readonly gain: readonly string[]; readonly lose: readonly string[] } | null>(() => {
    const cand = this.comparedCandidate();
    if (!cand) return null;
    const cur = this.currentEquippedGear();
    /** 逐項加總相同屬性，保留完整精度直到比較結果顯示。 */
    const toMap = (gear: GearInstance | null): Map<string, number> => {
      const map = new Map<string, number>();
      if (!gear) return map;
      const base = computeRefinedBaseStats(gear);
      if (base.atk) map.set('ATK', base.atk);
      if (base.matk) map.set('MATK', base.matk);
      if (base.def) map.set('DEF', base.def);
      for (const { stat, value } of getGearStatEffects(gear)) {
        if (Number.isFinite(value) && value !== 0) {
          map.set(stat, (map.get(stat) ?? 0) + value);
        }
      }
      return map;
    };
    /** 基礎攻防沿用整數格式，詞綴差值以實際效果的單位顯示。 */
    const formatDelta = (key: string, absVal: number): string => key.toUpperCase() === key
      ? `+${Math.round(absVal)} ${key}`
      : formatGearStatEffect(key, absVal, (label) => this.i18n.t(label));
    const curMap = toMap(cur);
    const nextMap = toMap(cand.gear);
    const keys = new Set([...curMap.keys(), ...nextMap.keys()]);
    const gain: string[] = [];
    const lose: string[] = [];
    for (const key of keys) {
      const diff = (nextMap.get(key) ?? 0) - (curMap.get(key) ?? 0);
      if (Math.abs(diff) < 1e-6) continue;
      if (diff > 0) gain.push(formatDelta(key, diff));
      else lose.push(formatDelta(key, -diff));
    }
    return { gain, lose };
  });

  /** 清除上一欄位的詳情。重選同欄位時保留目前鑲嵌。 */
  selectSlot(slotId: EquipmentSlotId): void {
    if (slotId !== this.selectedSlot()) this.selectedSlotChanged.emit();
    this.selectedSlot.set(slotId);
    this.hoveredCandidateUid.set(null);
  }

  onSlotContextMenu(event: MouseEvent, slot: SlotCardVm): void {
    event.preventDefault();
    if (slot.gear) {
      this.unequipSlot.emit(slot.id);
    }
  }

  /** 從裝備列的鍵盤焦點觸發檢視。列內按鈕有各自的操作。 */
  activateCandidateFromKey(event: Event): void {
    if (event.target !== event.currentTarget) return;
    event.preventDefault();
    (event.currentTarget as HTMLElement).click();
  }

  onCandidateClick(cand: CandidateGearVm): void {
    this.hoveredCandidateUid.set(cand.gear.uid);
    if (cand.isEquippedHere) {
      this.readGear.emit(cand.gear.uid);
    }
  }

  onEquipCandidate(cand: CandidateGearVm): void {
    if (!cand.holder && !cand.isEquippedHere) {
      this.equipItem.emit({ uid: cand.gear.uid, slotId: this.selectedSlot() });
    }
  }


  displayName(gear: GearInstance): string {
    return formatKeyedGearName(gear, (key) => this.i18n.t(key), this.i18n.locale());
  }

  rarityClsOf(gear: GearInstance): string {
    return getRarityByIndex(gear.quality ?? 0).cls;
  }

  scoreOf(gear: GearInstance): number {
    return computeGearInstanceScore(gear, this.character().job);
  }

  filledCardCount(gear: GearInstance): number {
    return gear.cards.filter((c) => c !== null).length;
  }

  /** 檢查開孔及其他角色的穿戴限制。 */
  protected canEditSockets(gear: GearInstance): boolean {
    return canManageGearSockets(gear, this.character().id, this.otherCharacters());
  }

  maxCardSlots(gear: GearInstance): number {
    return getCardSlotCount(gear.itemId, gear.quality ?? 0, gear);
  }

  /** 格式化裝備品質及欄位。比較區預設使用目前選取的欄位。 */
  metaText(gear: GearInstance, slotId = this.selectedSlot()): string {
    const def = getEquipmentById(gear.itemId);
    const meta = gearMetaText(gear, (key) => this.i18n.translate(key), slotId, { hideTier: true });
    const rare = def?.rare ? ` · ${this.i18n.translate('equipment.panel.rare')}` : '';
    const starter = def?.starter ? ` · ${this.i18n.translate('equipment.panel.starterGear')}` : '';
    return `${meta}${rare}${starter}`;
  }

  /** 依欄位建立裝備提示。 */
  private gearTooltip(gear: GearInstance, slotId: EquipmentSlotId): QualityTooltipContent {
    return buildGearTooltip(gear, this.character().job, this.manifestService.manifest(),
      (key, args) => this.i18n.t(key, args), this.i18n.locale(), slotId);
  }

  /** 共用裝備欄詳情與滑鼠提示的圖示列和分數標籤。 */
  gearDetail(gear: GearInstance) {
    return buildGearDetailFooter(gear, this.scoreOf(gear), this.manifestService.manifest(),
      (key, args) => this.i18n.t(key, args), this.i18n.locale());
  }

  baseStatsSummary(gear: GearInstance): string {
    return gearBaseStatsSummary(gear);
  }

  /** 找到目前裝備按孔序組成的配方。 */
  runeWordFor(gear: GearInstance) {
    return matchRuneWord(gear);
  }

  /** 依目前配裝顯示出戰時採用的唯一配方。 */
  readonly activeWordUid = computed(() => {
    const character = this.character();
    return activeRuneWord(character.equipped, this.stash().inventory, character.runeWordChoice)?.uid;
  });

  /** 整理固定屬性、隨機屬性與實例已鑲嵌的符文效果。 */
  affixLines(gear: GearInstance) {
    return buildKeyedGearAffixLines(gear, (key, args) => this.i18n.t(key, args),
      (id) => getSkill(id) ? `skill.${localeKeySegment(id)}.name` : id);
  }

  /** 在裝備明細沿用裝備提示的屬性標記。 */
  readonly affixLineText = formatGearAffixLine;
}
