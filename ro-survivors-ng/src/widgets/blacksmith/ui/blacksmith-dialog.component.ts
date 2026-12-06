/**
 * 鐵匠忽克連精煉視窗（#smith / Herrero Hollgrehenn）。
 * 支援部位篩選、+1~+10 精煉階梯與安全區標示、屬性增幅前後預覽、爆裝確認提示與即時結果回饋。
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
import type { AccountStash, EquipmentReference, GearInstance } from '@entities/account-stash';
import type { Character } from '@entities/character';
import {
  MAX_REFINE_LEVEL,
  REFINE_ORES,
  computeRefinedBaseStats,
  formatItemDisplayName,
  getEquipmentById,
  getRarityByIndex,
  getRefineKind,
  getRefineMultiplier,
  getRefineSuccessRate,
  getSafeRefineLevel,
  type GearAffix,
} from '@entities/item';
import { AssetManifestService, resolveManifestItemIconUrl } from '@shared/lib/assets';
import { TranslatePipe, TranslateService } from '@shared/lib/i18n';
import { OverlayService, RoButtonDirective, RoWindowComponent } from '@shared/ui';
import {
  getBlacksmithRefinePreview,
  isRefinableGear,
  performLocalRefine,
  type BlacksmithRefineOutcome,
} from '../model/blacksmith.rules';

export interface BlacksmithChangeEvent {
  readonly character: Character;
  readonly stash: AccountStash;
  readonly outcome: BlacksmithRefineOutcome;
}

type SmithFilter = 'all' | 'weapon' | 'armor';

@Component({
  selector: 'ro-blacksmith-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RoWindowComponent, RoButtonDirective, TranslatePipe],
  template: `
    <ro-window
      class="smith-window"
      [windowTitle]="'Herrero Hollgrehenn' | translate"
      [closable]="true"
      [closeLabel]="'Cerrar' | translate"
      (closed)="closed.emit()"
    >
      <div class="smith-body">
        <aside class="smith-side">
          <div class="inv-filters">
            <button
              type="button"
              class="pill"
              [class.active]="filter() === 'all'"
              (click)="filter.set('all')"
            >
              {{ 'Todo' | translate }}
            </button>
            <button
              type="button"
              class="pill"
              [class.active]="filter() === 'weapon'"
              (click)="filter.set('weapon')"
            >
              {{ 'Arma' | translate }}
            </button>
            <button
              type="button"
              class="pill"
              [class.active]="filter() === 'armor'"
              (click)="filter.set('armor')"
            >
              {{ 'Armadura' | translate }}
            </button>
          </div>

          <div class="cand-list">
            @for (gear of refinableItems(); track gear.uid) {
              <button
                type="button"
                class="cand-row"
                [class.sel]="selectedGear()?.uid === gear.uid"
                [attr.data-uid]="gear.uid"
                (click)="selectGear(gear.uid)"
              >
                <span class="cand-ico">
                  @if (itemIcon(gear.itemId); as url) {
                    <img [src]="url" alt="" />
                  } @else {
                    <span>#{{ gear.itemId }}</span>
                  }
                </span>
                <span class="cand-name" [class]="rarityCls(gear)">{{ displayName(gear) }}</span>
                @if (isEquipped(gear.uid)) {
                  <span class="eq-tag">E</span>
                }
              </button>
            } @empty {
              <div class="muted-empty">—</div>
            }
          </div>
        </aside>

        <section class="smith-detail">
          @if (selectedGear(); as gear) {
            @if (preview(); as info) {
              <div class="detail-head">
                <span class="big-ico">
                  @if (itemIcon(gear.itemId); as url) {
                    <img [src]="url" alt="" />
                  }
                </span>
                <div>
                  <b class="item-title" [class]="rarityCls(gear)">{{ displayName(gear) }}</b>
                  <div class="sub-meta">
                    +{{ info.currentLevel }} / +{{ info.maxLevel }} ·
                    <span class="safe-chip">Safe +{{ info.safeLevel }}</span>
                  </div>
                </div>
              </div>

              <div class="ref-ladder" [attr.aria-label]="'Refinar' | translate">
                @for (step of ladderSteps; track step) {
                  <div
                    class="step"
                    [class.done]="step <= info.currentLevel"
                    [class.next]="step === info.nextLevel && info.currentLevel < info.maxLevel"
                    [class.safe]="step <= safeLevel"
                    [class.danger]="step > safeLevel"
                  >
                    <span>+{{ step }}</span>
                    <small>{{ rateOf(step) }}%</small>
                  </div>
                }
              </div>

              <div class="stat-compare">
                <div class="stat-col">
                  <span class="muted">+{{ info.currentLevel }}</span>
                  <b>×{{ multOf(info.currentLevel).toFixed(2) }}</b>
                  <small>{{ baseStatsText(gear, info.currentLevel) }}</small>
                </div>
                <span class="arrow">→</span>
                <div class="stat-col next">
                  <span class="muted">+{{ info.nextLevel }}</span>
                  <b>×{{ multOf(info.nextLevel).toFixed(2) }}</b>
                  <small>{{ baseStatsText(gear, info.nextLevel) }}</small>
                </div>
              </div>

              <div class="ref-ore">
                @if (itemIcon(info.oreId); as oreUrl) {
                  <img [src]="oreUrl" alt="" />
                }
                <div class="ore-text">
                  <b>{{ oreName(info.oreId) }}</b>
                  <span [class.lack]="info.oreOwned <= 0">×{{ info.oreOwned }} / 1</span>
                </div>
                <div class="rate-pill" [class.risk]="info.canBreak">
                  {{ info.successRate }}%
                </div>
              </div>

              @if (info.canBreak) {
                <div class="ref-warn">
                  {{
                    '{p}% de éxito. Si falla, la pieza se rompe y se pierde junto con sus cartas.'
                      | translate: { p: info.successRate }
                  }}
                </div>
              }
            }
          } @else {
            <div class="muted-empty">—</div>
          }

          @if (lastMessage(); as msg) {
            <div class="ref-result" [class.ok]="msg.ok" [class.fail]="!msg.ok">
              {{ msg.text }}
            </div>
          }
        </section>
      </div>

      <div roWindowFooter class="btn-row pad">
        <button type="button" roButton (click)="closed.emit()">
          {{ 'Cerrar' | translate }}
        </button>
        <span class="spacer"></span>
        <button
          type="button"
          roButton
          variant="primary"
          [disabled]="!preview()?.canRefine"
          (click)="onRefineClick()"
        >
          @if (preview(); as info) {
            @if (info.currentLevel >= info.maxLevel) {
              {{ 'Refinar' | translate }} (+{{ info.maxLevel }})
            } @else {
              {{ 'Refinar a +{n}' | translate: { n: info.nextLevel } }}
            }
          } @else {
            {{ 'Refinar' | translate }}
          }
        </button>
      </div>
    </ro-window>
  `,
  styles: `
    .smith-window {
      width: min(760px, calc(100vw - 24px));
      max-height: calc(100dvh - 32px);
    }

    .smith-body {
      display: grid;
      grid-template-columns: 240px 1fr;
      gap: 12px;
      min-height: 360px;
    }

    .smith-side {
      display: flex;
      flex-direction: column;
      gap: 8px;
      border-right: 1px solid var(--ro-line);
      padding-right: 10px;
    }

    .inv-filters {
      display: flex;
      gap: 4px;
      flex-wrap: wrap;
    }

    .pill {
      border: 1px solid var(--ro-line);
      background: var(--ro-panel);
      color: var(--ro-text);
      font: inherit;
      font-size: var(--fs-xs);
      font-weight: 800;
      padding: 3px 9px;
      border-radius: 999px;
      cursor: pointer;
    }

    .pill.active {
      background: var(--ro-blue-2);
      border-color: var(--ro-blue-3);
      color: #fff;
    }

    .cand-list {
      display: flex;
      flex-direction: column;
      gap: 4px;
      max-height: 340px;
      overflow-y: auto;
    }

    .cand-row {
      display: flex;
      align-items: center;
      gap: 6px;
      padding: 5px 7px;
      border-radius: 9px;
      border: 1px solid var(--ro-line);
      background: #fff;
      cursor: pointer;
      font: inherit;
      font-size: var(--fs-xs);
      text-align: left;
    }

    .cand-row.sel,
    .cand-row:hover {
      border-color: var(--ro-blue-1);
      background: #eef3ff;
    }

    .cand-ico {
      width: 26px;
      height: 26px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      flex: none;
      background: var(--ro-slot);
      border-radius: 6px;
    }

    .cand-ico img {
      width: 22px;
      height: 22px;
      image-rendering: pixelated;
    }

    .cand-name {
      flex: 1;
      font-weight: 800;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .eq-tag {
      font-size: 10px;
      font-weight: 900;
      padding: 1px 5px;
      border-radius: 5px;
      background: #e4f6ea;
      color: var(--ro-green);
    }

    .smith-detail {
      display: flex;
      flex-direction: column;
      gap: 10px;
    }

    .detail-head {
      display: flex;
      align-items: center;
      gap: 10px;
    }

    .big-ico {
      width: 44px;
      height: 44px;
      border-radius: 10px;
      background: var(--ro-slot);
      border: 1px solid var(--ro-slot-border);
      display: inline-flex;
      align-items: center;
      justify-content: center;
    }

    .big-ico img {
      width: 32px;
      height: 32px;
      image-rendering: pixelated;
    }

    .item-title {
      font-size: var(--fs-md);
      font-weight: 900;
    }

    .sub-meta {
      font-size: var(--fs-xs);
      color: var(--ro-muted);
      display: flex;
      align-items: center;
      gap: 6px;
    }

    .safe-chip {
      padding: 1px 6px;
      border-radius: 999px;
      background: #e4f6ea;
      color: var(--ro-green);
      font-weight: 900;
    }

    .ref-ladder {
      display: grid;
      grid-template-columns: repeat(5, minmax(0, 1fr));
      gap: 5px;
    }

    .step {
      padding: 5px 4px;
      border-radius: 8px;
      border: 1px solid var(--ro-line);
      background: var(--ro-panel);
      display: flex;
      flex-direction: column;
      align-items: center;
      font-size: var(--fs-xs);
      font-weight: 800;
    }

    .step small {
      font-size: 10px;
      color: var(--ro-muted);
    }

    .step.done {
      background: #e7f6eb;
      border-color: var(--ro-green);
      color: var(--ro-green);
    }

    .step.next {
      border-color: var(--ro-blue-2);
      box-shadow: 0 0 0 2px rgba(58, 91, 180, 0.28);
      background: #eef3ff;
    }

    .step.danger.next {
      border-color: var(--ro-red);
      background: #fff2f2;
    }

    .stat-compare {
      display: grid;
      grid-template-columns: 1fr auto 1fr;
      align-items: center;
      gap: 8px;
      padding: 8px 10px;
      border-radius: 10px;
      background: #fff;
      border: 1px solid var(--ro-line);
    }

    .stat-col {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 2px;
      font-size: var(--fs-xs);
    }

    .stat-col b {
      font-size: var(--fs-md);
      color: var(--ro-blue-3);
    }

    .stat-col.next b {
      color: var(--ro-green);
    }

    .arrow {
      font-weight: 900;
      color: var(--ro-muted);
    }

    .ref-ore {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 8px 10px;
      border-radius: 10px;
      background: var(--ro-panel);
      border: 1px solid var(--ro-line);
    }

    .ref-ore img {
      width: 28px;
      height: 28px;
      image-rendering: pixelated;
    }

    .ore-text {
      display: flex;
      flex-direction: column;
      font-size: var(--fs-xs);
      flex: 1;
    }

    .ore-text .lack {
      color: var(--ro-red);
      font-weight: 900;
    }

    .rate-pill {
      padding: 3px 10px;
      border-radius: 999px;
      background: #e4f6ea;
      color: var(--ro-green);
      font-weight: 900;
      font-size: var(--fs-sm);
    }

    .rate-pill.risk {
      background: #ffe8e8;
      color: var(--ro-red);
    }

    .ref-warn {
      padding: 7px 10px;
      border-radius: 8px;
      background: #fff1f1;
      border: 1px solid #eab5b5;
      color: #a62626;
      font-size: var(--fs-xs);
      font-weight: 800;
    }

    .ref-result {
      padding: 7px 10px;
      border-radius: 8px;
      font-size: var(--fs-xs);
      font-weight: 800;
    }

    .ref-result.ok {
      background: #e7f6eb;
      border: 1px solid #9bd1a7;
      color: #1f6b33;
    }

    .ref-result.fail {
      background: #fff0f0;
      border: 1px solid #e7a5a5;
      color: #a62626;
    }

    .muted,
    .muted-empty {
      color: var(--ro-muted);
      font-size: var(--fs-xs);
    }

    .r0 { color: #39445e; }
    .r1 { color: #1b8c62; }
    .r2 { color: #2464a3; }
    .r3 { color: #7c2fb3; }
    .r4 { color: #c96c0e; }
    .r5 { color: #c4232c; }

    @media (max-width: 680px) {
      .smith-body {
        grid-template-columns: 1fr;
      }

      .smith-side {
        border-right: 0;
        border-bottom: 1px solid var(--ro-line);
        padding-right: 0;
        padding-bottom: 8px;
      }
    }
  `,
})
export class BlacksmithDialogComponent {
  private readonly manifestService = inject(AssetManifestService);
  private readonly overlay = inject(OverlayService);
  private readonly i18n = inject(TranslateService);

  readonly character = input.required<Character>();
  readonly stash = input.required<AccountStash>();
  readonly otherCharacters = input<readonly EquipmentReference[]>([]);

  readonly refined = output<BlacksmithChangeEvent>();
  readonly closed = output<void>();

  readonly filter = signal<SmithFilter>('all');
  readonly selectedUid = signal<string | null>(null);
  readonly lastMessage = signal<{ readonly ok: boolean; readonly text: string } | null>(null);

  readonly safeLevel = getSafeRefineLevel();
  readonly ladderSteps = Array.from({ length: MAX_REFINE_LEVEL }, (_, i) => i + 1);

  readonly refinableItems = computed<readonly GearInstance[]>(() => {
    const char = this.character();
    const flt = this.filter();
    const equippedSet = new Set(Object.values(char.equipped));
    return this.stash()
      .inventory.filter((gear) => {
        if (!isRefinableGear(gear, char.id)) return false;
        const kind = getRefineKind(getEquipmentById(gear.itemId));
        return flt === 'all' || kind === flt;
      })
      .sort((a, b) => {
        const eqDiff = Number(equippedSet.has(b.uid)) - Number(equippedSet.has(a.uid));
        return eqDiff || (b.refine ?? 0) - (a.refine ?? 0) || (b.quality ?? 0) - (a.quality ?? 0);
      });
  });

  readonly selectedGear = computed<GearInstance | null>(() => {
    const list = this.refinableItems();
    const uid = this.selectedUid();
    if (uid) {
      const found = list.find((g) => g.uid === uid);
      if (found) return found;
    }
    return list[0] ?? null;
  });

  readonly preview = computed(() => {
    const gear = this.selectedGear();
    return gear ? getBlacksmithRefinePreview(gear, this.stash()) : null;
  });

  selectGear(uid: string): void {
    this.selectedUid.set(uid);
    this.lastMessage.set(null);
  }

  itemIcon(itemId: number): string | null {
    const manifest = this.manifestService.manifest();
    return manifest ? resolveManifestItemIconUrl(manifest, itemId) : null;
  }

  displayName(gear: GearInstance): string {
    return formatItemDisplayName({
      itemId: gear.itemId,
      refine: gear.refine,
      affixes: gear.affixes as readonly GearAffix[] | undefined,
    }, (key) => this.i18n.translate(key), this.i18n.locale());
  }

  rarityCls(gear: GearInstance): string {
    return getRarityByIndex(gear.quality ?? 0).cls;
  }

  isEquipped(uid: string): boolean {
    return Object.values(this.character().equipped).includes(uid);
  }

  rateOf(step: number): number {
    return getRefineSuccessRate(step);
  }

  multOf(level: number): number {
    return getRefineMultiplier(level);
  }

  baseStatsText(gear: GearInstance, level: number): string {
    const s = computeRefinedBaseStats(gear, level);
    const parts: string[] = [];
    if (s.atk > 0) parts.push(`ATK ${s.atk}`);
    if (s.matk > 0) parts.push(`MATK ${s.matk}`);
    if (s.def > 0) parts.push(`DEF ${s.def}`);
    return parts.join(' · ') || '—';
  }

  oreName(oreId: number): string {
    return REFINE_ORES.find((o) => o.id === oreId)?.name ?? `#${oreId}`;
  }

  onRefineClick(): void {
    const gear = this.selectedGear();
    const info = this.preview();
    if (!gear || !info || !info.canRefine) return;

    const execute = () => {
      const outcome = performLocalRefine(
        this.character(),
        this.stash(),
        gear.uid,
        this.otherCharacters(),
      );
      if (!outcome.attempted) return;
      if (outcome.success) {
        this.lastMessage.set({
          ok: true,
          text: this.i18n.translate('+{n}: ¡refine con éxito!', { n: outcome.newRefine }),
        });
      } else {
        this.lastMessage.set({
          ok: false,
          text: this.i18n.translate('El refine ha fallado: {what} se ha roto.', {
            what: this.displayName(gear),
          }),
        });
      }
      this.refined.emit({
        character: outcome.character,
        stash: outcome.stash,
        outcome,
      });
    };

    if (info.canBreak) {
      void this.overlay
        .openDialog({
          title: this.i18n.translate('Refinar'),
          message: this.i18n.translate(
            '{p}% de éxito. Si falla, {what} se rompe y se pierde con sus cartas. ¿Seguro?',
            {
              p: info.successRate,
              what: this.displayName(gear),
            },
          ),
          actions: [
            { id: 'go', label: this.i18n.translate('Refinar'), danger: true },
            { id: 'cancel', label: this.i18n.translate('Cerrar') },
          ],
        })
        .then((id) => {
          if (id === 'go') execute();
        });
    } else {
      execute();
    }
  }
}
