/**
 * 鐵匠忽克連視窗（#smith / Herrero Hollgrehenn）。
 * 對齊原作 main-B5fPZH1M.js 的 `WU()`：分頁含數量、未選取狀態、物品列（卡槽 ◆◇／狀態／GS）、
 * 選取後的裝備卡、礦石列、+1~+10 精煉階梯、安全／警告、增幅預覽與結果回饋。
 */

import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  Injector,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import type { AccountStash, EquipmentReference, GearInstance } from '@entities/account-stash';
import { scoreCardSlots } from '@entities/card';
import type { Character } from '@entities/character';
import {
  FORGE_MAX_REFINE,
  FORGE_LOCK_COST,
  FORGE_REROLL_LIMIT,
  FORGE_REROLL_ORE,
  forgeRerollCost,
  forgeCraftState,
  FORGE_QUALITIES,
  forgeAffixAt,
  formatForgeSkillAffix,
  forgeStepAt,
  readForgeState,
  type ForgeQuality,
  type ForgeRoll,
  REFINE_ORES,
  buildGearAffixLines,
  formatGearAffixLine,
  calculateItemGearScore,
  computeRefinedBaseStats,
  formatItemDisplayName,
  getEquipmentById,
  getRefineKind,
  getRefineSuccessRate,
  isTwoHandedWeapon,
  type GearAffix,
  GearSlotKind,
  type ForgeSocketQuote,
  quoteForgeSocket,
  RUNES,
  isRuneId,
  type RuneId,
  ForgeSocketKind,
  gearMetaText,
  gearTooltipContent,
} from '@entities/item';
import { JEWEL_TWO_HANDED_MULTIPLIER, scoreJewelSlots } from '@entities/jewel';
import { getSkill } from '@entities/skill';
import { getCardById, getExpandedCardById } from '@entities/card';
import { AssetManifestService, resolveManifestItemIconUrl } from '@shared/lib/assets';
import { localeKeySegment, TranslatePipe, TranslateService } from '@shared/lib/i18n';
import { LOCAL_STORAGE_PORT } from '@shared/lib/storage';
import {
  OverlayService, RoButtonDirective, RoQualityTooltipDirective, RoTabsComponent, RoWindowComponent,
  type QualityTooltipContent,
} from '@shared/ui';
import {
  craftForgeOre,
  craftRune,
  forgeOreRecipe,
  getBlacksmithRefinePreview,
  getBlacksmithSocketOffer,
  openBlacksmithSocket,
  settleForgeAffix,
  payForgeLock,
  payForgeReroll,
  settleForgeReroll,
  isRefinableGear,
  performLocalRefine,
  type BlacksmithRefineOutcome,
} from '../model/blacksmith.rules';

/** 保存一次精煉所更新的角色與庫存。 */
export interface BlacksmithChangeEvent {
  readonly character: Character;
  readonly stash: AccountStash;
  readonly outcome: BlacksmithRefineOutcome;
}

/** 鐵匠裝備清單的篩選條件。 */
type SmithFilter = 'all' | 'weapon' | 'armor';
const DEFAULT_FILTER: SmithFilter = 'all';

/** 鐵匠工作頁籤及其顯示順序。 */
const WORK_TABS = ['refine', 'forge', 'sockets', 'runes'] as const;
type WorkTab = typeof WORK_TABS[number];

const TAB_SETTING = 'ro-survivors:blacksmith-tab';

const TAB_LABELS: Readonly<Record<WorkTab, string>> = {
  refine: 'npc.blacksmith.refine',
  forge: 'equipment.forge.workshop',
  sockets: 'equipment.sockets.openTitle',
  runes: 'npc.blacksmith.work.runes.label',
};

/** 原作 D7 / a$：裝備欄位的翻譯 key。 */
const GEAR_SLOT_KEYS: Readonly<Record<GearSlotKind, string>> = {
  [GearSlotKind.HeadTop]: 'npc.inventory.slot.head',
  [GearSlotKind.HeadMid]: 'npc.inventory.slot.head',
  [GearSlotKind.HeadLow]: 'npc.inventory.slot.head',
  [GearSlotKind.Armor]: 'npc.inventory.slot.armor',
  [GearSlotKind.Weapon]: 'npc.inventory.slot.weapon',
  [GearSlotKind.Shield]: 'npc.inventory.slot.shield',
  [GearSlotKind.Garment]: 'npc.inventory.slot.garment',
  [GearSlotKind.Shoes]: 'npc.inventory.slot.shoes',
  [GearSlotKind.Acc]: 'npc.inventory.slot.accessory',
};

/** 顯示裝備分類和可操作件數。 */
interface SmithTab {
  readonly id: SmithFilter;
  readonly nameKey: string;
  readonly count: number;
  readonly disabled: boolean;
}

/** 顯示升級前後的數值。 */
interface GainRow {
  readonly k: string;
  readonly x: string;
  readonly y: string;
  readonly same: boolean;
}

