/**
 * 角色配裝方案對話框（對應原作 #presets / Kafra de presets）。
 * 提供每角色五個槽位的儲存（含覆寫確認）、載入、重新命名、清空與缺件警示顯示。
 */

import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import type { AccountStash, WornCosmetics } from '@game/inventory';
import { getJob, jobTranslationKey } from '@game/jobs';
import { ACTIVE_SKILL_SPECS } from '@game/skills';
import { PRIMARY_STATS, type Character } from '@game/characters';
import { EQUIPMENT_SLOTS } from '@game/items';
import { equipmentNameKey } from '@web/ui/item';
import { TranslatePipe, TranslateService } from '@web/adapters/locale';
import { RoGearIconComponent, OverlayService, RoButtonDirective, RoWindowComponent } from '@web/ui/controls';
import { LocalPresetRepository } from '@web/adapters/loadout-presets';
import {
  previewExpedition, applyLoadoutPreset, captureLoadoutPreset, type ApplyPresetContext, type ApplyPresetResult,
  PRESET_SLOT_INDICES, MAX_PRESET_SLOTS, type PresetSlotIndex, type LoadoutPresetSlot, type PresetWarning,
} from '@game/equipment';

/** 已儲存的裝備圖示。庫存缺件時保留原本的物品編號。 */
interface PresetGearIconVm {
  readonly uid: string;
  readonly itemId: number;
  readonly quality?: number;
  readonly nameKey: string;
  readonly gone: boolean;
}

/** 單一方案的標題、裝備預覽及可用操作。 */
interface PresetSlotCardVm {
  readonly index: PresetSlotIndex;
  readonly slot: LoadoutPresetSlot | null;
  readonly title: string;
  readonly savedDate: string;
  readonly gearIcons: readonly PresetGearIconVm[];
  readonly statSummary: string;
  readonly talentPoints: number;
  readonly missing?: boolean;
  readonly comparison?: string;
}

