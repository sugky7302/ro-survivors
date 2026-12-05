/**
 * 燈籠節活動視窗（#festival / Festival de los Faroles）。
 * 包含 3 色轉蛋球資產列、抽獎揭曉區、扭蛋／收藏／香 3 分頁、點香開關與直達洛陽節慶關卡按鈕。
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
import type { AccountStash } from '@entities/account-stash';
import { getCardById } from '@entities/card';
import {
  cosmeticDefinition,
  festivalCosmeticIds,
  type CosmeticCollection,
} from '@entities/cosmetics';
import { getEquipmentById } from '@entities/item';
import { AssetManifestService, resolveManifestItemIconUrl } from '@shared/lib/assets';
import { TranslatePipe, TranslateService } from '@shared/lib/i18n';
import {
  RoButtonDirective,
  RoTabsComponent,
  RoWindowComponent,
  type RoTabItem,
} from '@shared/ui';
import {
  FESTIVAL_BALL_IDS,
  FESTIVAL_BALL_INDICES,
  FESTIVAL_BALL_NAME_KEYS,
  FESTIVAL_FRAGMENT_IDS,
  FESTIVAL_INCENSE_COSTS,
  FESTIVAL_INCENSE_ID,
  craftFestivalIncense,
  getFestivalBalances,
  rollFestivalBalls,
  type FestivalBallIndex,
  type FestivalDrawResultItem,
} from '../model/festival.rules';

export interface FestivalChangeEvent {
  readonly stash: AccountStash;
  readonly cosmetics: CosmeticCollection;
}

export interface FestivalPlayEvent {
  readonly stageId: 'louyang';
  readonly useIncense: boolean;
}

@Component({
  selector: 'ro-festival-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RoWindowComponent, RoTabsComponent, RoButtonDirective, TranslatePipe],
  template: `
    <ro-window
      class="festival-window"
      [windowTitle]="'Festival de los Faroles' | translate"
      [closable]="true"
      [closeLabel]="'Cerrar' | translate"
      (closed)="closed.emit()"
    >
      <div class="fe-splash">
        <div class="fe-bar">
          @for (idx of ballIndices; track idx) {
            <span class="fe-chip">
              @if (itemIcon(ballIds[idx]); as ico) {
                <img [src]="ico" alt="" />
              }
              <span>{{ ballNameKeys[idx] | translate }}</span>
              <b>×{{ balances().balls[idx] }}</b>
            </span>
          }
          <span class="fe-chip incense">
            @if (itemIcon(incenseId); as ico) {
              <img [src]="ico" alt="" />
            }
            <span>{{ 'Incienso' | translate }}</span>
            <b>×{{ balances().incense }}</b>
          </span>
        </div>

        @if (lastDraws().length > 0) {
          <div class="fe-reveal">
            @for (draw of lastDraws(); track $index) {
              <div class="reveal-card" [class.dup]="draw.duplicate" [class.rare]="draw.kind === 'card'">
                @if (itemIcon(draw.itemId); as ico) {
                  <img [src]="ico" alt="" />
                }
                <div class="reveal-text">
                  <b>{{ drawItemName(draw) | translate }}</b>
                  @if (draw.duplicate) {
                    <small>+1 Fragment</small>
                  } @else if (draw.kind === 'card') {
                    <small>BOSS CARD</small>
                  } @else {
                    <small>NEW</small>
                  }
                </div>
              </div>
            }
          </div>
        }

        <div class="fe-card">
          <ro-tabs [tabs]="tabItems()" [(activeId)]="activeTab" />

          @switch (activeTab()) {
            @case ('gacha') {
              <div class="gacha-grid">
                @for (idx of ballIndices; track idx) {
                  <div class="ball-card">
                    <div class="ball-head">
                      @if (itemIcon(ballIds[idx]); as ico) {
                        <img [src]="ico" alt="" />
                      }
                      <div>
                        <b>{{ ballNameKeys[idx] | translate }}</b>
                        <div class="muted">×{{ balances().balls[idx] }}</div>
                      </div>
                    </div>
                    <div class="ball-actions">
                      <button
                        type="button"
                        roButton
                        size="small"
                        variant="primary"
                        [disabled]="balances().balls[idx] < 1"
                        (click)="onRoll(idx, 1)"
                      >
                        ×1
                      </button>
                      <button
                        type="button"
                        roButton
                        size="small"
                        [disabled]="balances().balls[idx] < 2"
                        (click)="onRoll(idx, Math.min(10, balances().balls[idx]))"
                      >
                        ×{{ Math.max(2, Math.min(10, balances().balls[idx])) }}
                      </button>
                    </div>
                  </div>
                }
              </div>
              <p class="fe-hint">
                {{
                  'Cada bola da un cosmético de su colección y, muy pocas veces, la carta de un jefe del Festival. Un cosmético repetido da un fragmento de esa bola, que sirve para craftear incienso.'
                    | translate
                }}
              </p>
            }

            @case ('col') {
              <div class="col-sections">
                @for (idx of ballIndices; track idx) {
                  <div class="col-group">
                    <div class="col-title">
                      <b>{{ ballNameKeys[idx] | translate }}</b>
                      <span class="muted">
                        {{ ownedCountInPool(idx) }} / {{ poolIds(idx).length }}
                      </span>
                    </div>
                    <div class="col-grid">
                      @for (cosId of poolIds(idx); track cosId) {
                        <div class="col-cell" [class.owned]="isCosmeticOwned(cosId)">
                          @if (itemIcon(cosId); as ico) {
                            <img [src]="ico" alt="" />
                          } @else {
                            <span>#{{ cosId }}</span>
                          }
                          <small>{{ cosmeticName(cosId) | translate }}</small>
                        </div>
                      }
                    </div>
                  </div>
                }
              </div>
            }

            @case ('inc') {
              <div class="inc-grid">
                @for (idx of ballIndices; track idx) {
                  <div class="inc-row">
                    <div class="inc-info">
                      @if (itemIcon(fragmentIds[idx]); as ico) {
                        <img [src]="ico" alt="" />
                      }
                      <div>
                        <b>{{ ballNameKeys[idx] | translate }}</b>
                        <div class="muted">
                          {{ balances().fragments[idx] }} / {{ incenseCosts[idx] }}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      roButton
                      size="small"
                      variant="primary"
                      [disabled]="balances().fragments[idx] < incenseCosts[idx]"
                      (click)="onCraftIncense(idx)"
                    >
                      +1 {{ 'Incienso' | translate }}
                    </button>
                  </div>
                }
              </div>
            }
          }
        </div>
      </div>

      <div roWindowFooter class="btn-row pad fe-foot">
        <button type="button" roButton (click)="closed.emit()">
          {{ 'Cerrar' | translate }}
        </button>
        <span class="spacer"></span>
        @if (balances().incense > 0) {
          <label class="inc-toggle">
            <input
              type="checkbox"
              [checked]="useIncense()"
              (change)="onToggleIncense($event)"
            />
            <span>{{ 'Incienso' | translate }} (×{{ balances().incense }})</span>
          </label>
        }
        <button
          type="button"
          roButton
          variant="primary"
          (click)="playFestival.emit({ stageId: 'louyang', useIncense: useIncense() && balances().incense > 0 })"
        >
          {{ 'Jugar' | translate }}
        </button>
      </div>
    </ro-window>
  `,
  styles: `
    .festival-window {
      width: min(760px, calc(100vw - 24px));
      max-height: calc(100dvh - 32px);
    }

    .fe-splash {
      display: flex;
      flex-direction: column;
      gap: 12px;
      padding: 4px 0;
    }

    .fe-bar {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }

    .fe-chip {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 4px 10px;
      border-radius: 999px;
      background: #fff8eb;
      border: 1px solid #e6c684;
      font-size: var(--fs-xs);
      color: #6b3b00;
    }

    .fe-chip.incense {
      background: #fff0f2;
      border-color: #e6a8b2;
      color: #8c1f2e;
    }

    .fe-chip img {
      width: 20px;
      height: 20px;
      image-rendering: pixelated;
    }

    .fe-reveal {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      padding: 10px;
      border-radius: 12px;
      background: linear-gradient(135deg, #3c1420, #681c2b);
      border: 1px solid #d4a44a;
      color: #fff6dc;
    }

    .reveal-card {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 6px 10px;
      border-radius: 9px;
      background: rgba(255, 255, 255, 0.12);
      border: 1px solid rgba(255, 215, 130, 0.5);
      font-size: var(--fs-xs);
    }

    .reveal-card.rare {
      border-color: #ffd059;
      background: rgba(255, 208, 89, 0.22);
    }

    .reveal-card.dup {
      opacity: 0.8;
    }

    .reveal-card img {
      width: 26px;
      height: 26px;
      image-rendering: pixelated;
    }

    .reveal-text {
      display: flex;
      flex-direction: column;
    }

    .fe-card {
      display: flex;
      flex-direction: column;
      gap: 10px;
      padding: 10px;
      border-radius: 12px;
      background: #fff;
      border: 1px solid var(--ro-line);
    }

    .gacha-grid {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 8px;
    }

    .ball-card {
      padding: 10px;
      border-radius: 10px;
      background: linear-gradient(180deg, #fffdf8, #fff5e3);
      border: 1px solid #e6c98e;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    .ball-head {
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: var(--fs-xs);
    }

    .ball-head img {
      width: 28px;
      height: 28px;
      image-rendering: pixelated;
    }

    .ball-actions {
      display: flex;
      gap: 6px;
    }

    .fe-hint {
      margin: 0;
      font-size: var(--fs-xs);
      color: var(--ro-muted);
    }

    .col-sections {
      display: flex;
      flex-direction: column;
      gap: 10px;
      max-height: 280px;
      overflow-y: auto;
    }

    .col-title {
      display: flex;
      justify-content: space-between;
      font-size: var(--fs-xs);
      margin-bottom: 4px;
    }

    .col-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(110px, 1fr));
      gap: 6px;
    }

    .col-cell {
      padding: 6px;
      border-radius: 8px;
      border: 1px dashed var(--ro-line);
      background: var(--ro-panel);
      opacity: 0.45;
      display: flex;
      align-items: center;
      gap: 6px;
      font-size: 11px;
    }

    .col-cell.owned {
      opacity: 1;
      border-style: solid;
      border-color: var(--ro-green);
      background: #eef9f1;
    }

    .col-cell img {
      width: 22px;
      height: 22px;
      image-rendering: pixelated;
    }

    .inc-grid {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    .inc-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 8px 10px;
      border-radius: 10px;
      background: var(--ro-panel);
      border: 1px solid var(--ro-line);
    }

    .inc-info {
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: var(--fs-xs);
    }

    .inc-info img {
      width: 26px;
      height: 26px;
      image-rendering: pixelated;
    }

    .fe-foot {
      align-items: center;
    }

    .inc-toggle {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-size: var(--fs-xs);
      font-weight: 800;
      cursor: pointer;
    }

    .muted {
      color: var(--ro-muted);
      font-size: var(--fs-xs);
    }

    @media (max-width: 680px) {
      .gacha-grid {
        grid-template-columns: 1fr;
      }
    }
  `,
})
export class FestivalDialogComponent {
  private readonly manifestService = inject(AssetManifestService);
  private readonly i18n = inject(TranslateService);

  readonly stash = input.required<AccountStash>();
  readonly cosmetics = input.required<CosmeticCollection>();

  readonly stateChanged = output<FestivalChangeEvent>();
  readonly playFestival = output<FestivalPlayEvent>();
  readonly closed = output<void>();

  readonly activeTab = signal<string>('gacha');
  readonly useIncense = signal<boolean>(false);
  readonly lastDraws = signal<readonly FestivalDrawResultItem[]>([]);

  readonly Math = Math;
  readonly ballIndices = FESTIVAL_BALL_INDICES;
  readonly ballIds = FESTIVAL_BALL_IDS;
  readonly fragmentIds = FESTIVAL_FRAGMENT_IDS;
  readonly incenseId = FESTIVAL_INCENSE_ID;
  readonly incenseCosts = FESTIVAL_INCENSE_COSTS;
  readonly ballNameKeys = FESTIVAL_BALL_NAME_KEYS;

  readonly balances = computed(() => getFestivalBalances(this.stash()));

  readonly tabItems = computed<readonly RoTabItem[]>(() => [
    { id: 'gacha', label: this.i18n.translate('Gacha') },
    { id: 'col', label: this.i18n.translate('Colección') },
    { id: 'inc', label: this.i18n.translate('Incienso') },
  ]);

  itemIcon(itemId: number): string | null {
    const manifest = this.manifestService.manifest();
    return manifest ? resolveManifestItemIconUrl(manifest, itemId) : null;
  }

  poolIds(ballIndex: FestivalBallIndex): readonly number[] {
    return festivalCosmeticIds(ballIndex);
  }

  isCosmeticOwned(cosId: number): boolean {
    return this.cosmetics().owned.includes(cosId);
  }

  ownedCountInPool(ballIndex: FestivalBallIndex): number {
    const owned = new Set(this.cosmetics().owned);
    return festivalCosmeticIds(ballIndex).filter((id) => owned.has(id)).length;
  }

  cosmeticName(cosId: number): string {
    return getEquipmentById(cosId)?.name ?? cosmeticDefinition(cosId)?.slot ?? `#${cosId}`;
  }

  drawItemName(draw: FestivalDrawResultItem): string {
    if (draw.kind === 'card') {
      return getCardById(draw.itemId)?.name ?? `#${draw.itemId}`;
    }
    return this.cosmeticName(draw.itemId);
  }

  onRoll(ballIndex: FestivalBallIndex, count: number): void {
    const res = rollFestivalBalls(this.stash(), this.cosmetics(), ballIndex, count);
    if (!res.ok) return;
    this.lastDraws.set(res.draws);
    this.stateChanged.emit({ stash: res.stash, cosmetics: res.cosmetics });
  }

  onCraftIncense(ballIndex: FestivalBallIndex): void {
    const res = craftFestivalIncense(this.stash(), ballIndex, 1);
    if (!res.ok) return;
    this.stateChanged.emit({ stash: res.stash, cosmetics: this.cosmetics() });
  }

  onToggleIncense(event: Event): void {
    this.useIncense.set(Boolean((event.target as HTMLInputElement | null)?.checked));
  }
}