@Component({
  selector: 'ro-blacksmith-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RoWindowComponent, RoButtonDirective, RoQualityTooltipDirective, RoTabsComponent, TranslatePipe],
  template: `
    <ro-window
      class="smith-window"
      [windowTitle]="'npc.names.smith' | translate"
      [closable]="true"
      [closeLabel]="'global.close' | translate"
      (closed)="closed.emit()"
    >
      <ro-tabs
        class="smith-tabs"
        [tabs]="workTabs()"
        [activeId]="activeTab()"
        [ariaLabel]="'npc.names.smith' | translate"
        (activeIdChange)="selectTab($event)"
      />
      <div class="smith-body" role="tabpanel" [attr.aria-label]="activeLabel()" [attr.data-work-tab]="activeTab()">
        <p class="smith-description">{{ (sectionKey() + '.description') | translate }}</p>
        <aside class="smith-side">
          <div class="inv-filters">
            @for (tab of filterTabs(); track tab.id) {
              <button
                type="button"
                class="inv-chip"
                [class.active]="filter() === tab.id"
                [disabled]="tab.disabled"
                (click)="selectFilter(tab.id)"
              >
                {{ tab.nameKey | translate }} <small>{{ tab.count }}</small>
              </button>
            }
          </div>

          <div class="cand-list">
            @for (gear of candidateItems(); track gear.uid) {
              <button
                type="button"
                class="cand"
                [class]="'q' + (gear.quality ?? 0)"
                [class.sel]="selectedGear()?.uid === gear.uid"
                [attr.data-uid]="gear.uid"
                [roQualityTooltip]="gearTooltip(gear)"
                (click)="selectGear(gear.uid)"
              >
                <span class="ico">
                  @if (itemIcon(gear.itemId); as url) {
                    <img [src]="url" alt="" />
                  } @else {
                    <span>#{{ gear.itemId }}</span>
                  }
                </span>
                <span class="cand-info">
                  <b class="quality-name" [attr.data-quality]="gear.quality ?? 0">{{ displayName(gear) }}</b>
                  <small>{{ statusKey(gear) | translate }}</small>
                </span>
                <span class="cand-side">
                  @if (gear.cards.length) {
                    <span class="card-gems" [class.has]="filledCards(gear) > 0">{{ cardGems(gear) }}</span>
                  }
                  <span class="gs">GS <b>{{ gearScore(gear) }}</b></span>
                </span>
              </button>
            } @empty {
              <div class="empty-note">{{ (sectionKey() + '.empty') | translate }}</div>
            }
          </div>
        </aside>

        <section class="smith-detail">
          @if (activeTab() === 'runes') {
            <form class="rune-form" (submit)="onCraftRune($event)">
              <p>{{ 'equipment.rune.fragmentsHeld' | translate: { count: stash().runeFragments ?? 0 } }}</p>
              <label for="smith-rune">{{ 'equipment.rune.chooseRune' | translate }}</label>
              <select id="smith-rune" name="rune" #runeChoice (change)="selectRune(runeChoice.value)">
                @for (id of runeIds; track id) {
                  <option [value]="id" [selected]="id === selectedRune()">{{ runeRecipes[id].nameKey | translate }}</option>
                }
              </select>
              @let id = selectedRune();
              @let recipe = runeRecipes[id];
              <p>{{ recipe.effectKey | translate }}</p>
              <p>{{ (stash().runeCatalog?.includes(id) ? 'equipment.rune.discovered' : 'equipment.rune.undiscovered') | translate }}</p>
              <button type="submit" roButton size="small" data-craft-rune
                [disabled]="saving() || (stash().runeFragments ?? 0) < recipe.fragments || (stash().zeny ?? 0) < recipe.zeny">
                {{ 'equipment.rune.craftFor' | translate: { fragments: recipe.fragments, zeny: recipe.zeny } }}
              </button>
            </form>
          } @else if (selectedGear(); as gear) {
            @if (preview(); as info) {
              <div class="eq-item">
                @if (itemIcon(gear.itemId); as url) {
                  <img class="big" [src]="url" alt="" />
                } @else {
                  <span class="big icon-fallback">#{{ gear.itemId }}</span>
                }
                <div class="eq-info">
                  <div class="eq-name">
                    <b class="quality-name" [attr.data-quality]="gear.quality ?? 0">{{ displayName(gear) }}</b>
                    @if (gear.cards.length) {
                      <span class="card-gems" [class.has]="filledCards(gear) > 0">{{ cardGems(gear) }}</span>
                    }
                    <span class="gs">GS <b>{{ gearScore(gear) }}</b></span>
                  </div>
                  <span class="muted gear-meta">{{ gearMeta(gear) }}</span>
                  @if (activeTab() === 'refine' && !info.forge) {
                    <span class="muted">{{ 'npc.blacksmith.safeLimit' | translate: { n: info.safeLevel } }}</span>
                  }
                  @if (baseStatsText(gear, info.currentLevel); as stats) {
                    <div class="base-stats">{{ stats }}</div>
                  }
                </div>
              </div>

              @if (activeTab() === 'forge' && info.forge; as forge) {
                @if (forge.state.reroll; as reroll) {
                  <fieldset class="forge-options" data-reroll-choices>
                    <legend>{{ 'equipment.forge.reroll' | translate }}</legend>
                    <p>{{ 'equipment.forge.rerollPaid' | translate }}</p>
                    <div class="forge-choices forge-reroll-choices">
                      <label class="card">
                        <input type="radio" name="reroll-choice" [checked]="selectedChoice() === -1"
                          (change)="selectedChoice.set(-1)" />
                        {{ 'equipment.forge.keepOriginal' | translate:
                          { affix: forgeAffixText(forge.quality, forge.state.rolls[reroll.index]!) } }}
                      </label>
                      @for (choice of reroll.choices; track $index) {
                        <label class="card">
                          <input type="radio" name="reroll-choice" [checked]="selectedChoice() === $index"
                            (change)="selectedChoice.set($index)" />
                          {{ forgeAffixText(forge.quality, choice) }}
                        </label>
                      }
                    </div>
                  </fieldset>
                } @else if (forge.state.pending; as pending) {
                  <fieldset class="forge-options" data-forge-options>
                    <legend>{{ 'equipment.forge.chooseTitle' | translate }}</legend>
                    <p>{{ (pending.conversion ? 'equipment.forge.conversionChoice' : 'equipment.forge.chooseHint') | translate }}</p>
                    <div class="forge-choices">
                      @for (choice of pending.choices; track $index) {
                        <label class="card">
                          <input type="radio" name="forge-affix" [checked]="selectedChoice() === $index"
                            (change)="selectedChoice.set($index)" />
                          {{ forgeAffixText(forge.quality, choice) }}
                        </label>
                      }
                    </div>
                  </fieldset>
                } @else {
                  <p>{{ 'equipment.forge.craftQuota' | translate:
                    { rerolls: rerollsLeft(forge.state.rerollsUsed), locks: forge.state.locks?.length ?? 0 } }}</p>
                  <div class="forge-workshop">
                    @for (roll of forge.state.rolls; track $index) {
                      @let locked = forge.state.locks?.includes($index) ?? false;
                      <div class="forge-workshop-row">
                        <strong>{{ forgeAffixText(forge.quality, roll) }}</strong>
                        <button type="button" roButton size="small" [attr.data-lock-affix]="$index"
                          [attr.aria-pressed]="locked"
                          [disabled]="saving() || (!locked && ((forge.state.locks?.length ?? 0) >= 2 || (stash().zeny ?? 0) < lockCost))"
                          (click)="onForgeLock($index)">
                          {{ (locked ? 'equipment.forge.unlock' : 'equipment.forge.lock') | translate: { zeny: lockCost } }}
                        </button>
                        <button type="button" roButton size="small" [attr.data-reroll-affix]="$index"
                          [disabled]="saving() || locked || !canPayReroll(forge.quality, forge.state.rerollsUsed)"
                          (click)="onForgeReroll($index)">
                          {{ 'equipment.forge.rerollFor' | translate: { zeny: rerollCost(forge.quality) } }}
                        </button>
                      </div>
                    }
                  </div>
                }
              }

              @if (activeTab() === 'sockets') {
                <fieldset class="forge-options" data-forge-sockets>
                  <legend>{{ 'equipment.sockets.openTitle' | translate }}</legend>
                  @for (offer of socketOffers(); track offer.kind) {
                    <div class="forge-socket-offer">
                      <span>{{ (('equipment.sockets.' + offer.kind) | translate) }} {{ offer.opened }}/{{ offer.limit }}</span>
                      @if (offer.opened < offer.limit) {
                        <button type="button" roButton size="small" [attr.data-open-socket]="offer.kind"
                          [disabled]="!offer.available || saving()" (click)="onOpenSocket(offer.kind)">
                          {{ 'equipment.sockets.openFor' | translate: { count: offer.count, material: socketMaterial(offer), zeny: offer.zeny } }}
                        </button>
                        <small>{{ 'equipment.sockets.owned' | translate: { count: offer.owned } }}</small>
                      }
                    </div>
                  }
                </fieldset>
              }

              @if (activeTab() === 'refine') {
                @if (info.forge; as forge) {
                  <div class="forge-preview">
                    @if (forge.milestone && forge.milestoneQuality !== undefined && forge.milestoneQuality > forge.quality) {
                      <strong data-forge-milestone>
                        {{ 'equipment.forge.nextMilestone' | translate:
                          { level: forge.milestone, quality: forgeQualityText(forge.milestoneQuality) } }}
                      </strong>
                    } @else {
                      <strong>{{ 'equipment.forge.maximumQuality' | translate }}</strong>
                    }
                    <span>
                      {{ 'equipment.forge.cost' | translate:
                        { count: forge.oreCount, ore: oreName(info.oreId), zeny: forge.zeny } }}
                    </span>
                    <span>{{ 'equipment.forge.balance' | translate: { zeny: stash().zeny ?? 0 } }}</span>
                  </div>
                }
                <div class="ref-ores">
                  <div class="ref-ore sel">
                    @if (itemIcon(info.oreId); as oreUrl) {
                      <img [src]="oreUrl" alt="" />
                    } @else {
                      <span aria-hidden="true"></span>
                    }
                    <span class="cand-info">
                      <b>{{ oreName(info.oreId) }}</b>
                      <small>{{ 'npc.inventory.ownedAmount' | translate: { n: info.oreOwned } }}</small>
                    </span>
                    <span class="pct">{{ info.successRate }}%</span>
                  </div>
                  @if (oreRecipe(); as recipe) {
                    <button type="button" roButton [disabled]="!canCraft() || saving()"
                      (click)="onCraftClick(info.oreId)">
                      {{ 'equipment.forge.craftOre' | translate:
                        { ore: oreName(info.oreId), count: recipe.count, input: oreName(recipe.input), zeny: recipe.cost } }}
                    </button>
                  }
                </div>

                <div class="ref-ladder" [class.forge-ladder]="info.forge">
                  @for (step of ladderSteps.slice(0, info.maxLevel); track step) {
                    <span
                      [class.done]="step <= info.currentLevel"
                      [class.next]="step === info.nextLevel"
                      [class.risk]="rateOf(step, info) < 100"
                    >
                      +{{ step }}<b>{{ rateOf(step, info) }}%</b>
                    </span>
                  }
                </div>

                @if (info.forge; as forge) {
                  <div class="ref-safe">
                    {{ 'equipment.forge.chance' | translate: { rate: info.successRate, count: forge.state.failures } }}
                  </div>
                } @else if (info.successRate >= 100) {
                  <div class="ref-safe">{{ 'npc.blacksmith.safeHint' | translate: { n: info.safeLevel } }}</div>
                } @else {
                  <div class="ref-warn">
                    {{
                      'npc.blacksmith.riskHint'
                        | translate: { p: info.successRate }
                    }}
                    @if (hasJewels(gear)) {
                      {{ 'npc.blacksmith.riskGemLoss' | translate }}
                    }
                  </div>
                }

                @let rows = gainRows(gear, info);
                @if (rows.length) {
                  <div class="box-title">{{ (info.forge ? 'equipment.forge.previewAt' : 'npc.blacksmith.refinedPreview') | translate: { n: info.nextLevel } }}</div>
                  <div class="ref-gain">
                    @for (row of rows; track $index) {
                      <span [class.same]="row.same">{{ row.k ? row.k + ' ' : '' }}{{ row.x }}</span>
                      <span [class.same]="row.same">▶</span>
                      <i [class.same]="row.same">{{ row.y }}</i>
                    }
                  </div>
                }
              }
            }
          } @else if (candidates().length) {
            <div class="empty-note">
              {{ (activeTab() === 'refine' ? 'npc.blacksmith.chooseGear' : 'npc.blacksmith.chooseEquipment') | translate }}
            </div>
          }
          @if (lastMessage(); as msg) {
            <div class="ref-result" role="status" [class.ok]="msg.ok" [class.fail]="!msg.ok">{{ msg.text }}</div>
          }
        </section>
      </div>

      <div roWindowFooter class="btn-row pad">
        <button type="button" roButton (click)="closed.emit()">
          {{ 'global.close' | translate }}
        </button>
        <span class="spacer"></span>
        @if (activeTab() === 'forge') {
          @if (preview()?.forge?.state?.reroll; as reroll) {
            <button type="button" roButton variant="primary" data-confirm-reroll
              [disabled]="selectedChoice() === null || saving()" (click)="onRerollChoice(reroll.index)">
              {{ 'equipment.forge.chooseConfirm' | translate }}
            </button>
          } @else if (preview()?.forge?.state?.pending; as pending) {
            <button type="button" roButton variant="primary" data-forge-confirm
              [disabled]="selectedChoice() === null || saving()" (click)="onForgeChoice(pending.level)">
              {{ 'equipment.forge.chooseConfirm' | translate }}
            </button>
          }
        } @else if (activeTab() === 'refine') {
          <button
            type="button"
            roButton
            variant="primary"
            data-refine
            [disabled]="!preview()?.canRefine || saving()"
            (click)="onRefineClick()"
          >
            @if (preview(); as info) {
              {{ 'npc.blacksmith.refineTo' | translate: { n: info.nextLevel } }}
            } @else {
              {{ 'npc.blacksmith.refine' | translate }}
            }
          </button>
        }
      </div>
    </ro-window>
  `,
  styles: `
    .smith-window {
      width: min(780px, calc(100vw - 24px));
      max-height: calc(100vh - 40px);
    }

    .smith-tabs {
      display: grid;
      grid-template-columns: minmax(max-content, 1fr);
      overflow-x: auto;
    }

    .smith-description {
      grid-column: 1 / -1;
      margin: 0;
      font-size: var(--fs-sm);
      color: var(--ro-muted);
    }

    .rune-form {
      display: grid;
      justify-items: start;
      gap: 6px;
    }

    .rune-form p {
      margin: 0;
    }

    .smith-body {
      display: grid;
      margin-top: 8px;
      grid-template-columns: 280px 1fr;
      gap: 12px;
      min-height: 0;
      overflow-y: auto;
    }

    .smith-side {
      min-width: 0;
    }

    .inv-filters {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 4px;
      margin-bottom: 8px;
    }

    .inv-chip {
      font: inherit;
      font-size: var(--fs-sm);
      font-weight: 800;
      color: #5a6a92;
      padding: 3px 9px;
      border-radius: 10px;
      cursor: pointer;
      background: var(--ro-panel-2);
      border: 1px solid var(--ro-line);
    }

    .inv-chip.active {
      color: #fff;
      background: var(--ro-title);
      border-color: var(--ro-blue-2);
      text-shadow: 1px 1px 0 #1d2d57;
    }

    .inv-chip:disabled {
      opacity: 0.55;
      cursor: default;
    }

    .inv-chip small {
      font-size: var(--fs-xs);
      font-weight: 700;
      opacity: 0.75;
    }

    .cand-list {
      display: flex;
      flex-direction: column;
      gap: 4px;
      max-height: 420px;
      overflow-y: auto;
    }

    .cand {
      font: inherit;
      color: inherit;
      text-align: start;
      display: grid;
      grid-template-columns: 34px 1fr auto;
      align-items: center;
      gap: 8px;
      padding: 4px 6px 4px 4px;
      cursor: pointer;
      background: #fff;
      border: 1px solid var(--ro-line);
      border-left-width: 3px;
      border-radius: 10px;
      text-align: left;
    }

    .cand:hover,
    .cand.sel {
      border-color: var(--ro-blue-1);
      box-shadow: 0 0 0 2px #6f8fd840;
    }

    .cand.sel {
      background: #f1f5ff;
    }

    .cand:is(.q0, .q1, .q2, .q3, .q4, .q5) { border-left-color: var(--quality-border); }

    .cand .ico {
      position: relative;
      width: 32px;
      height: 32px;
      display: flex;
      align-items: center;
      justify-content: center;
      background: var(--ro-slot);
      border: 1px solid var(--ro-slot-border);
      border-radius: 8px;
    }

    .cand .ico img {
      width: 24px;
      height: 24px;
      image-rendering: pixelated;
    }

    .cand-info {
      min-width: 0;
    }

    .cand-info b,
    .cand-info small {
      display: block;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .cand-info small {
      color: var(--ro-muted);
      font-size: var(--fs-xs);
    }

    .cand-side {
      display: flex;
      flex-direction: column;
      align-items: flex-end;
      gap: 3px;
    }

    .card-gems {
      color: #b04ab0;
      font-size: var(--fs-sm);
      white-space: nowrap;
      letter-spacing: 1px;
    }

    .gs {
      display: inline-flex;
      align-items: baseline;
      gap: 4px;
      padding: 0 7px;
      border-radius: 8px;
      font-size: var(--fs-xs);
      font-weight: 700;
      color: var(--ro-muted);
      background: var(--ro-panel-2);
      border: 1px solid var(--ro-line);
      white-space: nowrap;
    }

    .smith-detail {
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 6px;
    }

    .empty-note {
      color: #9ba6c2;
      font-size: var(--fs-sm);
      padding: 4px;
    }

    .eq-item {
      display: flex;
      gap: 10px;
    }

    .eq-item .big {
      width: 40px;
      height: 40px;
      padding: 6px;
      box-sizing: content-box;
      image-rendering: pixelated;
      flex: none;
      background: var(--ro-slot);
      border: 1px solid var(--ro-slot-border);
      border-radius: 12px;
    }

    .eq-item .icon-fallback {
      display: grid;
      place-content: center;
      color: var(--ro-muted);
    }

    .eq-info {
      flex: 1;
      min-width: 0;
    }

    .eq-name {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 4px 8px;
    }

    .eq-name b {
      font-size: var(--fs-md);
      font-weight: 900;
    }

    .eq-info .muted {
      display: block;
      color: var(--ro-muted);
      font-size: var(--fs-xs);
    }

    .base-stats {
      margin-top: 2px;
      font-weight: 800;
      color: #2f5fbf;
      font-size: var(--fs-xs);
    }

    .ref-ores {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }

    .ref-ore {
      display: grid;
      grid-template-columns: 28px 1fr auto;
      align-items: center;
      gap: 6px;
      padding: 6px 8px;
      cursor: pointer;
      text-align: left;
      font: inherit;
      color: var(--ro-text);
      background: #fff;
      border: 1px solid var(--ro-line);
      border-radius: 10px;
    }

    .ref-ore.sel {
      border-color: var(--ro-blue-2);
      background: #f1f5ff;
      box-shadow: 0 0 0 2px #3a5bb459;
    }

    .ref-ore img {
      width: 26px;
      height: 26px;
      image-rendering: pixelated;
    }

    .ref-ore .pct {
      font-size: var(--fs-md);
      font-weight: 900;
      color: var(--ro-blue-2);
    }

    .ref-ladder {
      display: grid;
      grid-template-columns: repeat(10, 1fr);
      gap: 3px;
      margin-bottom: 8px;
    }

    .forge-socket-offer { display: flex; flex-wrap: wrap; gap: 4px 8px; align-items: center; margin: 4px 0; }

    .forge-workshop {
      display: grid;
      gap: 6px;
    }

    .forge-workshop-row {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 6px;
      padding: 7px;
      border: 1px solid var(--ro-line);
      border-radius: 6px;
    }

    .forge-workshop-row strong {
      margin-inline-end: auto;
    }

    .forge-preview,
    .forge-options {
      display: grid;
      gap: 0.45rem;
    }

    .forge-options {
      min-inline-size: 0;
      margin: 0.6rem 0;
      padding: 0.75rem;
      border: 1px solid #8292ae;
      border-radius: 0.4rem;
    }

    .forge-options p {
      margin: 0;
    }

    .forge-choices {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(min(100%, 9rem), 1fr));
      gap: 0.45rem;
    }

    .forge-reroll-choices {
      grid-template-columns: repeat(auto-fit, minmax(min(100%, 13rem), 1fr));
    }

    .forge-choices .card {
      display: flex;
      align-items: center;
      gap: 0.4rem;
      padding: 0.6rem;
      border: 2px solid #8292ae;
      border-radius: 0.4rem;
      cursor: pointer;
    }

    .forge-choices .card:has(> :checked) {
      border-color: #396abd;
      background: #d8eafd;
    }

    .ref-ladder.forge-ladder {
      grid-template-columns: repeat(auto-fit, minmax(3.25rem, 1fr));
    }

    .ref-ladder span {
      padding: 2px 0;
      text-align: center;
      font-size: var(--fs-xs);
      font-weight: 800;
      line-height: 1.25;
      color: var(--ro-muted);
      background: var(--ro-panel-2);
      border: 1px solid var(--ro-line);
      border-radius: 6px;
    }

    .ref-ladder span b {
      display: block;
      color: var(--ro-text);
    }

    .ref-ladder span.done {
      background: #e2f3e6;
      border-color: #9fd2ab;
    }

    .ref-ladder span.next {
      border-color: var(--ro-blue-2);
      box-shadow: 0 0 0 2px #3a5bb44d;
    }

    .ref-ladder span.risk {
      color: #b03a2e;
    }

    .ref-safe,
    .ref-warn {
      padding: 6px 8px;
      margin: 6px 0;
      font-size: var(--fs-sm);
      font-weight: 700;
      border-radius: 8px;
    }

    .ref-safe {
      color: #2f7d45;
      background: #eaf7ed;
      border: 1px solid #b8e0c2;
    }

    .ref-warn {
      color: #b03a2e;
      background: #fdeeee;
      border: 1px solid #f0c4c0;
    }

    .box-title {
      font-weight: 900;
      font-size: var(--fs-sm);
      letter-spacing: 0.6px;
      text-transform: uppercase;
      color: var(--ro-blue-2);
      margin-bottom: 6px;
    }

    .ref-gain {
      display: grid;
      grid-template-columns: 1fr auto auto;
      gap: 2px 10px;
      margin: 6px 0;
      font-size: var(--fs-sm);
    }

    .ref-gain i {
      font-style: normal;
      font-weight: 800;
      color: var(--ro-blue-2);
    }

    .ref-gain .same {
      color: var(--ro-muted);
      font-weight: 400;
    }

    .ref-result {
      min-height: 20px;
      margin-top: 6px;
      font-weight: 800;
      text-align: center;
    }

    .ref-result.ok {
      color: #1f6b33;
    }

    .ref-result.fail {
      color: #a62626;
    }

    :is(.r0, .r1, .r2, .r3, .r4, .r5) { color: var(--quality-light-ink); }

    @media (max-width: 700px) {
      .smith-body {
        grid-template-columns: 1fr;
      }

      .smith-side .cand-list {
        max-height: 200px;
      }

      .ref-ladder {
        grid-template-columns: repeat(5, 1fr);
      }
    }
  `,
})
/** 以同一個庫存更新提交扣款或選擇已保存的詞條。 */
export class BlacksmithDialogComponent {
  /** 原作 `j$`：依角色記住上次選取的物品。 */
  private static readonly lastSelection = new Map<string, string>();