/** 編輯角色的配裝方案。已移出庫存的裝備保留缺件提示。 */
@Component({
  selector: 'ro-loadout-presets-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RoGearIconComponent, RoWindowComponent, RoButtonDirective, TranslatePipe],
  template: `
    <div class="overlay preset-backdrop" data-click-audio-exception="backdrop" (click)="onBackdropClick($event)">
      <ro-window
        class="chronicle-window"
        [windowTitle]="'npc.names.kafra' | translate"
        [closable]="true"
        [closeLabel]="'global.close' | translate"
        (closed)="closed.emit()"
      >
        <p class="ps-help">{{ 'npc.kafra.capacity' | translate: { count: capacity } }}</p>
        <p class="ps-meta">{{ currentSummary() }}</p>
        <div class="ps-list">
          @for (card of slotVms(); track card.index) {
            <article class="ps-card" [class.empty]="!card.slot" [attr.data-slot]="card.index">
              <header class="ps-head">
                @if (editingSlot() === card.index) {
                  <input
                    type="text"
                    class="ps-name-input"
                    maxlength="32"
                    [value]="editingName()"
                    (input)="onNameInput($event)"
                    (keydown.enter)="commitRename(card.index)"
                    (keydown.escape)="cancelRename($event)"
                  />
                  <button
                    type="button"
                    roButton
                    size="small"
                    variant="primary"
                    (click)="commitRename(card.index)"
                  >
                    {{ 'npc.kafra.save' | translate }}
                  </button>
                  <button
                    type="button"
                    roButton
                    size="small"
                    (click)="cancelRename()"
                  >
                    {{ 'global.close' | translate }}
                  </button>
                } @else {
                  <b class="ps-title">{{ card.title }}</b>
                  @if (card.slot) {
                    <button
                      type="button"
                      class="ps-pen"
                      [attr.aria-label]="'npc.kafra.rename' | translate"
                      (click)="startRename(card.index, card.slot.name)"
                    >
                      ✎
                    </button>
                    <span class="ps-date">{{ card.savedDate }}</span>
                  }
                }
              </header>

              @if (card.slot) {
                <div class="ps-gear">
                  @for (g of card.gearIcons; track g.uid) {
                    <ro-gear-icon class="ps-gear-item" [class.gone]="g.gone" [itemId]="g.itemId"
                      [quality]="g.quality" [label]="g.nameKey | translate" size="small" />
                  }
                </div>
                <div class="ps-meta">
                  <span>{{ card.comparison }}</span>
                  @if (card.missing) { <b>{{ 'character.expedition.missing' | translate }}</b> }
                  <span>{{ card.statSummary }}</span>
                  <span>·</span>
                  <span>{{ 'npc.kafra.job' | translate }}: {{ card.talentPoints }}</span>
                  @if (card.slot.data.p) {
                    <span>·</span>
                    <span>{{ 'npc.kafra.pets' | translate }}: {{ card.slot.data.p }}</span>
                  }
                </div>
              } @else {
                <div class="ps-empty-hint">{{ 'npc.kafra.empty' | translate }}</div>
              }

              <footer class="ps-actions">
                <button
                  type="button"
                  roButton
                  size="small"
                  variant="primary"
                  [disabled]="!card.slot"
                  data-action="load"
                  (click)="onLoad(card.index)"
                >
                  {{ 'npc.kafra.load' | translate }}
                </button>
                <button
                  type="button"
                  roButton
                  size="small"
                  data-action="save"
                  (click)="onSave(card.index)"
                >
                  {{ 'npc.kafra.save' | translate }}
                </button>
                @if (card.slot) {
                  <button
                    type="button"
                    roButton
                    size="small"
                    data-action="clear"
                    (click)="onClear(card.index)"
                  >
                    {{ 'npc.kafra.clear' | translate }}
                  </button>
                }
              </footer>
            </article>
          }
        </div>

        @if (warnings().length > 0) {
          <div class="info-panel ps-note" role="status">
            @for (warn of warnings(); track $index) {
              <div class="ro-shortage">{{ warn.key | translate: warn.args }}</div>
            }
          </div>
        }

        <div roWindowFooter class="btn-row pad">
          <span class="spacer"></span>
          <button type="button" roButton (click)="closed.emit()">
            {{ 'global.close' | translate }}
          </button>
        </div>
      </ro-window>
    </div>
  `,
  styles: `
    .preset-backdrop {
      z-index: 45;
    }

    .chronicle-window {
      width: min(560px, calc(100vw - 24px));
      max-height: calc(100dvh - 32px);
    }

    .ps-help { margin: 0 0 8px; }
    .ps-list {
      display: flex;
      flex-direction: column;
      gap: 10px;
    }

    .ps-card {
      padding: 10px 12px;
      border-radius: 12px;
      background: var(--ro-surface);
      border: 1px solid var(--ro-line);
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    .ps-card.empty {
      background: var(--ro-panel-2);
    }

    .ps-head {
      display: flex;
      align-items: center;
      gap: 6px;
      flex-wrap: wrap;
    }

    .ps-title {
      color: var(--ro-blue-3);
      font-size: var(--fs-md);
      font-weight: 900;
    }

    .ps-pen {
      border: 0;
      background: transparent;
      color: var(--ro-blue-2);
      cursor: pointer;
      font-size: 13px;
      padding: 2px 6px;
      border-radius: 6px;
    }

    .ps-pen:hover {
      background: var(--ro-panel-2);
    }

    .ps-date {
      margin-left: auto;
      font-size: var(--fs-xs);
      color: var(--ro-muted);
    }

    .ps-name-input {
      flex: 1;
      min-width: 120px;
      padding: 3px 8px;
      border-radius: 8px;
      border: 1px solid var(--ro-blue-1);
      font: inherit;
      font-size: var(--fs-sm);
    }

    .ps-gear {
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
    }

    .ps-gear-item { --gear-icon-size: 28px; }

    .ps-gear-item.gone {
      opacity: 0.35;
      filter: grayscale(1);
      border-style: dashed;
      border-color: var(--ro-red);
    }

    .ps-meta {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      font-size: var(--fs-xs);
      color: var(--ro-muted);
      font-weight: 700;
    }

    .ps-empty-hint {
      font-size: var(--fs-sm);
      color: var(--ro-muted);
    }

    .ps-actions {
      display: flex;
      gap: 6px;
      flex-wrap: wrap;
    }

    .ps-note {
      margin-top: 10px;
      padding: 8px 12px;
      border-radius: 10px;
      background: light-dark(#fff6e6, var(--ro-warm-panel));
      border: 1px solid light-dark(#e7c98a, var(--ro-border));
      color: light-dark(#7c4d00, #f2cb8d);
      font-size: var(--fs-sm);
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
  `,
})
export class LoadoutPresetsDialogComponent {
  private readonly repo = inject(LocalPresetRepository);
  private readonly overlay = inject(OverlayService);
  private readonly i18n = inject(TranslateService);

