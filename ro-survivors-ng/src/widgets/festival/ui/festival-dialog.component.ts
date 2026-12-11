import { translateItemAssetName } from '@entities/item';
/**
 * 燈籠節活動視窗（#festival / Festival de los Faroles）。
 * 包含 3 色轉蛋球與碎片資產列、拉霸捲軸揭曉區（含重複碎裂與音效排程）、
 * 扭蛋／收藏／香 3 分頁、本機抽獎紀錄、點香開關與直達洛陽節慶關卡按鈕。
 */

import {
  ChangeDetectionStrategy,
  Component,
  OnDestroy,
  computed,
  effect,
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
import { PlayerPreferencesRepository } from '@entities/player-settings';
import { FESTIVAL_RECOMMENDED_LEVEL, getStageById } from '@entities/stage';
import {
  AssetManifestService,
  resolveManifestCardImageUrl,
  resolveManifestItemIconUrl,
} from '@shared/lib/assets';
import { GameAudio } from '@shared/lib/audio';
import { TranslatePipe, TranslateService } from '@shared/lib/i18n';
import { LOCAL_STORAGE_PORT } from '@shared/lib/storage';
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
  FESTIVAL_BASE_RARE_CHANCE,
  FESTIVAL_FRAGMENT_IDS,
  FESTIVAL_INCENSE_CHANCE,
  FESTIVAL_INCENSE_COSTS,
  FESTIVAL_INCENSE_ID,
  FESTIVAL_MAX_MULTI_ROLL,
  FESTIVAL_REEL_STOP_INDEX,
  FESTIVAL_SFX,
  appendFestivalHistory,
  buildFestivalReelStrip,
  computeFestivalAudioSchedule,
  craftFestivalIncense,
  festivalRevealDurationMs,
  getFestivalBalances,
  readFestivalHistory,
  rollFestivalBalls,
  writeFestivalHistory,
  type FestivalBallIndex,
  type FestivalDrawResultItem,
  type FestivalHistoryEntry,
  type FestivalReelCell,
} from '../model/festival.rules';

export interface FestivalChangeEvent {
  readonly stash: AccountStash;
  readonly cosmetics: CosmeticCollection;
}

export interface FestivalPlayEvent {
  readonly stageId: 'louyang';
  readonly useIncense: boolean;
}

interface FestivalRevealSlot {
  readonly draw: FestivalDrawResultItem;
  readonly cells: readonly FestivalReelCell[];
  readonly spinSec: number;
  readonly delaySec: number;
  readonly glow: string;
}