  private readonly manifestService = inject(AssetManifestService);
  private readonly overlay = inject(OverlayService);
  private readonly i18n = inject(TranslateService);
  private readonly storage = inject(LOCAL_STORAGE_PORT);
  private readonly injector = inject(Injector);
  private readonly smithTabs = viewChild<RoTabsComponent, ElementRef<HTMLElement>>(RoTabsComponent, { read: ElementRef });

  readonly character = input.required<Character>();
  readonly stash = input.required<AccountStash>();
  readonly otherCharacters = input<readonly EquipmentReference[]>([]);

  readonly refined = output<BlacksmithChangeEvent>();
  readonly closed = output<void>();
  readonly stashChanged = output<{ readonly stash: AccountStash }>();

  readonly activeTab = signal<WorkTab>(this.initialTab());
  readonly workTabs = computed(() => WORK_TABS.map((id) => ({ id, label: this.i18n.t(TAB_LABELS[id]) })));
  readonly activeLabel = computed(() => this.i18n.t(TAB_LABELS[this.activeTab()]));
  readonly sectionKey = computed(() => 'npc.blacksmith.work.' + this.activeTab());
  readonly filter = signal<SmithFilter>(DEFAULT_FILTER);
  readonly selectedUid = signal<string | null>(null);
  readonly lastMessage = signal<{ readonly ok: boolean; readonly text: string } | null>(null);