  readonly character = input.required<Character>();
  private readonly characterId = computed(() => this.character().id);
  readonly stash = input.required<AccountStash>();
  readonly wornCosmetics = input<WornCosmetics>({});
  readonly applyContext = input<ApplyPresetContext>({});

  readonly applied = output<ApplyPresetResult>();
  readonly closed = output<void>();

  readonly capacity = MAX_PRESET_SLOTS;
  readonly slots = signal<readonly (LoadoutPresetSlot | null)[]>([]);
  readonly warnings = signal<readonly PresetWarning[]>([]);
  readonly editingSlot = signal<PresetSlotIndex | null>(null);
  readonly editingName = signal<string>('');

  /** 切換角色時清除編輯狀態，讀取失敗時不顯示前一名角色的資料。 */
  constructor() {
    effect(() => {
      const charId = this.characterId();
      this.slots.set([]);
      this.withStorage(() => this.slots.set(this.repo.listForCharacter(charId)));
      this.editingSlot.set(null);
    });
  }

  readonly currentSummary = computed(() => this.summary(this.character(), this.stash()));

  /** 只比較可實際套用的裝備與技能，缺件不計入加級。 */
  private summary(character: Character, stash: AccountStash): string {
    const job = getJob(character.promotion ?? character.job);
    const { pool, spent } = previewExpedition(character, stash);
    const core = ACTIVE_SKILL_SPECS[character.expedition?.core ?? ''];
    const extras = pool.filter(skill => skill.level || skill.rune)
      .map(skill => this.i18n.translate(skill.name) + ' +' + skill.level + (skill.rune ? ' ✓' : ''));
    return [
      job ? this.i18n.translate(jobTranslationKey(job, 'name')) : character.job,
      'Base ' + character.level + ' / Job ' + character.jobLevel,
      this.i18n.translate('character.expedition.points') + ' ' + spent + ' / ' + Math.max(0, character.jobLevel - spent),
      this.i18n.translate('character.expedition.core') + ' ' + this.i18n.translate(core?.name ?? 'character.expedition.none'),
      this.i18n.translate('character.expedition.banned') + ' ' + (character.expedition?.banished?.length ?? 0),
      this.i18n.translate('character.expedition.rune') + ' ' + pool.filter(skill => skill.rune).length,
      ...extras,
    ].join(' · ');
  }

  readonly slotVms = computed<readonly PresetSlotCardVm[]>(() => {
    const inventory = new Map(this.stash().inventory.map((gear) => [gear.uid, gear]));
    const list = this.slots();

    return PRESET_SLOT_INDICES.map((index) => {
      const slot = list[index] ?? null;
      const title = slot?.name || this.i18n.translate('npc.kafra.slotName', { n: index + 1 });
      if (!slot) {
        return {
          index,
          slot: null,
          title,
          savedDate: '',
          gearIcons: [],
          statSummary: '',
          talentPoints: 0,
        };
      }
      const gearIcons: PresetGearIconVm[] = [];
      for (const eqSlot of EQUIPMENT_SLOTS) {
        const pair = slot.data.e[eqSlot.id];
        if (!pair) continue;
        const [uid, itemId] = pair;
        gearIcons.push({
          uid,
          itemId,
          quality: inventory.get(uid)?.quality,
          nameKey: equipmentNameKey(itemId),
          gone: !inventory.has(uid),
        });
      }
      const statSummary = PRIMARY_STATS.map(
        (stat, idx) => `${stat.toUpperCase()} ${slot.data.s[idx] ?? 1}`,
      ).join(' · ');
      const talentPoints = Object.values(slot.data.t).reduce((sum, n) => sum + n, 0);
      const projected = applyLoadoutPreset(this.character(), this.stash(), slot.data, this.applyContext());
      const savedDate = new Date(slot.at).toLocaleDateString();

      return {
        index,
        slot,
        title,
        savedDate,
        gearIcons,
        comparison: this.summary(projected.character, projected.stash),
        missing: gearIcons.some(gear => gear.gone),
        statSummary,
        talentPoints,
      };
    });
  });

