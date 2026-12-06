/**
 * 角色面板 — 裝備分頁（#cp-tab-equip）。
 * 3 欄佈局（左 5 格裝備、中紙娃娃預覽與一鍵全卸、右 5 格裝備）+ 下方當前裝備／比較／候選裝備清單。
 */

import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import type { AccountStash, GearInstance } from '@entities/account-stash';
import type { Character } from '@entities/character';
import type { WornCosmetics } from '@entities/cosmetics';
import { getJob } from '@entities/job';
import { CharacterPaperdollComponent } from '@features/manage-cosmetics';
import {
  EQUIPMENT_SLOTS,
  canEquipInSlot,
  computeRefinedBaseStats,
  formatItemDisplayName,
  getCardSlotCount,
  getEquipmentById,
  getRarityByIndex,
  type EquipmentSlotId,
  type GearAffix,
} from '@entities/item';
import { AssetManifestService, resolveManifestItemIconUrl } from '@shared/lib/assets';
import { TranslatePipe, TranslateService } from '@shared/lib/i18n';
import { RoButtonDirective } from '@shared/ui';
import {
  canJobEquipItem,
  computeGearInstanceScore,
  findOtherHolderName,
} from '../model/character-panel.rules';

const LEFT_SLOT_IDS: readonly EquipmentSlotId[] = [
  'head_top',
  'head_mid',
  'head_low',
  'armor',
  'garment',
];

const RIGHT_SLOT_IDS: readonly EquipmentSlotId[] = [
  'weapon',
  'shield',
  'shoes',
  'acc1',
  'acc2',
];

const SLOT_LABELS_ES: Readonly<Record<EquipmentSlotId, string>> = {
  head_top: 'Cabeza (arriba)',
  head_mid: 'Cabeza (medio)',
  head_low: 'Cabeza (abajo)',
  armor: 'Armadura',
  weapon: 'Arma',
  shield: 'Escudo',
  garment: 'Capa',
  shoes: 'Calzado',
  acc1: 'Accesorio',
  acc2: 'Accesorio',
};

interface SlotCardVm {
  readonly id: EquipmentSlotId;
  readonly labelKey: string;
  readonly gear: GearInstance | null;
  readonly name: string;
  readonly iconUrl: string | null;
  readonly rarityCls: string;
  readonly score: number;
  readonly filledCards: number;
  readonly maxCards: number;
}

interface CandidateGearVm {
  readonly gear: GearInstance;
  readonly name: string;
  readonly iconUrl: string | null;
  readonly rarityCls: string;
  readonly score: number;
  readonly diff: number;
  readonly holder: string | null;
  readonly isEquippedHere: boolean;
}