  readonly lockCost = FORGE_LOCK_COST;
  readonly rerollCost = forgeRerollCost;
  readonly selectedChoice = signal<number | null>(null);
  readonly saving = signal(false);

  /** 載入裝備文字並優先回到尚未選詞的裝備。 */
  constructor() {
    void this.i18n.preloadDomains(['npc', 'equipment', 'skill']);
    void this.manifestService.load().catch(() => undefined);
    effect(() => {
      const charId = this.character().id;
      if (this.filterTabs().some((filter) => filter.id === this.filter() && filter.disabled)) {
        this.filter.set(DEFAULT_FILTER);
      }
      if (this.selectedUid() !== null) return;
      const pending = this.candidateItems().find((gear) => {
        const state = readForgeState(gear);
        return state?.pending || state?.reroll;
      });
      const saved = pending?.uid ?? BlacksmithDialogComponent.lastSelection.get(charId);
      if (saved && this.candidateItems().some((g) => g.uid === saved)) {
        this.selectedUid.set(saved);
      }
    });
  }

  /** 讀取上次使用的頁籤。儲存空間不可用時開啟精煉。 */
  private initialTab(): WorkTab {
    try {
      const saved = this.storage.read(TAB_SETTING);
      return WORK_TABS.find((tab) => tab === saved) ?? 'refine';
    } catch {
      return 'refine';
    }
  }