  onBackdropClick(event: MouseEvent): void {
    if (event.target === event.currentTarget) {
      this.closed.emit();
    }
  }

  /** 讀寫失敗時保留原資料並提示玩家，避免將損毀的資料當成空方案覆寫。 */
  private withStorage(change: () => void): void {
    try {
      this.warnings.set([]);
      change();
    } catch {
      this.warnings.set([{ key: 'npc.kafra.storageError' }]);
    }
  }

  /** 覆寫前確認，等待期間若切換角色就放棄本次操作。 */
  onSave(slotIndex: PresetSlotIndex): void {
    const existing = this.slots()[slotIndex];
    const charId = this.character().id;
    /** 依確認時的角色狀態建立完整快照。 */
    const performSave = () => this.withStorage(() => {
      if (this.character().id !== charId) return;
      const snapshot = captureLoadoutPreset(
        this.character(),
        this.stash(),
        this.wornCosmetics(),
      );
      const res = this.repo.saveSlot(this.character().id, slotIndex, snapshot);
      this.slots.set(res.slots);
      if (!res.ok) this.warnings.set([{ key: 'npc.kafra.storageError' }]);
    });

    if (existing) {
      void this.overlay
        .openDialog({
          title: this.i18n.translate('npc.kafra.save'),
          message: existing.name || this.i18n.translate('npc.kafra.slotName', { n: slotIndex + 1 }),
          actions: [
            { id: 'save', label: this.i18n.translate('npc.kafra.save'), primary: true },
            { id: 'cancel', label: this.i18n.translate('global.close') },
          ],
        })
        .then((actionId) => {
          if (actionId === 'save') performSave();
        });
    } else {
      performSave();
    }
  }

  /** 套用指定方案，缺件時保留個別警告。 */
  onLoad(slotIndex: PresetSlotIndex): void {
    const slot = this.slots()[slotIndex];
    if (!slot) return;
    const result = applyLoadoutPreset(
      this.character(),
      this.stash(),
      slot.data,
      { ...this.applyContext(), translateKey: (key) => this.i18n.t(key), locale: this.i18n.locale() },
    );
    this.warnings.set(result.warnings);
    this.applied.emit(result);
  }

  /** 僅清除指定欄位，其他方案不重新編號。 */
  onClear(slotIndex: PresetSlotIndex): void {
    this.withStorage(() => this.slots.set(this.repo.clearSlot(this.character().id, slotIndex)));
  }

  /** 使用原名稱開始編輯，空名稱會回到預設標題。 */
  startRename(slotIndex: PresetSlotIndex, currentName: string | null): void {
    this.editingSlot.set(slotIndex);
    this.editingName.set(currentName ?? '');
  }

  onNameInput(event: Event): void {
    const target = event.target as HTMLInputElement | null;
    this.editingName.set(target?.value ?? '');
  }

  /** 寫入成功後關閉編輯欄。 */
  commitRename(slotIndex: PresetSlotIndex): void {
    this.withStorage(() => {
      this.slots.set(this.repo.renameSlot(this.character().id, slotIndex, this.editingName()));
      this.editingSlot.set(null);
    });
  }

  /** 離開名稱編輯。若由 Esc 觸發，保留配裝視窗。 */
  cancelRename(event?: Event): void {
    event?.preventDefault();
    this.editingSlot.set(null);
  }
}
