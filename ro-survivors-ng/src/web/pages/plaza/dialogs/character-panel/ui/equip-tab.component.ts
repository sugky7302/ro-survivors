/**
 * 角色面板 — 裝備分頁（#cp-tab-equip）。
 * 對齊原作 main-B5fPZH1M.js 的 `z()` / `D()` / `R()`：
 * 左 5 格（頭頂、頭中、護甲、披肩、飾品）、右 5 格（頭下、武器、盾牌、鞋子、飾品）、
 * 左欄為紙娃娃與裝備欄、下接角色六項屬性；右側為「目前裝備／換裝比較」，下方為可替換裝備。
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
import { formatRewardPercent } from './stat-tooltip';
import { gearStatTotals } from './gear-comparison';
import { ItemPagesComponent, itemPages } from './item-pages.component';
import { NgTemplateOutlet } from '@angular/common';
import type { AccountStash, GearInstance, WornCosmetics } from '@game/inventory';
import { PRIMARY_STATS, type Character } from '@game/characters';
import {
  canEquipInSlot, computeDerivedCombatStats, equipGearItem, getCardSlotCount,
  getEquipmentById, canJobEquipItem, findOtherHolderName, canManageGearSockets,
} from '@game/equipment';
import {
  buildKeyedGearAffixLines, formatGearAffixLine, formatGearStatEffect, formatKeyedGearName, gearAffixOrder,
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

/** 沿用裝備提示的部位名稱，並在可分別穿戴的飾品欄標示編號。 */
const SLOT_LABEL_KEYS = {
  ...GEAR_SLOT_LABEL_KEYS,
  acc1: 'character.inventory.browse.acc1',
  acc2: 'character.inventory.browse.acc2',
};

/** 呈現裝備欄的圖示、品名與提示。空欄沒有裝備提示。 */
interface SlotCardVm {
  readonly id: EquipmentSlotId;
  readonly labelKey: string;
  readonly gear: GearInstance | null;
  readonly name: string;
  readonly tooltip: QualityTooltipContent | null;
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

/** 基礎攻防在比較列中的固定順序。 */
const BASE_STAT_KEYS: readonly string[] = ['ATK', 'MATK', 'DEF'];

/** 一項有差異的屬性。現值與候選值各自包含數字與屬性名稱。 */
interface ComparisonRowVm {
  readonly current: string;
  readonly next: string;
  readonly delta: string;
  readonly up?: boolean;
}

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
  readonly stripGearCards = output<string>();
  readonly readGear = output<string>();
  readonly openSocketCards = output<string>();
  readonly selectedSlotChanged = output<void>();

  readonly selectedSlot = signal<EquipmentSlotId>('weapon');
  readonly hoveredCandidateUid = signal<string | null>(null);

  readonly avatarDirection = signal(0);
  protected readonly primaryStats = PRIMARY_STATS;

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
      return { id: slotId, labelKey: SLOT_LABEL_KEYS[slotId], gear: null, name: '', tooltip: null };
    }
    return {
      id: slotId,
      labelKey: SLOT_LABEL_KEYS[slotId],
      gear,
      name: this.displayName(gear),
      tooltip: this.gearTooltip(gear, slotId),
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

  readonly pager = itemPages(4, () => this.candidates().length, () => this.character().id + '/' + this.selectedSlot());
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

  /** 目前穿戴與候選裝備的差異屬性。基礎攻防排在詞條之前。 */
  readonly comparisonRows = computed<readonly ComparisonRowVm[]>(() => {
    const cand = this.comparedCandidate();
    if (!cand) return [];
    const current = gearStatTotals(this.currentEquippedGear());
    const next = gearStatTotals(cand.gear);
    /** 基礎攻防優先，其餘依共用詞綴順序排列。 */
    const order = (key: string) => BASE_STAT_KEYS.includes(key)
      ? BASE_STAT_KEYS.indexOf(key) : BASE_STAT_KEYS.length + gearAffixOrder(key);
    const hasGearDiscovery = current.has('discovery') || next.has('discovery');
    current.delete('discovery');
    next.delete('discovery');
    const rows: ComparisonRowVm[] = [...new Set([...current.keys(), ...next.keys()])]
      .map((key) => ({ key, from: current.get(key) ?? 0, to: next.get(key) ?? 0 }))
      .filter(({ from, to }) => Math.abs(to - from) >= 1e-6)
      .sort((a, b) => order(a.key) - order(b.key))
      .map(({ key, from, to }) => {
        const up = to > from;
        // 差值欄只取數量與單位，屬性名稱已在左側兩欄。
        const amount = this.statText(key, Math.abs(to - from)).match(/\d+(?:[.,]\d+)?\s*%?/)?.[0];
        return {
          current: this.statText(key, from), next: this.statText(key, to), up,
          delta: amount ? `${up ? '+' : '−'}${amount}` : up ? '▲' : '▼',
        };
      });
    const character = this.character();
    const stash = this.stash();
    const equipped = equipGearItem(character, stash, cand.gear.uid, this.selectedSlot(), this.otherCharacters());
    if (!equipped.ok) return rows;
    const before = Number(computeDerivedCombatStats(character, stash).discoveryPct.toFixed(1));
    const after = Number(computeDerivedCombatStats(equipped.character, stash).discoveryPct.toFixed(1));
    const from = formatRewardPercent(before);
    const to = formatRewardPercent(after);
    if (hasGearDiscovery || from !== to) {
      const label = this.i18n.t('character.stats.dropDiscovery.title');
      rows.push({
        current: from + ' ' + label, next: to + ' ' + label,
        delta: from === to ? '—' : formatRewardPercent(after - before).replace('-', '−'),
        up: from === to ? undefined : after > before,
      });
    }
    return rows;
  });

  /** 將數值與屬性名稱格式化為單一字串。基礎攻防取整數。 */
  private statText(key: string, value: number): string {
    const text = BASE_STAT_KEYS.includes(key)
      ? `+${Math.round(Math.abs(value))} ${key}`
      : formatGearStatEffect(key, Math.abs(value), (k) => this.i18n.t(k));
    return value < 0 ? text.replace('+', '−') : text;
  }

  /** 已穿戴裝備的詳情。空孔合併成一個數量，避免多孔裝備擠壓操作列。 */
  readonly equippedDetail = computed(() => {
    const gear = this.currentEquippedGear();
    if (!gear) return null;
    const footer = this.gearDetail(gear);
    const rows = footer.rows.filter((row) => row.filled);
    const base = this.baseStatsSummary(gear);
    const baseLines = base ? base.split(' · ') : [];
    const affixes = this.affixLines(gear);
    return {
      gear,
      score: footer.badge,
      footer: { rows },
      emptySockets: footer.rows.length - rows.length,
      baseLines,
      affixes,
      attributeCount: baseLines.length + affixes.length,
    };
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
    return buildGearTooltip(gear, this.character().promotion ?? this.character().job, this.manifestService.manifest(),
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

  /** 整理固定屬性、隨機屬性。 */
  affixLines(gear: GearInstance) {
    return buildKeyedGearAffixLines(gear, (key, args) => this.i18n.t(key, args),
      (id) => getSkill(id) ? `skill.${localeKeySegment(id)}.name` : id);
  }

  /** 在裝備明細沿用裝備提示的屬性標記。 */
  readonly affixLineText = formatGearAffixLine;
}