  readonly ladderSteps = Array.from({ length: FORGE_MAX_REFINE }, (_, i) => i + 1);

  /** 列出可進行這項作業的裝備。材料與 Zeny 只限制提交。 */
  readonly candidates = computed<readonly GearInstance[]>(() => {
    const tab = this.activeTab();
    if (tab === 'runes') return [];

    const char = this.character();
    const stash = this.stash();
    const equippedSet = new Set(Object.values(char.equipped));
    const otherEquipped = new Set(this.otherCharacters()
      .filter(({ id }) => id !== char.id)
      .flatMap(({ equipped }) => Object.values(equipped)));

    return stash.inventory
      .filter((gear) => isRefinableGear(gear, char.id) && !otherEquipped.has(gear.uid))
      .filter((gear) => {
        if (tab === 'sockets') {
          return Object.values(ForgeSocketKind).some((kind) => {
            const quote = quoteForgeSocket(gear, kind);
            return quote !== undefined && quote.opened < quote.limit;
          });
        }

        if (tab === 'forge') {
          const state = readForgeState(gear);
          return !!(state?.pending || state?.reroll || forgeCraftState(gear)?.rolls.length);
        }

        const preview = getBlacksmithRefinePreview(gear, stash);
        return !!preview && preview.currentLevel < preview.maxLevel &&
          !preview.forge?.state.pending && !preview.forge?.state.reroll;
      })
      .sort((a, b) => {
        const eqDiff = Number(equippedSet.has(b.uid)) - Number(equippedSet.has(a.uid));
        return eqDiff || (b.refine ?? 0) - (a.refine ?? 0) || (b.quality ?? 0) - (a.quality ?? 0);
      });
  });