@Component({
  selector: 'ro-equip-tab',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RoButtonDirective, TranslatePipe, CharacterPaperdollComponent],
  template: `
    <div class="equip-layout">
      <div class="equip-col">
        @for (slot of leftSlots(); track slot.id) {
          <button
            type="button"
            class="equip-slot"
            [class.sel]="selectedSlot() === slot.id"
            [attr.data-slot]="slot.id"
            (click)="selectSlot(slot.id)"
            (contextmenu)="onSlotContextMenu($event, slot)"
          >
            <span class="ico">
              @if (slot.iconUrl) {
                <img [src]="slot.iconUrl" alt="" />
              }
            </span>
            <span class="slot-info">
              <span class="lbl">{{ slot.labelKey | translate }}</span>
              @if (slot.gear) {
                <span class="item-name" [class]="slot.rarityCls">{{ slot.name }}</span>
              } @else {
                <span class="item-empty">—</span>
              }
            </span>
            @if (slot.gear) {
              <span class="slot-gs">{{ slot.score }}</span>
            }
          </button>
        }
      </div>

      <div class="equip-center">
        <div class="avatar-stage">
          <div class="avatar-name">{{ character().name }}</div>
          <div class="avatar-job">{{ jobName() | translate }}</div>
          <button class="avatar-turn" type="button" [attr.aria-label]="'Clic para girar' | translate" (click)="rotateAvatar()">
            <ro-character-paperdoll [character]="character()" [inventory]="stash().inventory"
              [worn]="wornCosmetics()" [direction]="avatarDirection()" />
          </button>
        </div>
        @if (hasAnyEquipped()) {
          <button
            type="button"
            roButton
            size="small"
            (click)="stripAll.emit()"
          >
            {{ 'Quitar' | translate }} ({{ equippedCount() }})
          </button>
        }
        @if (equippedCardCount(); as count) {
          <button type="button" roButton size="small" data-testid="strip-equipped-cards"
            (click)="stripEquippedCards.emit(count)">
            {{ 'Quitar todas las cartas' | translate }}
          </button>
        }
      </div>

      <div class="equip-col">
        @for (slot of rightSlots(); track slot.id) {
          <button
            type="button"
            class="equip-slot"
            [class.sel]="selectedSlot() === slot.id"
            [attr.data-slot]="slot.id"
            (click)="selectSlot(slot.id)"
            (contextmenu)="onSlotContextMenu($event, slot)"
          >
            <span class="ico">
              @if (slot.iconUrl) {
                <img [src]="slot.iconUrl" alt="" />
              }
            </span>
            <span class="slot-info">
              <span class="lbl">{{ slot.labelKey | translate }}</span>
              @if (slot.gear) {
                <span class="item-name" [class]="slot.rarityCls">{{ slot.name }}</span>
              } @else {
                <span class="item-empty">—</span>
              }
            </span>
            @if (slot.gear) {
              <span class="slot-gs">{{ slot.score }}</span>
            }
          </button>
        }
      </div>
    </div>

    <div class="eq-work">
      <div class="inv-box">
        <div class="box-title">{{ selectedSlotLabelKey() | translate }}</div>
        @if (currentEquippedGear(); as eq) {
          <div class="gear-detail">
            <div class="gear-head">
              <b [class]="rarityClsOf(eq)">{{ displayName(eq) }}</b>
              <span class="gs-pill">GS {{ scoreOf(eq) }}</span>
            </div>
            <div class="gear-stats">{{ baseStatsSummary(eq) }}</div>
            <div class="gear-cards">
              {{ 'Cartas' | translate }}: {{ filledCardCount(eq) }}/{{ maxCardSlots(eq) }}
            </div>
            <div class="gear-actions">
              <button
                type="button"
                roButton
                size="small"
                (click)="unequipSlot.emit(selectedSlot())"
              >
                {{ 'Quitar' | translate }}
              </button>
              @if (maxCardSlots(eq) > 0) {
                <button
                  type="button"
                  roButton
                  size="small"
                  variant="primary"
                  (click)="openSocketCards.emit(eq.uid)"
                >
                  {{ 'Encajar cartas' | translate }}
                </button>
              }
            </div>
          </div>
        } @else {
          <div class="muted-empty">—</div>
        }
      </div>

      <div class="inv-box">
        <div class="box-title">{{ 'Comparación' | translate }}</div>
        @if (comparedCandidate(); as cand) {
          <div class="gear-detail">
            <div class="gear-head">
              <b [class]="cand.rarityCls">{{ cand.name }}</b>
              <span
                class="diff-pill"
                [class.pos]="cand.diff > 0"
                [class.neg]="cand.diff < 0"
              >
                {{ cand.diff > 0 ? '+' : '' }}{{ cand.diff }}
              </span>
            </div>
            <div class="gear-stats">{{ baseStatsSummary(cand.gear) }}</div>
            <div class="gear-actions">
              <button
                type="button"
                roButton
                size="small"
                variant="primary"
                [disabled]="!!cand.holder || cand.isEquippedHere"
                (click)="equipItem.emit({ uid: cand.gear.uid, slotId: selectedSlot() })"
              >
                {{ 'Equipar' | translate }}
              </button>
            </div>
          </div>
        } @else {
          <div class="muted-empty">—</div>
        }
      </div>

      <div class="inv-box">
        <div class="box-title">{{ 'Inventario' | translate }} ({{ candidates().length }})</div>
        <div class="cand-list">
          @for (cand of candidates(); track cand.gear.uid) {
            <button
              type="button"
              class="cand-row"
              [class.sel]="hoveredCandidateUid() === cand.gear.uid"
              [disabled]="!!cand.holder"
              (mouseenter)="hoveredCandidateUid.set(cand.gear.uid)"
              (focus)="hoveredCandidateUid.set(cand.gear.uid)"
              (click)="onCandidateClick(cand)"
            >
              <span class="cand-ico">
                @if (cand.iconUrl) {
                  <img [src]="cand.iconUrl" alt="" />
                }
              </span>
              <span class="cand-name" [class]="cand.rarityCls">{{ cand.name }}</span>
              <span
                class="cand-diff"
                [class.pos]="cand.diff > 0"
                [class.neg]="cand.diff < 0"
              >
                {{ cand.score }}
              </span>
            </button>
          } @empty {
            <div class="muted-empty">—</div>
          }
        </div>
      </div>
    </div>
  `,
  styles: `
    .equip-layout {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 10px;
      align-items: stretch;
      margin-bottom: 10px;
    }

    .equip-col {
      display: flex;
      flex-direction: column;
      gap: 5px;
    }

    .equip-slot {
      display: flex;
      align-items: center;
      gap: 8px;
      min-height: 42px;
      padding: 4px 8px 4px 5px;
      cursor: pointer;
      background: #fff;
      border: 1px solid var(--ro-line);
      border-radius: 10px;
      text-align: left;
      font: inherit;
      color: var(--ro-text);
      transition: border-color 0.12s, box-shadow 0.12s;
    }

    .equip-slot:hover,
    .equip-slot.sel {
      border-color: var(--ro-blue-1);
      box-shadow: 0 0 0 2px rgba(111, 143, 216, 0.25);
    }

    .equip-slot.sel {
      background: #f1f5ff;
    }

    .equip-slot .ico {
      width: 32px;
      height: 32px;
      flex: none;
      display: flex;
      align-items: center;
      justify-content: center;
      background: var(--ro-slot);
      border: 1px solid var(--ro-slot-border);
      border-radius: 8px;
    }

    .equip-slot .ico img {
      width: 24px;
      height: 24px;
      image-rendering: pixelated;
    }

    .equip-slot .ico:empty {
      background: var(--ro-panel-2);
      border: 1px dashed #b8c2dc;
    }

    .slot-info {
      display: flex;
      flex-direction: column;
      min-width: 0;
      flex: 1;
    }

    .lbl {
      font-size: var(--fs-xs);
      color: var(--ro-muted);
      line-height: 1.1;
    }

    .item-name {
      font-size: var(--fs-sm);
      font-weight: 800;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .item-empty {
      font-size: var(--fs-xs);
      color: var(--ro-muted);
    }

    .slot-gs {
      font-size: var(--fs-xs);
      font-weight: 900;
      color: var(--ro-blue-2);
      padding: 1px 6px;
      border-radius: 8px;
      background: var(--ro-panel-2);
    }

    .equip-center {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 8px;
      padding: 10px;
      border-radius: 12px;
      background: linear-gradient(180deg, #eef3fc, #dfe8f8);
      border: 1px solid var(--ro-line);
    }

    .avatar-stage {
      text-align: center;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 4px;
    }

    .avatar-turn { border:0; background:transparent; padding:0; max-width:100%; }

    .avatar-name {
      font-weight: 900;
      color: var(--ro-blue-3);
      font-size: var(--fs-md);
    }

    .avatar-job {
      font-size: var(--fs-xs);
      color: var(--ro-muted);
      font-weight: 800;
    }


    .eq-work {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 10px;
      align-items: start;
    }

    .inv-box {
      padding: 10px;
      border-radius: 12px;
      background: #fff;
      border: 1px solid var(--ro-line);
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    .box-title {
      font-weight: 900;
      color: var(--ro-blue-3);
      font-size: var(--fs-sm);
      border-bottom: 1px solid var(--ro-line);
      padding-bottom: 4px;
    }

    .gear-detail {
      display: flex;
      flex-direction: column;
      gap: 6px;
      font-size: var(--fs-sm);
    }

    .gear-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
    }

    .gs-pill,
    .diff-pill {
      font-size: var(--fs-xs);
      font-weight: 900;
      padding: 1px 7px;
      border-radius: 999px;
      background: var(--ro-panel-2);
    }

    .diff-pill.pos,
    .cand-diff.pos {
      color: var(--ro-green);
    }

    .diff-pill.neg,
    .cand-diff.neg {
      color: var(--ro-red);
    }

    .gear-stats,
    .gear-cards {
      font-size: var(--fs-xs);
      color: var(--ro-muted);
    }

    .gear-actions {
      display: flex;
      gap: 6px;
      flex-wrap: wrap;
    }

    .cand-list {
      display: flex;
      flex-direction: column;
      gap: 4px;
      max-height: 220px;
      overflow-y: auto;
    }

    .cand-row {
      display: flex;
      align-items: center;
      gap: 6px;
      padding: 4px 6px;
      border-radius: 8px;
      border: 1px solid var(--ro-line);
      background: var(--ro-panel);
      cursor: pointer;
      font: inherit;
      font-size: var(--fs-xs);
      text-align: left;
    }

    .cand-row:hover,
    .cand-row.sel {
      border-color: var(--ro-blue-1);
      background: #eef3ff;
    }

    .cand-ico {
      width: 24px;
      height: 24px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      flex: none;
    }

    .cand-ico img {
      width: 20px;
      height: 20px;
      image-rendering: pixelated;
    }

    .cand-name {
      flex: 1;
      font-weight: 800;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .cand-diff {
      font-weight: 900;
    }

    .muted-empty {
      color: var(--ro-muted);
      font-size: var(--fs-sm);
    }

    .r0 { color: #39445e; }
    .r1 { color: #1b8c62; }
    .r2 { color: #2464a3; }
    .r3 { color: #7c2fb3; }
    .r4 { color: #c96c0e; }
    .r5 { color: #c4232c; }

    @media (max-width: 720px) {
      .equip-layout,
      .eq-work {
        grid-template-columns: 1fr;
      }
    }
  `,
})
export class EquipTabComponent {
  private readonly manifestService = inject(AssetManifestService);
  private readonly i18n = inject(TranslateService);

