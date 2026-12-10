/**
 * 角色配裝方案對話框（對應原作 #presets / Kafra de presets）。
 * 提供每角色 3 槽位的儲存（含覆寫確認）、載入、重新命名、清空與缺件警示顯示。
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
import type { AccountStash } from '@entities/account-stash';
import { PRIMARY_STATS, type Character } from '@entities/character';
import type { WornCosmetics } from '@entities/cosmetics';
import { EQUIPMENT_SLOTS } from '@entities/item';
import { AssetManifestService, resolveManifestItemIconUrl } from '@shared/lib/assets';
import { TranslatePipe, TranslateService } from '@shared/lib/i18n';
import { OverlayService, RoButtonDirective, RoWindowComponent } from '@shared/ui';
import { LocalPresetRepository } from '../api/local-preset-repository';
import { applyLoadoutPreset, captureLoadoutPreset } from '../model/preset.rules';
import type {
  ApplyPresetContext,
  ApplyPresetResult,
  LoadoutPresetSlot,
  PresetWarning,
} from '../model/preset.types';

interface PresetGearIconVm {
  readonly uid: string;
  readonly itemId: number;
  readonly iconUrl: string | null;
  readonly gone: boolean;
}

interface PresetSlotCardVm {
  readonly index: 0 | 1 | 2;
  readonly slot: LoadoutPresetSlot | null;
  readonly title: string;
  readonly savedDate: string;
  readonly gearIcons: readonly PresetGearIconVm[];
  readonly statSummary: string;
  readonly talentPoints: number;
}

@Component({
  selector: 'ro-loadout-presets-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RoWindowComponent, RoButtonDirective, TranslatePipe],
  template: `
    <div class="overlay preset-backdrop" data-click-audio-exception="backdrop" (click)="onBackdropClick($event)">
      <ro-window
        class="chronicle-window"
        [windowTitle]="'npc.names.kafra' | translate"
        [closable]="true"
        [closeLabel]="'global.close' | translate"
        (closed)="closed.emit()"
      >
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
                    <span class="ps-gear-item" [class.gone]="g.gone">
                      @if (g.iconUrl) {
                        <img [src]="g.iconUrl" alt="" />
                      } @else {
                        <span>#{{ g.itemId }}</span>
                      }
                    </span>
                  }
                </div>
                <div class="ps-meta">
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
              <div>{{ warn.key | translate: warn.args }}</div>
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

    .ps-gear-item {
      width: 28px;
      height: 28px;
      border-radius: 7px;
      border: 1px solid var(--ro-slot-border);
      background: var(--ro-slot);
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-size: 10px;
    }

    .ps-gear-item img {
      width: 22px;
      height: 22px;
      image-rendering: pixelated;
    }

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
  private readonly manifestService = inject(AssetManifestService);
  private readonly overlay = inject(OverlayService);
  private readonly i18n = inject(TranslateService);

  readonly character = input.required<Character>();
  private readonly characterId = computed(() => this.character().id);
  readonly stash = input.required<AccountStash>();
  readonly wornCosmetics = input<WornCosmetics>({});
  readonly applyContext = input<ApplyPresetContext>({});

  readonly applied = output<ApplyPresetResult>();
  readonly closed = output<void>();

  readonly slots = signal<readonly (LoadoutPresetSlot | null)[]>([null, null, null]);
  readonly warnings = signal<readonly PresetWarning[]>([]);
  readonly editingSlot = signal<0 | 1 | 2 | null>(null);
  readonly editingName = signal<string>('');

  constructor() {
    effect(() => {
      const charId = this.characterId();
      this.slots.set(this.repo.listForCharacter(charId));
      this.warnings.set([]);
      this.editingSlot.set(null);
    });
  }

  readonly slotVms = computed<readonly PresetSlotCardVm[]>(() => {
    const invUids = new Set(this.stash().inventory.map((g) => g.uid));
    const manifest = this.manifestService.manifest();
    const list = this.slots();

    return ([0, 1, 2] as const).map((index) => {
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
          iconUrl: manifest ? resolveManifestItemIconUrl(manifest, itemId) : null,
          gone: !invUids.has(uid),
        });
      }
      const statSummary = PRIMARY_STATS.map(
        (stat, idx) => `${stat.toUpperCase()} ${slot.data.s[idx] ?? 1}`,
      ).join(' · ');
      const talentPoints = Object.values(slot.data.t).reduce((sum, n) => sum + n, 0);
      const savedDate = new Date(slot.at).toLocaleDateString();

      return {
        index,
        slot,
        title,
        savedDate,
        gearIcons,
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

  onSave(slotIndex: 0 | 1 | 2): void {
    const existing = this.slots()[slotIndex];
    const performSave = () => {
      const snapshot = captureLoadoutPreset(
        this.character(),
        this.stash(),
        this.wornCosmetics(),
      );
      const res = this.repo.saveSlot(this.character().id, slotIndex, snapshot);
      this.slots.set(res.slots);
      if (res.ok) {
        this.warnings.set([]);
      }
    };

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

  onLoad(slotIndex: 0 | 1 | 2): void {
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

  onClear(slotIndex: 0 | 1 | 2): void {
    this.slots.set(this.repo.clearSlot(this.character().id, slotIndex));
  }

  startRename(slotIndex: 0 | 1 | 2, currentName: string | null): void {
    this.editingSlot.set(slotIndex);
    this.editingName.set(currentName ?? '');
  }

  onNameInput(event: Event): void {
    const target = event.target as HTMLInputElement | null;
    this.editingName.set(target?.value ?? '');
  }

  commitRename(slotIndex: 0 | 1 | 2): void {
    this.slots.set(this.repo.renameSlot(this.character().id, slotIndex, this.editingName()));
    this.editingSlot.set(null);
  }

  /** 離開名稱編輯。若由 Esc 觸發，保留配裝視窗。 */
  cancelRename(event?: Event): void {
    event?.preventDefault();
    this.editingSlot.set(null);
  }
}