  readonly candidateItems = computed<readonly GearInstance[]>(() => {
    const flt = this.filter();
    if (flt === 'all') return this.candidates();
    return this.candidates().filter((gear) => getRefineKind(getEquipmentById(gear.itemId)) === flt);
  });

  readonly filterTabs = computed<readonly SmithTab[]>(() => {
    const list = this.candidates();
    const counts: Record<SmithFilter, number> = { all: list.length, weapon: 0, armor: 0 };
    for (const gear of list) {
      const kind = getRefineKind(getEquipmentById(gear.itemId));
      if (kind === 'weapon') counts.weapon += 1;
      else if (kind === 'armor') counts.armor += 1;
    }
    return [
      { id: 'all', nameKey: 'npc.inventory.filter.all', count: counts.all, disabled: false },
      { id: 'weapon', nameKey: 'npc.inventory.filter.weapons', count: counts.weapon, disabled: counts.weapon === 0 },
      { id: 'armor', nameKey: 'npc.inventory.filter.armors', count: counts.armor, disabled: counts.armor === 0 },
    ];
  });

  /** 只顯示仍屬於目前篩選結果的選取裝備。 */
  readonly selectedGear = computed<GearInstance | null>(() => {
    const uid = this.selectedUid();
    if (!uid) return null;
    return this.candidateItems().find((g) => g.uid === uid) ?? null;
  });

  readonly preview = computed(() => {
    const gear = this.selectedGear();
    return gear ? getBlacksmithRefinePreview(gear, this.stash()) : null;
  });

  /** 合成選單列出全套配方。 */
  readonly runeIds = Object.keys(RUNES) as readonly RuneId[];
  /** 合成按鈕使用目前配方的固定價格。 */
  readonly runeRecipes = RUNES;
  /** 選擇配方時先預覽，再由表單確認。 */
  readonly selectedRune = signal<RuneId>('poringGel');

  /** 接受有效符文 ID，避免遺失原配方預覽。 */
  selectRune(value: string): void {
    if (isRuneId(value)) this.selectedRune.set(value);
  }

  /** 將合成及圖鑑變更交給廣場保存。 */
  onCraftRune(event: Event): void {
    event.preventDefault();
    if (this.saving()) return;
    const stash = craftRune(this.stash(), this.selectedRune());
    if (stash) this.emitStash(stash);
  }

  /** 顯示三類孔位庫存、價格及開孔資格。 */
  readonly socketOffers = computed(() => {
    const gear = this.selectedGear();
    if (!gear) return [];
    return Object.values(ForgeSocketKind).flatMap((kind) => {
      const offer = getBlacksmithSocketOffer(gear, this.stash(), kind);
      return offer ? [offer] : [];
    });
  });

  /** 依資源種類翻譯開孔材料。 */
  socketMaterial(offer: ForgeSocketQuote): string {
    return offer.material === undefined ? this.i18n.t('equipment.sockets.fragments') : this.oreName(offer.material);
  }

  /** 把開孔及費用一起交給廣場保存。 */
  onOpenSocket(kind: ForgeSocketKind): void {
    const gear = this.selectedGear();
    if (!gear || this.saving()) return;
    const stash = openBlacksmithSocket(this.stash(), gear, kind, this.character().id, this.otherCharacters());
    if (stash) this.emitStash(stash);
  }

  /** 切換作業並保留仍可操作的裝備。 */
  selectTab(id: string): void {
    const tab = WORK_TABS.find((entry) => entry === id);
    if (!tab || tab === this.activeTab()) return;

    this.activeTab.set(tab);
    try {
      this.storage.write(TAB_SETTING, tab);
    } catch {
      // 儲存空間不可用時仍可切換頁籤。
    }

    const uid = this.selectedUid();
    const keepSelection = this.candidates().some((gear) => gear.uid === uid);
    if (!keepSelection) this.selectedUid.set(null);
    if (!this.candidateItems().length || (keepSelection && !this.selectedGear())) {
      this.filter.set(DEFAULT_FILTER);
    }
    this.selectedChoice.set(null);
    this.lastMessage.set(null);
  }