  readonly character = input.required<Character>();
  readonly wornCosmetics = input<WornCosmetics>({});
  readonly stash = input.required<AccountStash>();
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

  readonly selectedSlot = signal<EquipmentSlotId>('weapon');
  readonly hoveredCandidateUid = signal<string | null>(null);

  readonly avatarDirection = signal(0);
  readonly jobName = computed(() => {
    const character = this.character();
    const job = getJob(character.promotion ?? character.job);
    return (character.look.gender === 'f' ? job?.nameF : undefined) ?? job?.name ?? character.job;
  });

  rotateAvatar(): void {
    this.avatarDirection.update((direction) => (direction + 1) % 8);
  }

  readonly equippedCount = computed(() => Object.keys(this.character().equipped).length);
  readonly hasAnyEquipped = computed(() => this.equippedCount() > 0);
  readonly equippedCardCount = computed(() => {
    const equipped = new Set(Object.values(this.character().equipped));
    return this.stash().inventory.reduce((count, gear) =>
      count + (equipped.has(gear.uid) ? gear.cards.filter(Boolean).length : 0), 0);
  });
  readonly selectedSlotLabelKey = computed(() => SLOT_LABELS_ES[this.selectedSlot()]);

  private buildSlotVm(slotId: EquipmentSlotId): SlotCardVm {
    const char = this.character();
    const uid = char.equipped[slotId];
    const gear = uid ? (this.stash().inventory.find((g) => g.uid === uid) ?? null) : null;
    const manifest = this.manifestService.manifest();
    if (!gear) {
      return {
        id: slotId,
        labelKey: SLOT_LABELS_ES[slotId],
        gear: null,
        name: '',
        iconUrl: null,
        rarityCls: 'r0',
        score: 0,
        filledCards: 0,
        maxCards: 0,
      };
    }
    return {
      id: slotId,
      labelKey: SLOT_LABELS_ES[slotId],
      gear,
      name: this.displayName(gear),
      iconUrl: manifest ? resolveManifestItemIconUrl(manifest, gear.itemId) : null,
      rarityCls: getRarityByIndex(gear.quality ?? 0).cls,
      score: computeGearInstanceScore(gear, char.job),
      filledCards: gear.cards.filter((c) => c !== null).length,
      maxCards: getCardSlotCount(gear.itemId, gear.quality ?? 0),
    };
  }