@Component({
  selector: 'ro-festival-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RoWindowComponent, RoTabsComponent, RoButtonDirective, TranslatePipe],
  template: `
    <ro-window
      class="festival-window"
      [windowTitle]="'festival.event.lanternFestival' | translate"
      [closable]="true"
      [closeLabel]="'festival.event.close' | translate"
      (closed)="onClose()"
    >
      <div class="fe-splash">
        <div class="fe-bar">
          <div class="fe-group" [title]="'festival.event.fragmentsUsedToCraftIncense' | translate">
            @for (idx of ballIndices; track idx) {
              <span class="fe-chip frag">
                @if (itemIcon(fragmentIds[idx]); as ico) {
                  <img [src]="ico" alt="" />
                }
                <b>{{ balances().fragments[idx] }}</b>
              </span>
            }
            <span class="fe-chip incense" [title]="'festival.event.incense' | translate">
              @if (itemIcon(incenseId); as ico) {
                <img [src]="ico" alt="" />
              }
              <b>{{ balances().incense }}</b>
            </span>
          </div>
          <div class="fe-group">
            @for (idx of ballIndices; track idx) {
              <span class="fe-chip" [title]="ballNameKeys[idx] | translate">
                @if (itemIcon(ballIds[idx]); as ico) {
                  <img [src]="ico" alt="" />
                }
                <span>{{ ballNameKeys[idx] | translate }}</span>
                <b>×{{ balances().balls[idx] }}</b>
              </span>
            }
          </div>
        </div>

        @if (revealSlots().length > 0) {
          <div
            class="fe-reveal"
            role="region"
            data-click-audio-exception="reveal-surface" (click)="dismissReveal()"
          >
            <div class="fe-slots" [class.multi]="revealSlots().length > 1">
              @for (slot of revealSlots(); track $index) {
                <div
                  class="fe-slot"
                  [class.dup]="slot.draw.duplicate"
                  [class.new]="slot.draw.kind === 'cosmetic' && !slot.draw.duplicate"
                  [class.card]="slot.draw.kind === 'card'"
                  [style.--spin]="slot.spinSec + 's'"
                  [style.--delay]="slot.delaySec + 's'"
                  [style.--reel]="reelStopIndex"
                  [style.--glow]="slot.glow || null"
                >
                  <div class="fe-reelbox">
                    <div class="fe-reel">
                      <div class="fe-strip">
                        @for (cell of slot.cells; track $index) {
                          @if (reelCellIcon(cell); as ico) {
                            <img [src]="ico" alt="" />
                          }
                        }
                      </div>
                    </div>
                    @if (slot.draw.kind === 'cosmetic' && slot.draw.duplicate) {
                      <span class="fe-break" aria-hidden="true">
                        @if (itemIcon(fragmentIds[slot.draw.ballIndex]); as fragIco) {
                          <img class="fe-gem" [src]="fragIco" alt="" />
                        }
                      </span>
                    }
                  </div>
                  <b>{{ drawItemName(slot.draw) }}</b>
                  @if (slot.draw.duplicate) {
                    <small>{{ 'festival.event.duplicate1Fragment' | translate }}</small>
                  } @else if (slot.draw.kind === 'card') {
                    <small>{{ 'festival.event.card' | translate }}</small>
                  } @else {
                    <small>{{ 'festival.event.newCosmetic' | translate }}</small>
                  }
                  @if ((slot.draw.kind === 'cosmetic' && !slot.draw.duplicate) || slot.draw.kind === 'card') {
                    <i>★</i>
                  }
                </div>
              }
            </div>
            <button type="button" class="fe-tap" (click)="dismissReveal(); $event.stopPropagation()">
              {{ 'festival.event.tapToClose' | translate }}
            </button>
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
                        <div class="muted"><span [class.ro-shortage]="balances().balls[idx] < 1">×{{ balances().balls[idx] }}</span></div>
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
                        {{ 'festival.event.open' | translate }}
                      </button>
                      <button
                        type="button"
                        roButton
                        size="small"
                        [variant]="balances().balls[idx] >= 2 ? 'primary' : 'default'"
                        [disabled]="balances().balls[idx] < 2"
                        (click)="onRoll(idx, multiRollCount(idx))"
                      >
                        <span [class.ro-shortage]="balances().balls[idx] < 2">×{{ multiRollLabel(idx) }}</span>
                      </button>
                    </div>
                  </div>
                }
              </div>
              <p class="fe-hint">
                {{
                  'festival.event.eachBallGivesACosmeticFromItsCollectionAndVer'
                    | translate
                }}
              </p>
              @if (recentHistory().length > 0) {
                <div class="fe-history">
                  @for (entry of recentHistory(); track $index) {
                    <span class="fe-hist-item" [class.rare]="entry.kind === 'card'" [class.dup]="entry.duplicate">
                      @if (historyIcon(entry); as ico) {
                        <img [src]="ico" alt="" />
                      }
                      <span>{{ historyItemName(entry) }}</span>
                      @if (entry.duplicate) {
                        <small>{{ 'festival.event.duplicate1Fragment' | translate }}</small>
                      } @else if (entry.kind === 'card') {
                        <small>{{ 'festival.event.card' | translate }}</small>
                      } @else {
                        <small>{{ 'festival.event.newCosmetic' | translate }}</small>
                      }
                    </span>
                  }
                </div>
              }
            }

            @case ('col') {
              <div class="col-sections">
                @for (idx of ballIndices; track idx) {
                  <div class="col-group">
                    <div class="col-title">
                      <b>{{ ballNameKeys[idx] | translate }}</b>
                      <span class="muted">
                        {{ 'festival.event.collectionNMax' | translate: { n: ownedCountInPool(idx), max: poolIds(idx).length } }}
                      </span>
                    </div>
                    <div class="col-grid">
                      @for (cosId of poolIds(idx); track cosId) {
                        <div
                          class="col-cell"
                          [class.owned]="isCosmeticOwned(cosId)"
                          [title]="isCosmeticOwned(cosId) ? (cosmeticName(cosId)) + ' — ' + ('festival.event.obtained' | translate) : (cosmeticName(cosId))"
                        >
                          @if (itemIcon(cosId); as ico) {
                            <img [src]="ico" alt="" />
                          } @else {
                            <span>#{{ cosId }}</span>
                          }
                          <small>{{ cosmeticName(cosId) }}</small>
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
                        <b [class.ro-shortage]="maxCraftable(idx) < 1">{{ 'festival.event.nFragments' | translate: { n: incenseCosts[idx] } }}</b>
                        <div class="muted">
                          {{ ballNameKeys[idx] | translate }} ·
                          <span [class.ro-shortage]="maxCraftable(idx) < 1">
                            {{ 'festival.event.youHaveN' | translate: { n: balances().fragments[idx] } }}
                          </span>
                        </div>
                      </div>
                    </div>
                    <div class="inc-actions">
                      <button
                        type="button"
                        roButton
                        size="small"
                        variant="primary"
                        [disabled]="maxCraftable(idx) < 1"
                        (click)="onCraftIncense(idx, 1)"
                      >
                        {{ 'festival.event.craft' | translate }}
                      </button>
                      <button
                        type="button"
                        roButton
                        size="small"
                        [variant]="maxCraftable(idx) > 1 ? 'primary' : 'default'"
                        [disabled]="maxCraftable(idx) < 2"
                        (click)="onCraftIncense(idx, maxCraftable(idx))"
                      >
                        <span [class.ro-shortage]="maxCraftable(idx) < 2">×{{ Math.max(2, maxCraftable(idx)) }}</span>
                      </button>
                    </div>
                  </div>
                }
              </div>
              @if (lastCrafted() > 0) {
                <p class="fe-hint crafted">
                  {{ 'festival.event.nIncense' | translate: { n: lastCrafted() } }}
                </p>
              } @else {
                <p class="fe-hint">
                  {{
                    'festival.event.lightTheIncenseWithTheCheckboxAbovePlayOneIsU'
                      | translate: incenseHintArgs()
                  }}
                </p>
              }
            }
          }
        </div>
      </div>

      <div roWindowFooter class="btn-row pad fe-foot">
        <span class="muted" [class.ro-shortage]="!canPlay()">
          {{ 'festival.event.entryRequirement' | translate: { level: recommendedLevel, score: gearScore(), min: minimumGearScore } }}
        </span>
        <button type="button" roButton (click)="onClose()">
          {{ 'festival.event.close' | translate }}
        </button>
        <span class="spacer"></span>
        <label class="inc-toggle" [class.off]="balances().incense <= 0" [class.on]="useIncense() && balances().incense > 0">
          <input
            type="checkbox"
            [checked]="useIncense() && balances().incense > 0"
            [disabled]="balances().incense <= 0"
            (change)="onToggleIncense($event)"
          />
          @if (itemIcon(incenseId); as ico) {
            <img [src]="ico" alt="" />
          }
          <span>{{ 'festival.event.lightIncense' | translate }} <b [class.ro-shortage]="balances().incense <= 0">{{ balances().incense }}</b></span>
        </label>
        <button
          type="button"
          roButton
          variant="primary"
          [disabled]="!canPlay()"
          (click)="onPlayFestival()"
        >
          {{ 'festival.event.play' | translate }}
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
      justify-content: space-between;
      gap: 8px;
    }

    .fe-group {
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
      background: light-dark(#fff8eb, var(--ro-warm-panel));
      border: 1px solid light-dark(#e6c684, var(--ro-border));
      font-size: var(--fs-xs);
      color: light-dark(#6b3b00, #f2cb8d);
    }

    .fe-chip.frag {
      background: light-dark(#f4f7fc, var(--ro-surface));
      border-color: var(--ro-line);
      color: var(--ro-text);
    }

    .fe-chip.incense {
      background: light-dark(#fff0f2, var(--ro-negative-panel));
      border-color: light-dark(#e6a8b2, var(--ro-border));
      color: light-dark(#8c1f2e, var(--danger));
    }

    .fe-chip img {
      width: 20px;
      height: 20px;
      image-rendering: pixelated;
    }

    .fe-reveal {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 8px;
      padding: 10px;
      border-radius: 12px;
      background: linear-gradient(135deg, #3c1420, #681c2b);
      border: 1px solid light-dark(#d4a44a, var(--ro-border));
      color: #fff6dc;
      cursor: pointer;
    }

    .fe-slots {
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      gap: 10px;
      width: 100%;
    }

    .fe-slot {
      --h: 64px;
      position: relative;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 4px;
      width: 200px;
      padding: 10px 8px 8px;
      border-radius: 12px;
      background: light-dark(#fffffff2, color-mix(in srgb, var(--ro-surface) 94.9%, transparent));
      border: 2px solid var(--ro-line);
      box-shadow: 0 8px 22px #140a2866;
      text-align: center;
      color: var(--ro-text);
    }

    .fe-slots.multi .fe-slot {
      --h: 48px;
      width: 132px;
      padding: 8px 6px 6px;
    }

    .fe-slot.card,
    .fe-slot.new {
      border-color: var(--glow, #e2b23c);
    }

    .fe-slot.dup .fe-reel {
      filter: saturate(0.75);
    }

    .fe-reelbox {
      position: relative;
    }

    .fe-reel {
      position: relative;
      width: calc(var(--h) * 2.3);
      height: var(--h);
      overflow: hidden;
      border-radius: 10px;
      background: linear-gradient(90deg, light-dark(#eef3fc, var(--ro-surface)), var(--ro-surface) 30%, var(--ro-surface) 70%, light-dark(#eef3fc, var(--ro-surface)));
      box-shadow: inset 0 2px 6px #140a282e;
      -webkit-mask-image: linear-gradient(90deg, transparent, #000 22%, #000 78%, transparent);
      mask-image: linear-gradient(90deg, transparent, #000 22%, #000 78%, transparent);
    }

    .fe-reel::after {
      content: '';
      position: absolute;
      top: 3px;
      bottom: 3px;
      left: calc(50% - var(--h) / 2);
      width: var(--h);
      border: 2px solid rgba(107, 123, 168, 0.55);
      border-radius: 8px;
      pointer-events: none;
    }

    .fe-strip {
      display: flex;
      flex-direction: row;
      animation: fe-spin var(--spin, 2.5s) linear var(--delay, 0s) both;
    }

    .fe-strip img {
      width: var(--h);
      height: var(--h);
      flex: none;
      object-fit: contain;
      padding: 6%;
      image-rendering: pixelated;
    }

    .fe-break {
      position: absolute;
      top: 0;
      left: calc(50% - var(--h) / 2);
      width: var(--h);
      height: var(--h);
      pointer-events: none;
      display: grid;
      place-items: center;
    }

    .fe-gem {
      width: 24px;
      height: 24px;
      image-rendering: pixelated;
      opacity: 0;
      animation: fe-show 0.25s ease-out calc(var(--delay, 0s) + var(--spin, 2.5s) + 0.45s) forwards;
    }

    .fe-slot b {
      font-size: var(--fs-xs);
      color: var(--ro-blue-3);
      line-height: 1.2;
      max-width: 100%;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .fe-slot small {
      font-size: 11px;
      color: var(--ro-muted);
    }

    .fe-slot i {
      position: absolute;
      top: -8px;
      right: -6px;
      font-style: normal;
      font-size: 16px;
      color: #e2b23c;
      text-shadow: 0 1px 0 #fff;
    }

    .fe-tap {
      background: transparent;
      border: 0;
      color: #ffe8b5;
      font-size: var(--fs-xs);
      cursor: pointer;
    }

    @keyframes fe-spin {
      0% {
        transform: translateX(0);
        animation-timing-function: cubic-bezier(0.5, 0, 1, 1);
      }
      15% {
        transform: translateX(calc(var(--h) * -3));
        animation-timing-function: linear;
      }
      55% {
        transform: translateX(calc(var(--h) * (9 - var(--reel))));
        animation-timing-function: cubic-bezier(0, 0, 0.35, 1);
      }
      90% {
        transform: translateX(calc(var(--h) * (0.35 - var(--reel))));
        animation-timing-function: ease-in-out;
      }
      to {
        transform: translateX(calc(var(--h) * (0.65 - var(--reel))));
      }
    }

    @keyframes fe-show {
      0% {
        opacity: 0;
        transform: translateY(4px);
      }
      to {
        opacity: 1;
        transform: none;
      }
    }

    .fe-card {
      display: flex;
      flex-direction: column;
      gap: 10px;
      padding: 10px;
      border-radius: 12px;
      background: var(--ro-surface);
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
      background: linear-gradient(180deg, light-dark(#fffdf8, var(--ro-warm-panel)), light-dark(#fff5e3, var(--ro-warm-panel)));
      border: 1px solid light-dark(#e6c98e, var(--ro-border));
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

    .fe-hint.crafted {
      color: var(--ro-green);
      font-weight: 700;
    }

    .fe-history {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      padding-top: 6px;
      border-top: 1px dashed var(--ro-line);
    }

    .fe-hist-item {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 3px 8px;
      border-radius: 999px;
      background: var(--ro-panel);
      border: 1px solid var(--ro-line);
      font-size: 11px;
    }

    .fe-hist-item.rare {
      border-color: light-dark(#e2b23c, var(--ro-border));
      background: light-dark(#fff8e3, var(--ro-warm-panel));
    }

    .fe-hist-item.dup {
      opacity: 0.78;
    }

    .fe-hist-item img {
      width: 16px;
      height: 16px;
      image-rendering: pixelated;
    }

    .fe-hist-item small {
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
      background: light-dark(#eef9f1, var(--ro-positive-panel));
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

    .inc-actions {
      display: flex;
      gap: 6px;
    }

    .fe-foot {
      align-items: center;
      flex-wrap: wrap;
    }

    .inc-toggle {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 4px 10px;
      border-radius: 999px;
      border: 1px solid var(--ro-line);
      background: var(--ro-panel);
      font-size: var(--fs-xs);
      font-weight: 800;
      cursor: pointer;
    }

    .inc-toggle.off {
      opacity: 0.55;
      cursor: not-allowed;
    }

    .inc-toggle.on {
      border-color: #d45d79;
      background: light-dark(#fff0f4, var(--ro-negative-panel));
      color: light-dark(#8c1f2e, var(--danger));
    }

    .inc-toggle img {
      width: 18px;
      height: 18px;
      image-rendering: pixelated;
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
export class FestivalDialogComponent implements OnDestroy {
  private readonly manifestService = inject(AssetManifestService);
  private readonly i18n = inject(TranslateService);
  private readonly storage = inject(LOCAL_STORAGE_PORT);
  private readonly preferences = inject(PlayerPreferencesRepository);
  private readonly audio = new GameAudio();
  private readonly timers: number[] = [];

  readonly stash = input.required<AccountStash>();
  readonly cosmetics = input.required<CosmeticCollection>();
  readonly gearScore = input.required<number>();
  readonly preservedGearAccess = input(false);
  readonly minimumGearScore = getStageById('louyang')!.gsMin;
  readonly recommendedLevel = FESTIVAL_RECOMMENDED_LEVEL;
  protected readonly canPlay = computed(() => this.preservedGearAccess() || this.gearScore() >= this.minimumGearScore);

  readonly stateChanged = output<FestivalChangeEvent>();
  readonly playFestival = output<FestivalPlayEvent>();
  readonly closed = output<void>();

  readonly activeTab = signal<string>('gacha');
  readonly useIncense = signal<boolean>(false);
  readonly lastDraws = signal<readonly FestivalDrawResultItem[]>([]);
  readonly revealSlots = signal<readonly FestivalRevealSlot[]>([]);
  readonly lastCrafted = signal<number>(0);
  readonly history = signal<readonly FestivalHistoryEntry[]>(readFestivalHistory(this.storage));

  readonly Math = Math;
  readonly ballIndices = FESTIVAL_BALL_INDICES;
  readonly ballIds = FESTIVAL_BALL_IDS;
  readonly fragmentIds = FESTIVAL_FRAGMENT_IDS;
  readonly incenseId = FESTIVAL_INCENSE_ID;
  readonly incenseCosts = FESTIVAL_INCENSE_COSTS;
  readonly ballNameKeys = FESTIVAL_BALL_NAME_KEYS;
  readonly reelStopIndex = FESTIVAL_REEL_STOP_INDEX;

  readonly balances = computed(() => getFestivalBalances(this.stash()));
  readonly recentHistory = computed(() => this.history().slice(0, 6));

  readonly tabItems = computed<readonly RoTabItem[]>(() => [
    { id: 'gacha', label: this.i18n.translate('festival.event.gacha') },
    { id: 'col', label: this.i18n.translate('festival.event.collection') },
    { id: 'inc', label: this.i18n.translate('festival.event.incense') },
  ]);

  readonly incenseHintArgs = computed(() => ({
    p: `${Math.round(FESTIVAL_INCENSE_CHANCE * 100)} %`,
    q: `${Math.round(FESTIVAL_BASE_RARE_CHANCE * 100)} %`,
  }));

  constructor() {
    void this.manifestService.load().catch(() => undefined);
    effect(() => {
      this.audio.setConfig(this.preferences.preferences());
    });
    effect(() => {
      if (this.balances().incense <= 0 && this.useIncense()) {
        this.useIncense.set(false);
      }
    });
  }

  ngOnDestroy(): void {
    this.clearTimers();
    this.audio.dispose();
  }

  itemIcon(itemId: number): string | null {
    const manifest = this.manifestService.manifest();
    return manifest ? resolveManifestItemIconUrl(manifest, itemId) : null;
  }

  cardImage(cardId: number): string | null {
    const manifest = this.manifestService.manifest();
    return manifest ? resolveManifestCardImageUrl(manifest, cardId) : null;
  }

  reelCellIcon(cell: FestivalReelCell): string | null {
    return cell.isCard ? (this.cardImage(cell.itemId) ?? this.itemIcon(cell.itemId)) : this.itemIcon(cell.itemId);
  }

  historyIcon(entry: FestivalHistoryEntry): string | null {
    return entry.kind === 'card'
      ? (this.cardImage(entry.itemId) ?? this.itemIcon(entry.itemId))
      : this.itemIcon(entry.itemId);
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

  multiRollCount(ballIndex: FestivalBallIndex): number {
    return Math.min(FESTIVAL_MAX_MULTI_ROLL, this.balances().balls[ballIndex]);
  }

  multiRollLabel(ballIndex: FestivalBallIndex): number {
    const owned = this.balances().balls[ballIndex];
    return owned >= 2 ? Math.min(FESTIVAL_MAX_MULTI_ROLL, owned) : FESTIVAL_MAX_MULTI_ROLL;
  }

  maxCraftable(ballIndex: FestivalBallIndex): number {
    return Math.floor(this.balances().fragments[ballIndex] / FESTIVAL_INCENSE_COSTS[ballIndex]);
  }

  /** 依素材資料顯示節慶外觀。 */
  cosmeticName(cosId: number): string {
    const asset = this.manifestService.manifest()?.items[String(cosId)];
    if (asset) return translateItemAssetName(cosId, asset.name, (key) => this.i18n.translate(key));
    const gear = getEquipmentById(cosId);
    return gear ? this.i18n.translate(gear.englishName ?? gear.name) : cosmeticDefinition(cosId)?.slot ?? `#${cosId}`;
  }

  drawItemName(draw: FestivalDrawResultItem): string {
    if (draw.kind === 'card') {
      return this.i18n.translate(getCardById(draw.itemId)?.name ?? `#${draw.itemId}`);
    }
    return this.cosmeticName(draw.itemId);
  }

  historyItemName(entry: FestivalHistoryEntry): string {
    if (entry.kind === 'card') {
      return this.i18n.translate(getCardById(entry.itemId)?.name ?? `#${entry.itemId}`);
    }
    return this.cosmeticName(entry.itemId);
  }

  onRoll(ballIndex: FestivalBallIndex, count: number): void {
    const res = rollFestivalBalls(this.stash(), this.cosmetics(), ballIndex, count);
    if (!res.ok) return;
    this.lastDraws.set(res.draws);
    const multi = res.draws.length > 1;
    this.revealSlots.set(
      res.draws.map((draw, index) => ({
        draw,
        cells: buildFestivalReelStrip(draw, ballIndex),
        spinSec: multi ? 2 : 3,
        delaySec: multi ? Number((index * 0.18).toFixed(2)) : 0,
        glow: draw.kind === 'card' ? '#ff5fa2' : !draw.duplicate ? '#e2b23c' : '',
      })),
    );
    this.scheduleRollAudio(res.draws);
    const nextHistory = appendFestivalHistory(this.history(), res.draws);
    this.history.set(nextHistory);
    try {
      writeFestivalHistory(this.storage, nextHistory);
    } catch {
      // 本機抽獎紀錄寫入失敗不阻斷轉蛋流程。
    }
    this.stateChanged.emit({ stash: res.stash, cosmetics: res.cosmetics });
  }

  onCraftIncense(ballIndex: FestivalBallIndex, count = 1): void {
    const res = craftFestivalIncense(this.stash(), ballIndex, count);
    if (!res.ok) return;
    this.lastCrafted.set(res.crafted);
    void this.audio.playSfx(FESTIVAL_SFX.blessing, 'ui').catch(() => undefined);
    this.stateChanged.emit({ stash: res.stash, cosmetics: this.cosmetics() });
  }

  onToggleIncense(event: Event): void {
    const checked = Boolean((event.target as HTMLInputElement | null)?.checked);
    this.useIncense.set(checked && this.balances().incense > 0);
  }

  dismissReveal(): void {
    this.clearTimers();
    this.revealSlots.set([]);
  }

  /** 開始燈籠節。未達裝備分數時保留抽獎、合成及香火設定。 */
  onPlayFestival(): void {
    if (!this.canPlay()) return;
    this.clearTimers();
    this.playFestival.emit({
      stageId: 'louyang',
      useIncense: this.useIncense() && this.balances().incense > 0,
    });
  }

  onClose(): void {
    this.clearTimers();
    this.closed.emit();
  }

  private scheduleRollAudio(draws: readonly FestivalDrawResultItem[]): void {
    this.clearTimers();
    const cues = computeFestivalAudioSchedule(draws);
    const maxAt = festivalRevealDurationMs(draws.length) + 1000;
    for (const cue of cues) {
      if (cue.atMs > maxAt) continue;
      const timer = window.setTimeout(() => {
        void this.audio.playSfx(cue.sound, cue.group).catch(() => undefined);
      }, cue.atMs);
      this.timers.push(timer);
    }
  }

  private clearTimers(): void {
    for (const timer of this.timers) window.clearTimeout(timer);
    this.timers.length = 0;
  }
}