  selectFilter(id: SmithFilter): void {
    if (this.filter() === id) return;
    this.filter.set(id);
  }

  /** 切換檢視時清除尚未提交的選擇。 */
  selectGear(uid: string): void {
    this.selectedChoice.set(null);
    this.selectedUid.set(uid);
    BlacksmithDialogComponent.lastSelection.set(this.character().id, uid);
    this.lastMessage.set(null);
  }

  itemIcon(itemId: number): string | null {
    const manifest = this.manifestService.manifest();
    return manifest ? resolveManifestItemIconUrl(manifest, itemId) : null;
  }

  /** 裝備清單的完整提示，與角色視窗裝備欄共用同一份建構器。 */
  gearTooltip(gear: GearInstance): QualityTooltipContent {
    return gearTooltipContent({
      gear,
      title: this.displayName(gear),
      sockets: gear.cards.map((cardId) => (cardId === null ? null : this.cardName(cardId))),
    }, (key, args) => this.i18n.t(key, args));
  }

  /** 已鑲嵌卡片的顯示名稱；找不到時退回卡片編號。 */
  private cardName(cardId: number): string {
    const card = getCardById(cardId) ?? getExpandedCardById(cardId);
    return card ? this.i18n.t(card.englishName ?? card.name) : `#${cardId}`;
  }

  displayName(gear: GearInstance): string {
    return formatItemDisplayName({
      itemId: gear.itemId,
      refine: gear.refine,
      affixes: gear.affixes as readonly GearAffix[] | undefined,
    }, (key) => this.i18n.translate(key), this.i18n.locale());
  }


  /** 取得裝備中的狀態或欄位翻譯 key。 */
  statusKey(gear: GearInstance): string {
    if (this.isEquipped(gear.uid)) return 'npc.blacksmith.equipped';
    const slot = getEquipmentById(gear.itemId)?.slot;
    return slot ? GEAR_SLOT_KEYS[slot] : '';
  }

  filledCards(gear: GearInstance): number {
    return gear.cards.filter(Boolean).length;
  }

  cardGems(gear: GearInstance): string {
    const filled = this.filledCards(gear);
    return '◆'.repeat(filled) + '◇'.repeat(gear.cards.length - filled);
  }

  hasJewels(gear: GearInstance): boolean {
    return (gear.jewels ?? []).some(Boolean);
  }

  /** 計入新制品質、既有卡片與寶石。 */
  gearScore(gear: GearInstance): number {
    const def = getEquipmentById(gear.itemId);
    if (!def) return 0;
    const job = this.character().job;
    const cardSum = scoreCardSlots(gear.cards, job);
    const jewelMult = isTwoHandedWeapon(def) ? JEWEL_TWO_HANDED_MULTIPLIER : 1;
    const jewelSum = scoreJewelSlots(gear.jewels as readonly (string | null)[] | undefined, job, jewelMult);
    return calculateItemGearScore(
      {
        itemId: gear.itemId,
        quality: gear.quality,
        tier: gear.tier,
        refine: gear.refine,
        forge: gear.forge,
        affixPoolRules: gear.affixPoolRules,
        affixes: gear.affixes as readonly GearAffix[] | undefined,
      },
      job,
      { cardScoresSum: cardSum, jewelScoresSum: jewelSum },
    );
  }

  /** 顯示目前裝備的品質與實際部位。精煉預覽另顯示下一階品質。 */
  protected gearMeta(gear: GearInstance): string {
    return gearMetaText(gear, (key) => this.i18n.translate(key));
  }

  /** 取得新制品質的名稱，包含原作沒有的品質。 */
  forgeQualityText(quality: ForgeQuality): string {
    return this.i18n.t(`equipment.forge.quality.${FORGE_QUALITIES[quality].key}`);
  }

  /** 顯示玩家選擇後會取得的效果。 */
  forgeAffixText(quality: ForgeQuality, choice: ForgeRoll): string {
    const affix = forgeAffixAt(quality, choice);
    const forgeText = formatForgeSkillAffix(affix, (key, args) => this.i18n.t(key, args));
    if (forgeText) return forgeText;
    if (affix.skill) {
      return this.i18n.t('equipment.forge.skillDamage', {
        skill: this.i18n.t(`skill.${localeKeySegment(affix.skill)}.name`), percent: Math.round(affix.value * 100),
      });
    }
    return `+${affix.value} ${affix.stat.toUpperCase()}`;
  }

  isEquipped(uid: string): boolean {
    return Object.values(this.character().equipped).includes(uid);
  }

  /** 顯示階梯機率。下一級的機率包含已累計的保底。 */
  rateOf(step: number, info: NonNullable<ReturnType<typeof getBlacksmithRefinePreview>>): number {
    if (!info.forge) return getRefineSuccessRate(step);
    if (step === info.nextLevel && info.currentLevel < info.maxLevel) return info.successRate;
    return forgeStepAt(step)?.chance ?? 0;
  }

  baseStatsText(gear: GearInstance, level: number): string {
    const s = computeRefinedBaseStats(gear, level);
    const parts: string[] = [];
    if (s.atk > 0) parts.push(`+${s.atk} ATK`);
    if (s.matk > 0) parts.push(`+${s.matk} MATK`);
    if (s.def > 0) parts.push(`DEF ${this.fmtDef(s.def)}`);
    return parts.join(' · ') || '—';
  }