  readonly leftSlots = computed(() => LEFT_SLOT_IDS.map((id) => this.buildSlotVm(id)));
  readonly rightSlots = computed(() => RIGHT_SLOT_IDS.map((id) => this.buildSlotVm(id)));

  readonly currentEquippedGear = computed<GearInstance | null>(() => {
    const uid = this.character().equipped[this.selectedSlot()];
    if (!uid) return null;
    return this.stash().inventory.find((g) => g.uid === uid) ?? null;
  });

  readonly candidates = computed<readonly CandidateGearVm[]>(() => {
    const char = this.character();
    const slotId = this.selectedSlot();
    const current = this.currentEquippedGear();
    const currentScore = current ? computeGearInstanceScore(current, char.job) : 0;
    const manifest = this.manifestService.manifest();
    const others = this.otherCharacters();

    return this.stash()
      .inventory.filter((gear) => {
        if (gear.owner && gear.owner !== char.id) return false;
        const def = getEquipmentById(gear.itemId);
        return canEquipInSlot(def, slotId) && canJobEquipItem(char.job, gear.itemId);
      })
      .map((gear) => {
        const score = computeGearInstanceScore(gear, char.job);
        return {
          gear,
          name: this.displayName(gear),
          iconUrl: manifest ? resolveManifestItemIconUrl(manifest, gear.itemId) : null,
          rarityCls: getRarityByIndex(gear.quality ?? 0).cls,
          score,
          diff: score - currentScore,
          holder: findOtherHolderName(gear.uid, char.id, others),
          isEquippedHere: current?.uid === gear.uid,
        };
      })
      .sort((a, b) => b.score - a.score);
  });