  /** 預覽確定會變動的數值。尚未取得的候選另列於選詞介面。 */
  gainRows(gear: GearInstance, info: ReturnType<typeof getBlacksmithRefinePreview>): GainRow[] {
    if (!info || info.currentLevel >= info.maxLevel) return [];
    const translate = (key: string, args?: Record<string, string | number>): string => this.i18n.translate(key, args);
    const skillName = (id: string): string => getSkill(id)?.name ?? id;

    const cur = computeRefinedBaseStats(gear, info.currentLevel);
    const next = computeRefinedBaseStats(gear, info.nextLevel);
    const max = computeRefinedBaseStats(gear, info.maxLevel);

    const rows: GainRow[] = [];
    const push = (k: string, x: string, y: string, mx: string): void => {
      if (x !== mx) rows.push({ k, x, y, same: x === y });
    };
    push('ATK', String(cur.atk), String(next.atk), String(max.atk));
    push('MATK', String(cur.matk), String(next.matk), String(max.matk));
    push('DEF', this.fmtDef(cur.def), this.fmtDef(next.def), this.fmtDef(max.def));
    if (info.forge) return rows;

    /** 顯示各精煉等級的屬性標記與實際數值。 */
    const affixTextAt = (refine: number): string[] =>
      buildGearAffixLines({ ...gear, refine }, translate, skillName).map(formatGearAffixLine);
    const curLines = affixTextAt(info.currentLevel);
    const nextLines = affixTextAt(info.nextLevel);
    const maxLines = affixTextAt(info.maxLevel);
    const len = Math.max(curLines.length, nextLines.length, maxLines.length);
    for (let i = 0; i < len; i++) {
      push('', curLines[i] ?? '', nextLines[i] ?? '', maxLines[i] ?? '');
    }
    return rows;
  }

  /** 將護甲顯示到一位小數。 */
  private fmtDef(value: number): string {
    return String(Math.round(value));
  }

  /** 查找精煉礦石名稱。未知的礦石仍以 ID 顯示。 */
  oreName(oreId: number): string {
    const ore = REFINE_ORES.find((entry) => entry.id === oreId);
    return ore ? this.i18n.t(`equipment.${ore.id}.name`) : `#${oreId}`;
  }

  readonly oreRecipe = computed(() => {
    const preview = this.preview();
    return preview?.forge ? forgeOreRecipe(preview.oreId) : undefined;
  });

  readonly canCraft = computed(() => {
    const recipe = this.oreRecipe();
    const stash = this.stash();
    return !!recipe && (stash.materials[recipe.input] ?? 0) >= recipe.count && (stash.zeny ?? 0) >= recipe.cost;
  });

  /** 提交一次已支付的升階選擇。 */
  onForgeChoice(level: number): void {
    const gear = this.selectedGear();
    const choice = this.selectedChoice();
    if (!gear || choice === null || this.saving()) return;
    const slot = this.preview()?.forge?.state.rolls.length;
    const stash = settleForgeAffix(this.stash(), gear.uid, level, choice, slot);
    if (!stash) return;
    this.selectedChoice.set(null);
    this.emitStash(stash);
  }

  /** 顯示剩餘的實際換詞次數。 */
  rerollsLeft(used = 0): number {
    return FORGE_REROLL_LIMIT - used;
  }

  /** 同時檢查材料、Zeny 和換詞剩餘次數。 */
  canPayReroll(quality: ForgeQuality, used = 0): boolean {
    return this.rerollsLeft(used) > 0 && (this.stash().materials[FORGE_REROLL_ORE] ?? 0) > 0 &&
      (this.stash().zeny ?? 0) >= forgeRerollCost(quality);
  }

  /** 提交鎖定或免費解除鎖定。 */
  onForgeLock(index: number): void {
    const gear = this.selectedGear();
    if (!gear || this.saving()) return;
    const stash = payForgeLock(this.stash(), gear, index);
    if (stash) this.emitStash(stash);
  }

  /** 支付本輪重擲，使候選可在重開後繼續選擇。 */
  onForgeReroll(index: number): void {
    const gear = this.selectedGear();
    if (!gear || this.saving()) return;
    const stash = payForgeReroll(this.stash(), gear, index);
    this.selectedChoice.set(null);
    if (stash) this.emitStash(stash);
  }

  /** 提交已保存的重擲選擇。 */
  onRerollChoice(index: number): void {
    const gear = this.selectedGear();
    const choice = this.selectedChoice();
    if (!gear || choice === null || this.saving()) return;
    const stash = settleForgeReroll(this.stash(), gear.uid, index, choice < 0 ? null : choice);
    this.selectedChoice.set(null);
    if (stash) this.emitStash(stash);
  }

  /** 提交濃縮礦的扣料與產物。 */
  onCraftClick(oreId: number): void {
    if (this.saving()) return;
    const stash = craftForgeOre(this.stash(), oreId);
    if (stash) this.emitStash(stash);
  }

  /** 暫停同一輪畫面的提交，直到父元件接收更新。 */
  private lockSubmission(): void {
    this.saving.set(true);
    queueMicrotask(() => this.saving.set(false));
  }

  /** 通知父元件保存完整庫存。 */
  private emitStash(stash: AccountStash): void {
    this.lockSubmission();
    this.stashChanged.emit({ stash });
  }

  /** 驗證目前庫存後執行精煉。舊制有爆裝風險時先確認。 */
  onRefineClick(): void {
    const gear = this.selectedGear();
    const info = this.preview();
    if (!gear || !info || !info.canRefine || this.saving()) return;

    const execute = () => {
      if (this.saving()) return;
      const outcome = performLocalRefine(
        this.character(),
        this.stash(),
        gear.uid,
        this.otherCharacters(),
      );
      if (!outcome.attempted) return;
      this.lockSubmission();
      const updatedGear = outcome.stash.inventory.find((entry) => entry.uid === gear.uid);
      if (updatedGear && readForgeState(updatedGear)?.pending) {
        this.selectTab('forge');
        this.selectedUid.set(gear.uid);
        afterNextRender(() => {
          const tabs = this.smithTabs()?.nativeElement;
          tabs?.querySelector<HTMLButtonElement>('[role="tab"][aria-selected="true"]')?.focus();
        }, { injector: this.injector });
      }
      if (outcome.success) {
        this.lastMessage.set({
          ok: true,
          text: this.i18n.translate('npc.blacksmith.refineSuccess', { n: outcome.newRefine }),
        });
      } else {
        this.lastMessage.set({
          ok: false,
          text: this.i18n.translate(info.forge ? 'equipment.forge.refinePreserved' : 'npc.blacksmith.refineFailure', {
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
          title: this.i18n.translate('npc.blacksmith.refine'),
          message: this.i18n.translate(
            'npc.blacksmith.confirmRisk',
            {
              p: info.successRate,
              what: this.displayName(gear),
            },
          ),
          actions: [
            { id: 'go', label: this.i18n.translate('npc.blacksmith.refine'), danger: true },
            { id: 'cancel', label: this.i18n.translate('global.close') },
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