  readonly comparedCandidate = computed<CandidateGearVm | null>(() => {
    const list = this.candidates();
    const hover = this.hoveredCandidateUid();
    if (hover) {
      const found = list.find((c) => c.gear.uid === hover);
      if (found) return found;
    }
    return list.find((c) => !c.isEquippedHere) ?? list[0] ?? null;
  });

  selectSlot(slotId: EquipmentSlotId): void {
    this.selectedSlot.set(slotId);
    this.hoveredCandidateUid.set(null);
  }

  onSlotContextMenu(event: MouseEvent, slot: SlotCardVm): void {
    event.preventDefault();
    if (slot.gear) {
      this.unequipSlot.emit(slot.id);
    }
  }

  onCandidateClick(cand: CandidateGearVm): void {
    this.hoveredCandidateUid.set(cand.gear.uid);
    if (!cand.holder && !cand.isEquippedHere) {
      this.equipItem.emit({ uid: cand.gear.uid, slotId: this.selectedSlot() });
    } else if (cand.isEquippedHere) {
      this.readGear.emit(cand.gear.uid);
    }
  }

  displayName(gear: GearInstance): string {
    return formatItemDisplayName({
      itemId: gear.itemId,
      refine: gear.refine,
      affixes: gear.affixes as readonly GearAffix[] | undefined,
    }, (key) => this.i18n.translate(key), this.i18n.locale());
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

  maxCardSlots(gear: GearInstance): number {
    return getCardSlotCount(gear.itemId, gear.quality ?? 0);
  }

  baseStatsSummary(gear: GearInstance): string {
    const s = computeRefinedBaseStats(gear);
    const parts: string[] = [];
    if (s.atk > 0) parts.push(`ATK ${s.atk}`);
    if (s.matk > 0) parts.push(`MATK ${s.matk}`);
    if (s.def > 0) parts.push(`DEF ${s.def}`);
    return parts.join(' · ') || '—';
  }

  readonly allSlotCount = EQUIPMENT_SLOTS.length;
}
