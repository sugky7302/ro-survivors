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
  viewChildren,
} from '@angular/core';
import { zenyToKafra, type AccountStash, type EquipmentReference, type GearInstance } from '@entities/account-stash';
import type { Character } from '@entities/character';
import {
  FORGE_MAX_REFINE,
  FORGE_REROLL_LIMIT,
  FORGE_REROLL_ORE,
  forgeCraftState,
  FORGE_QUALITIES,
  forgeAffixAt,
  forgeRuleAt,
  formatForgeSkillAffix,
  forgeStepAt,
  readForgeState,
  type ForgeQuality,
  type ForgeRoll,
  REFINE_ORES,
  buildGearAffixLines,
  formatGearAffixLine,
  computeRefinedBaseStats,
  formatItemDisplayName,
  getEquipmentById,
  getRefineKind,
  getRefineSuccessRate,
  type GearAffix,
  GearSlotKind,
  type ForgeSocketQuote,
  quoteForgeSocket,
  RUNES,
  type RuneId,
  ForgeSocketKind,
  gearMetaText,
} from '@entities/item';
import { getSkill } from '@entities/skill';
import { buildGearTooltip, computeGearInstanceScore } from '@features/inspect-gear';
import { AssetManifestService, resolveManifestItemIconUrl } from '@shared/lib/assets';
import { localeKeySegment, TranslatePipe, TranslateService } from '@shared/lib/i18n';
import { LOCAL_STORAGE_PORT } from '@shared/lib/storage';
import {
  RoGearIconComponent,
  DetailFooterComponent, OverlayService, RoButtonDirective, RoQualityTooltipDirective, RoTabsComponent, RoWindowComponent,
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
  FORGE_LOCK_KAFRA_COST,
  forgeRerollKafraCost,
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
const WORK_TABS = ['refine', 'sockets', 'forge', 'runes'] as const;
type WorkTab = typeof WORK_TABS[number];

const TAB_SETTING = 'ro-survivors:blacksmith-tab';

const TAB_LABELS: Readonly<Record<WorkTab, string>> = {
  refine: 'npc.blacksmith.refine',
  forge: 'equipment.forge.workshop',
  sockets: 'equipment.sockets.openTitle',
  runes: 'equipment.rune.craft',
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
  imports: [RoGearIconComponent, RoWindowComponent, RoButtonDirective, RoQualityTooltipDirective, RoTabsComponent, DetailFooterComponent, TranslatePipe],
  styleUrl: '../../../shared/styles/ro-workshop.css',
  template: `
    <ro-window
      class="work-window"
      [padded]="false"
      [windowTitle]="'npc.names.smith' | translate"
      [closable]="true"
      [closeLabel]="'global.close' | translate"
      (closed)="closed.emit()"
    >
      <span roWindowHeaderExtra class="work-wallet">{{ 'npc.workshop.kafra' | translate: { count: stash().kafra } }}</span>

      <div class="work-layout">
        <aside class="work-sidebar">
          @if (activeTab() === 'runes') {
            <h2 class="work-heading">{{ 'equipment.rune.chooseRune' | translate }}</h2>
            <div class="work-gear-list rune-list" role="group" [attr.aria-label]="'equipment.rune.chooseRune' | translate">
              @for (id of runeIds; track id) {
                @let rune = runeRecipes[id];
                <button #runeCard type="button" class="work-gear rune-card" [attr.data-rune]="id"
                  [attr.aria-pressed]="selectedRune() === id" [tabindex]="focusedRune() === id ? 0 : -1"
                  (click)="selectRune(id)" (keydown)="onRuneKeydown($event, id)">
                  <span class="work-icon"><img src="assets/icons/rk_runemastery.png" alt="" /></span>
                  <span class="rune-card-copy">
                    <strong>{{ rune.nameKey | translate }}</strong>
                    <small>{{ rune.effectKey | translate }}</small>
                    <small>{{ (stash().runeCatalog?.includes(id) ? 'equipment.rune.discovered' : 'equipment.rune.undiscovered') | translate }}</small>
                    <small>{{ 'equipment.rune.craftFor' | translate: { fragments: rune.fragments, kafra: runeCost(rune.zeny) } }}</small>
                  </span>
                </button>
              }
            </div>
          } @else {
            <h2 class="work-heading">{{ 'npc.shop.equipment' | translate }}</h2>
            <div class="inv-filters">
              @for (tab of filterTabs(); track tab.id) {
                <button type="button" class="inv-chip" [class.active]="filter() === tab.id"
                  [attr.aria-pressed]="filter() === tab.id" [disabled]="tab.disabled" (click)="selectFilter(tab.id)">
                  {{ tab.nameKey | translate }} <small>{{ tab.count }}</small>
                </button>
              }
            </div>
            <div class="cand-list work-gear-list">
              @for (gear of candidateItems(); track gear.uid) {
                <button type="button" class="cand work-gear quality-name"
                  [class.sel]="selectedGear()?.uid === gear.uid" [attr.aria-pressed]="selectedGear()?.uid === gear.uid"
                  [attr.data-uid]="gear.uid" [attr.data-quality]="gear.quality ?? 0"
                  [roQualityTooltip]="gearTooltip(gear)" (click)="selectGear(gear.uid)">
                  <ro-gear-icon [itemId]="gear.itemId" [quality]="gear.quality" />
                  <span class="work-card-copy">
                    <b class="work-card-name">{{ displayName(gear) }}</b>
                    <small class="work-card-meta">{{ statusKey(gear) | translate }}</small>
                    <span class="gs work-card-score">GS {{ gearScore(gear) }}</span>
                  </span>
                </button>
              } @empty {
                <p class="work-muted">{{ (sectionKey() + '.empty') | translate }}</p>
              }
            </div>
          }
        </aside>

        <section class="smith-detail work-main">
          @let gear = selectedGear();
          @let info = preview();
          <div class="work-item" [class.quality-card]="gear && activeTab() !== 'runes'"
            [attr.data-quality]="activeTab() === 'runes' ? null : gear?.quality">
            @if (activeTab() === 'runes') {
              <span class="work-icon"><img src="assets/icons/rk_runemastery.png" alt="" /></span>
              <div>
                <h2>{{ 'equipment.rune.craft' | translate }}</h2>
                <div class="work-muted">{{ 'equipment.rune.fragmentsHeld' | translate: { count: stash().runeFragments ?? 0 } }}</div>
              </div>
            } @else if (gear) {
              <ro-gear-icon [itemId]="gear.itemId" [quality]="gear.quality" size="large" />
              <div>
                <h2 class="quality-name" [attr.data-quality]="gear.quality ?? 0">{{ displayName(gear) }}</h2>
                <div class="work-muted gear-meta">{{ gearMeta(gear) }}</div>
              </div>
              <ro-detail-footer [details]="{ rows: [], badge: ('equipment.tooltip.gsBadge' | translate: { score: gearScore(gear) }) }" />
            }
          </div>
          <ro-tabs class="smith-tabs" appearance="underline" [tabs]="workTabs()" [activeId]="activeTab()"
            [ariaLabel]="'npc.names.smith' | translate" (activeIdChange)="selectTab($event)" />

          <div class="smith-panel" role="tabpanel" [attr.aria-label]="activeLabel()" [attr.data-work-tab]="activeTab()">
            @if (activeTab() === 'runes') {
              @let id = selectedRune();
              @let recipe = runeRecipes[id];
              <section class="work-box rune-preview">
                <h3 class="work-heading">{{ recipe.nameKey | translate }}</h3>
                <p>{{ recipe.effectKey | translate }}</p>
                <p class="work-muted">{{ (stash().runeCatalog?.includes(id) ? 'equipment.rune.discovered' : 'equipment.rune.undiscovered') | translate }}</p>
                <p>
                  {{ 'equipment.sockets.fragments' | translate }}
                  <b [class.ro-shortage]="(stash().runeFragments ?? 0) < recipe.fragments">{{ recipe.fragments }}</b>
                  <span aria-hidden="true"> · </span>
                  <b [class.ro-shortage]="stash().kafra < runeCost(recipe.zeny)">
                    {{ 'npc.workshop.kafra' | translate: { count: runeCost(recipe.zeny) } }}
                  </b>
                </p>
              </section>
            } @else if (gear && info) {
              @switch (activeTab()) {
                @case ('refine') {
                  <div class="work-pair">
                    <div>
                      <h3 class="work-heading">{{ 'npc.blacksmith.layout.refineTarget' | translate: { level: info.nextLevel } }}</h3>
                      <div class="work-box ore-card">
                        @if (itemIcon(info.oreId); as url) { <img [src]="url" alt="" /> }
                        <div>
                          <strong>{{ oreName(info.oreId) }}</strong>
                          <p class="work-muted">
                            {{ 'npc.workshop.needCount' | translate: { count: info.forge?.oreCount ?? 1 } }}
                            <span aria-hidden="true"> · </span>
                            <span [class.ro-shortage]="info.oreOwned < (info.forge?.oreCount ?? 1)">
                              {{ 'npc.workshop.ownedCount' | translate: { count: info.oreOwned } }}
                            </span>
                          </p>
                        </div>
                      </div>
                      <div class="cost-row">
                        <span class="work-muted">{{ 'npc.workshop.cost' | translate }}</span>
                        <strong [class.ro-shortage]="stash().kafra < (info.forge?.kafra ?? 0)">
                          {{ 'npc.workshop.kafra' | translate: { count: info.forge?.kafra ?? 0 } }}
                        </strong>
                      </div>
                      @if (oreRecipe(); as recipe) {
                        <button type="button" roButton size="small" [disabled]="!canCraft() || saving()" (click)="onCraftClick(info.oreId)">
                          {{ 'npc.workshop.craftOre' | translate: { name: oreName(info.oreId) } }}
                        </button>
                        <p class="work-muted">
                          <span [class.ro-shortage]="(stash().materials[recipe.input] ?? 0) < recipe.count">
                            {{ oreName(recipe.input) }} ×{{ recipe.count }}
                          </span>
                          <span aria-hidden="true"> · </span>
                          <span [class.ro-shortage]="stash().kafra < recipe.cost">
                            {{ 'npc.workshop.kafra' | translate: { count: recipe.cost } }}
                          </span>
                        </p>
                      }
                    </div>

                    <section class="work-box">
                      <h3 class="work-heading">{{ 'npc.blacksmith.layout.refinePreview' | translate }}</h3>
                      <div class="success-rate" [class.risky]="info.canBreak">
                        <span>{{ 'npc.blacksmith.layout.successRate' | translate }}</span><b>{{ info.successRate }}%</b>
                      </div>
                      <div class="ref-gain">
                        @for (row of gainRows(gear, info); track $index) {
                          @if (row.k) {
                            <strong>{{ row.k }}</strong>
                            <span>{{ row.x }}</span>
                            <span aria-hidden="true">→</span>
                            <b>{{ row.y }}</b>
                          } @else {
                            <span class="affix-preview">{{ row.x }} → <b>{{ row.y }}</b></span>
                          }
                        } @empty {
                          <span class="affix-preview work-muted">{{ baseStatsText(gear, info.currentLevel) }}</span>
                        }
                      </div>
                    </section>
                  </div>

                  @if (info.forge; as forge) {
                    <div class="work-muted refine-meta">
                      @if (forge.milestone && forge.milestoneQuality !== undefined && forge.milestoneQuality > forge.quality) {
                        <span data-forge-milestone>{{ 'equipment.forge.nextMilestone' | translate:
                          { level: forge.milestone, quality: forgeQualityText(forge.milestoneQuality) } }}</span>
                      } @else {
                        <span>{{ 'equipment.forge.maximumQuality' | translate }}</span>
                      }
                      <span>{{ 'npc.blacksmith.layout.failures' | translate: { count: forge.state.failures } }}</span>
                    </div>
                  }
                  <details class="work-disclosure">
                    <summary>{{ 'npc.blacksmith.layout.rates' | translate }}</summary>
                    <div class="ref-ladder">
                      @for (step of ladderSteps.slice(0, info.maxLevel); track step) {
                        <span [class.done]="step <= info.currentLevel" [class.next]="step === info.nextLevel"
                          [class.risk]="rateOf(step, info) < 100">+{{ step }}<b>{{ rateOf(step, info) }}%</b></span>
                      }
                    </div>
                  </details>
                }
                @case ('sockets') {
                  <h3 class="work-heading">{{ 'npc.blacksmith.layout.socketTitle' | translate }}</h3>
                  <div class="socket-scroll" tabindex="0" role="region" [attr.aria-label]="'npc.blacksmith.layout.socketTitle' | translate">
                    <table data-forge-sockets>
                      <thead>
                        <tr>
                          <th scope="col">{{ 'npc.blacksmith.layout.socketKind' | translate }}</th>
                          <th scope="col">{{ 'npc.blacksmith.layout.socketCount' | translate }}</th>
                          <th scope="col">{{ 'npc.blacksmith.layout.socketMaterial' | translate }}</th>
                          <th scope="col">{{ 'npc.workshop.cost' | translate }}</th>
                          <th scope="col">{{ 'npc.blacksmith.layout.socketAction' | translate }}</th>
                        </tr>
                      </thead>
                      <tbody>
                        @for (offer of socketOffers(); track offer.kind) {
                          @let hasRoom = offer.opened < offer.limit;
                          <tr>
                            <th scope="row">{{ ('equipment.sockets.' + offer.kind) | translate }}</th>
                            <td>{{ offer.opened }} / {{ offer.limit }}</td>
                            <td>
                              @if (hasRoom) {
                                <strong>{{ socketMaterial(offer) }} ×{{ offer.count }}</strong>
                                <small>
                                  <span [class.ro-shortage]="offer.owned < offer.count">
                                    {{ 'equipment.sockets.owned' | translate: { count: offer.owned } }}
                                  </span>
                                </small>
                              }
                            </td>
                            <td>
                              @if (hasRoom) {
                                <span [class.ro-shortage]="stash().kafra < offer.kafra">
                                  {{ 'npc.workshop.kafra' | translate: { count: offer.kafra } }}
                                </span>
                              }
                            </td>
                            <td>
                              <div class="socket-action">
                                @if (hasRoom) {
                                  @if (socketShortage(offer); as shortage) {
                                    <small><span class="ro-shortage">{{ shortage | translate }}</span></small>
                                  }
                                  <button type="button" roButton size="small"
                                    [attr.data-open-socket]="offer.kind" [disabled]="!offer.available || saving()"
                                    (click)="onOpenSocket(offer.kind)">{{ 'equipment.sockets.openTitle' | translate }}</button>
                                } @else if (offer.limit > 0) {
                                  <span class="socket-full"><span aria-hidden="true">✓</span> {{ 'npc.blacksmith.layout.socketFull' | translate }}</span>
                                } @else {
                                  <span class="work-muted">{{ 'npc.blacksmith.layout.socketLocked' | translate }}</span>
                                }
                              </div>
                            </td>
                          </tr>
                        }
                      </tbody>
                    </table>
                  </div>
                }
                @case ('forge') {
                  @if (info.forge; as forge) {
                    @let rule = forgeRuleAt(forge.state, info.currentLevel);
                    <div class="work-pair forge-pair">
                      <section>
                        <h3 class="work-heading">{{ 'equipment.forge.workshop' | translate }}</h3>
                        @if (forge.state.reroll; as reroll) {
                          <fieldset class="forge-options" data-reroll-choices>
                            <legend>{{ 'equipment.forge.reroll' | translate }}</legend>
                            <p>{{ 'equipment.forge.rerollPaid' | translate }}</p>
                            <div class="forge-choices forge-reroll-choices">
                              <label class="card">
                                <input type="radio" name="reroll-choice" [checked]="selectedChoice() === -1"
                                  (change)="selectedChoice.set(-1)" />
                                {{ 'equipment.forge.keepOriginal' | translate:
                                  { affix: forgeAffixText(rule, forge.state.rolls[reroll.index]!) } }}
                              </label>
                              @for (choice of reroll.choices; track $index) {
                                <label class="card">
                                  <input type="radio" name="reroll-choice" [checked]="selectedChoice() === $index"
                                    (change)="selectedChoice.set($index)" />
                                  {{ forgeAffixText(rule, choice) }}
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
                                  {{ forgeAffixText(rule, choice) }}
                                </label>
                              }
                            </div>
                          </fieldset>
                        } @else {
                          <div class="forge-workshop">
                            @for (roll of forge.state.rolls; track $index) {
                              @let locked = forge.state.locks?.includes($index) ?? false;
                              <div class="forge-workshop-row">
                                <strong>{{ forgeAffixText(rule, roll) }}</strong>
                                <span class="forge-action">
                                  <button type="button" roButton size="small" [attr.data-lock-affix]="$index"
                                    [attr.aria-pressed]="locked"
                                    [disabled]="saving() || (!locked && ((forge.state.locks?.length ?? 0) >= 2 || stash().kafra < lockCost))"
                                    (click)="onForgeLock($index)">
                                    {{ (locked ? 'npc.blacksmith.layout.unlock' : 'npc.blacksmith.layout.lock') | translate }}
                                  </button>
                                  <small class="work-muted">
                                    <span [class.ro-shortage]="!locked && stash().kafra < lockCost">
                                      {{ 'npc.workshop.kafra' | translate: { count: locked ? 0 : lockCost } }}
                                    </span>
                                  </small>
                                </span>
                                <span class="forge-action">
                                  <button type="button" roButton size="small" [attr.data-reroll-affix]="$index"
                                    [attr.aria-pressed]="rerollIndex() === $index"
                                    [disabled]="saving() || locked || !canPayReroll(forge.quality, forge.state.rerollsUsed)"
                                    (click)="rerollIndex.set($index)">
                                    {{ 'npc.blacksmith.layout.rerollSelect' | translate }}
                                  </button>
                                  <small class="work-muted">
                                    <span [class.ro-shortage]="stash().kafra < rerollCost(forge.quality)">
                                      {{ 'npc.workshop.kafra' | translate: { count: rerollCost(forge.quality) } }}
                                    </span>
                                  </small>
                                </span>
                              </div>
                            }
                          </div>
                        }
                      </section>
                      <section class="work-box">
                        <h3 class="work-heading">{{ 'npc.blacksmith.layout.forgePreview' | translate }}</h3>
                        <p>{{ (sectionKey() + '.description') | translate }}</p>
                        @if (!forge.state.pending && !forge.state.reroll) {
                          <p [class.ro-shortage]="rerollsLeft(forge.state.rerollsUsed) === 0">{{ 'equipment.forge.craftQuota' | translate:
                            { rerolls: rerollsLeft(forge.state.rerollsUsed), locks: forge.state.locks?.length ?? 0 } }}</p>
                          @if (forgeShortage(forge.quality); as shortage) {
                            <p class="ro-shortage" role="status">{{ shortage | translate }}</p>
                          }
                        }
                      </section>
                    </div>
                  }
                }
              }
            } @else if (candidates().length) {
              <p class="work-muted">{{ (activeTab() === 'refine' ? 'npc.blacksmith.chooseGear' : 'npc.blacksmith.chooseEquipment') | translate }}</p>
            }
          </div>
        </section>
      </div>

      <div roWindowFooter class="work-foot">
        @let error = lastMessage();
        @let shortage = footerHasShortage();
        <p class="work-foot-note work-muted" role="status" [class.ro-shortage]="error ? !error.ok : shortage">
          <span aria-hidden="true">ⓘ</span>
          <span [class.ref-warn]="!error && !shortage && activeTab() === 'refine' && preview()?.canBreak">
            @if (lastMessage(); as message) {
              {{ message.text }}
            } @else if (activeTab() === 'refine' && preview(); as info) {
              @let oreMissing = (info.forge?.oreCount ?? 1) - info.oreOwned;
              @let missingKafra = (info.forge?.kafra ?? 0) - stash().kafra;
              @if (oreMissing > 0) {
                {{ 'npc.blacksmith.layout.missingMaterial' | translate: { count: oreMissing, name: oreName(info.oreId) } }}
              } @else if (missingKafra > 0) {
                {{ 'npc.workshop.missingKafra' | translate: { count: missingKafra } }}
              } @else if (info.canBreak) {
                {{ 'npc.blacksmith.riskHint' | translate: { p: info.successRate } }}
                @if (selectedGear(); as gear) {
                  @if (hasJewels(gear)) { {{ 'npc.blacksmith.riskGemLoss' | translate }} }
                }
              } @else if (!info.forge) {
                {{ 'npc.blacksmith.safeHint' | translate: { n: info.safeLevel } }}
              } @else {
                {{ (sectionKey() + '.description') | translate }}
              }
            } @else if (activeTab() === 'sockets') {
              {{ 'npc.blacksmith.layout.socketNote' | translate }}
            } @else if (activeTab() === 'runes') {
              @let recipe = runeRecipes[selectedRune()];
              @let fragmentsMissing = recipe.fragments - (stash().runeFragments ?? 0);
              @let missingKafra = runeCost(recipe.zeny) - stash().kafra;
              @if (fragmentsMissing > 0) {
                {{ 'npc.blacksmith.layout.missingMaterial' | translate:
                  { count: fragmentsMissing, name: ('equipment.sockets.fragments' | translate) } }}
              } @else if (missingKafra > 0) {
                {{ 'npc.workshop.missingKafra' | translate: { count: missingKafra } }}
              } @else {
                {{ (sectionKey() + '.description') | translate }}
              }
            } @else {
              {{ (sectionKey() + '.description') | translate }}
            }
          </span>
        </p>
        @switch (activeTab()) {
          @case ('forge') {
            @if (preview()?.forge; as forge) {
              @if (forge.state.reroll; as reroll) {
                <button type="button" roButton variant="primary" data-confirm-reroll
                  [disabled]="selectedChoice() === null || saving()" (click)="onRerollChoice(reroll.index)">
                  {{ 'equipment.forge.chooseConfirm' | translate }}
                </button>
              } @else if (forge.state.pending; as pending) {
                <button type="button" roButton variant="primary" data-forge-confirm
                  [disabled]="selectedChoice() === null || saving()" (click)="onForgeChoice(pending.level)">
                  {{ 'equipment.forge.chooseConfirm' | translate }}
                </button>
              } @else {
                @let index = rerollIndex();
                <button type="button" roButton variant="primary" data-pay-reroll
                  [disabled]="index === null || saving() || forge.state.locks?.includes(index) ||
                    !canPayReroll(forge.quality, forge.state.rerollsUsed)"
                  (click)="index !== null && onForgeReroll(index)">
                  {{ 'equipment.forge.rerollFor' | translate: { kafra: rerollCost(forge.quality) } }}
                </button>
              }
            }
          }
          @case ('refine') {
            <button type="button" roButton variant="primary" data-refine
              [disabled]="!preview()?.canRefine || saving()" (click)="onRefineClick()">
              @if (preview(); as info) {
                {{ 'npc.blacksmith.refineTo' | translate: { n: info.nextLevel } }}
              } @else {
                {{ 'npc.blacksmith.refine' | translate }}
              }
            </button>
          }
          @case ('runes') {
            @let recipe = runeRecipes[selectedRune()];
            <button type="button" roButton variant="primary" data-craft-rune
              [disabled]="saving() || (stash().runeFragments ?? 0) < recipe.fragments || stash().kafra < runeCost(recipe.zeny)"
              (click)="onCraftRune()">
              {{ 'equipment.rune.craft' | translate }}
            </button>
          }
        }
      </div>
    </ro-window>
  `,
  styles: `
    .inv-filters { display: flex; gap: 4px; flex-wrap: wrap; }
    .inv-chip {
      flex: 1 0 auto;
      border: 1px solid var(--ro-line);
      border-radius: 99px;
      background: var(--ro-panel-2);
      padding: 6px 8px;
      color: var(--ro-text);
      font: inherit;
      font-weight: 800;
      cursor: pointer;
    }

    .inv-chip.active { background: var(--ro-title); color: #fff; border-color: var(--ro-blue-2); }
    .inv-chip:disabled { opacity: .5; cursor: default; }
    .inv-chip small { font-size: inherit; }
    .smith-tabs { display: block; min-width: 0; }
    .smith-panel { padding-top: 22px; min-width: 0; }
    .work-pair { display: grid; grid-template-columns: minmax(0, 1.12fr) minmax(0, 1fr); gap: 20px; }
    .work-box p { margin: 5px 0 0; }
    .ore-card { display: flex; align-items: center; gap: 12px; }
    .ore-card img { width: 32px; height: 32px; object-fit: contain; image-rendering: pixelated; }
    .cost-row, .refine-meta, .success-rate { display: flex; justify-content: space-between; gap: 8px; align-items: baseline; }
    .cost-row, .refine-meta { margin: 16px 0; }
    .success-rate { border-radius: 7px; padding: 7px 10px; background: light-dark(#e6f3e8, var(--ro-positive-panel)); color: light-dark(#21733e, var(--success)); font-weight: 800; }
    .success-rate b { font-size: 23px; }
    .success-rate.risky { background: light-dark(#fdf0ed, var(--ro-warm-panel)); color: light-dark(#98362a, var(--danger)); }
    .ref-gain { display: grid; grid-template-columns: 1fr auto auto auto; gap: 8px; margin-top: 14px; }
    .ref-gain b { color: var(--ro-blue-3); }
    .affix-preview { grid-column: 1 / -1; }
    .work-disclosure { margin-top: 14px; }
    .ref-ladder { display: grid; grid-template-columns: repeat(auto-fit, minmax(35px, 1fr)); gap: 3px; margin-top: 8px; }
    .ref-ladder span { border: 1px solid var(--ro-line); border-radius: 5px; padding: 3px; text-align: center; }
    .ref-ladder b { display: block; }
    .ref-ladder .done { background: light-dark(#e2f3e6, var(--ro-positive-panel)); }
    .ref-ladder .next { border-color: var(--ro-blue-2); }
    .ref-ladder .risk, .ref-warn { color: light-dark(#a33325, var(--danger)); }

    .socket-scroll { overflow-x: auto; border: 1px solid var(--ro-line); border-radius: 9px; }
    table { width: 100%; min-width: 480px; border-collapse: separate; border-spacing: 0; background: light-dark(#fdfdff, var(--ro-surface)); }
    th, td { padding: 12px; text-align: start; }
    thead { color: var(--ro-muted); background: var(--ro-panel-2); }
    tbody th { position: sticky; inset-inline-start: 0; background: light-dark(#fdfdff, var(--ro-surface)); }
    tbody :is(th, td) { border-top: 1px solid var(--ro-line); }
    td small { display: block; margin-top: 2px; color: var(--ro-muted); }
    .socket-action { display: flex; align-items: center; justify-content: space-between; gap: 6px; }
    .socket-action .ro-btn { margin: 0; white-space: nowrap; }
    .socket-full { color: light-dark(#21733e, var(--success)); white-space: nowrap; }

    .forge-workshop { display: grid; gap: 6px; }
    .forge-workshop-row {
      display: grid;
      grid-template-columns: minmax(0, 1fr) repeat(2, 92px);
      gap: 7px;
      align-items: start;
      padding: 6px 9px;
      border: 1px solid var(--ro-line);
      border-radius: 7px;
    }
    .forge-workshop-row strong { align-self: center; min-width: 0; overflow-wrap: anywhere; }
    .forge-action { display: grid; gap: 3px; text-align: center; }
    .forge-action .ro-btn { margin: 0; padding-inline: 3px; white-space: nowrap; }
    .forge-action small { white-space: nowrap; }
    .forge-workshop-row button[aria-pressed="true"] { outline: 2px solid var(--ro-blue-2); }
    .forge-options { min-inline-size: 0; margin: 0; padding: 8px; border: 1px solid var(--ro-line); border-radius: 8px; }
    .forge-options p { margin: 0 0 6px; }
    .forge-choices { display: grid; gap: 6px; }
    .forge-choices .card { display: flex; align-items: center; gap: 6px; padding: 6px; cursor: pointer; }
    .forge-choices .card:has(> :checked) { background: light-dark(#eaf0fb, var(--ro-panel-2)); }
    .rune-list { max-block-size: min(412px, 55dvh); overflow-y: auto; padding: 2px; }
    .rune-card-copy { display: grid; gap: 3px; grid-column: span 2; min-width: 0; overflow-wrap: anywhere; }
    .rune-card-copy small { color: var(--ro-muted); }
    .rune-preview { max-width: 440px; }
    .rune-preview h3 { color: var(--ro-blue-3); }

    @media (max-width: 950px) {
      .work-pair.forge-pair { grid-template-columns: 1fr; }
    }

    @media (max-width: 720px) {
      .work-pair { grid-template-columns: 1fr; gap: 12px; }
      .smith-panel { padding-top: 12px; }
      .rune-list { max-block-size: none; overflow-y: hidden; }
      .forge-workshop-row { grid-template-columns: minmax(0, 1fr) repeat(2, 88px); }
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
  private readonly runeCards = viewChildren<ElementRef<HTMLButtonElement>>('runeCard');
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

  protected readonly forgeRuleAt = forgeRuleAt;
  readonly lockCost = FORGE_LOCK_KAFRA_COST;
  readonly runeCost = zenyToKafra;
  readonly rerollCost = forgeRerollKafraCost;
  readonly selectedChoice = signal<number | null>(null);
  readonly rerollIndex = signal<number | null>(null);
  readonly saving = signal(false);

  /** 載入裝備文字並優先回到尚未選詞的裝備。 */
  constructor() {
    void this.i18n.preloadDomains(['npc', 'equipment', 'skill', 'attribute', 'card']);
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

  /** 列出可進行這項作業的裝備。材料與卡普拉點數只限制提交。 */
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
  readonly focusedRune = signal<RuneId>('poringGel');

  /** 點選或啟動卡片時更新配方，供底部按鈕確認。 */
  selectRune(id: RuneId): void {
    this.focusedRune.set(id);
    this.selectedRune.set(id);
  }

  /** 以方向鍵巡覽符文卡片。按下 Enter 採用目前聚焦的配方。 */
  onRuneKeydown(event: KeyboardEvent, id: RuneId): void {
    const index = this.runeIds.indexOf(id);
    const count = this.runeIds.length;
    let offset: number;
    switch (event.key) {
      case 'Enter':
        event.preventDefault();
        this.selectRune(id);
        return;
      case 'ArrowUp':
      case 'ArrowLeft': offset = -1; break;
      case 'ArrowDown':
      case 'ArrowRight': offset = 1; break;
      default: return;
    }
    event.preventDefault();
    const next = (index + offset + count) % count;
    this.focusedRune.set(this.runeIds[next]!);
    this.runeCards()[next]?.nativeElement.focus();
  }

  /** 將合成及圖鑑變更交給廣場保存。 */
  onCraftRune(): void {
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
  socketMaterial(offer: Pick<ForgeSocketQuote, 'material'>): string {
    return offer.material === undefined ? this.i18n.t('equipment.sockets.fragments') : this.oreName(offer.material);
  }

  /** 依開孔報價指出材料、卡普拉點數或兩者不足。 */
  socketShortage(offer: { readonly kafra: number; readonly count: number; readonly owned: number }): string | undefined {
    const materials = offer.owned < offer.count;
    const kafra = this.stash().kafra < offer.kafra;
    if (materials && kafra) return 'npc.workshop.shortBoth';
    if (materials) return 'npc.workshop.shortMaterial';
    if (kafra) return 'npc.workshop.shortKafra';
    return undefined;
  }

  /** 只在底部提示描述精煉或合成所缺的資源時標紅。 */
  protected footerHasShortage(): boolean {
    const stash = this.stash();
    if (this.activeTab() === 'runes') {
      const recipe = this.runeRecipes[this.selectedRune()];
      return (stash.runeFragments ?? 0) < recipe.fragments || stash.kafra < this.runeCost(recipe.zeny);
    }
    const quote = this.activeTab() === 'refine' ? this.preview() : null;
    return !!quote && (quote.oreOwned < (quote.forge?.oreCount ?? 1) || stash.kafra < (quote.forge?.kafra ?? 0));
  }

  /** 預覽重擲所缺的資源。已付費的選詞視窗不呼叫此方法。 */
  protected forgeShortage(quality: ForgeQuality): string | undefined {
    const stash = this.stash();
    const oreMissing = (stash.materials[FORGE_REROLL_ORE] ?? 0) < 1;
    const kafraMissing = stash.kafra < this.rerollCost(quality);
    if (oreMissing && kafraMissing) return 'npc.workshop.shortBoth';
    if (oreMissing) return 'npc.workshop.shortMaterial';
    if (kafraMissing) return 'npc.workshop.shortKafra';
    return undefined;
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
    this.focusedRune.set(this.selectedRune());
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
    this.rerollIndex.set(null);
    this.lastMessage.set(null);
  }

  selectFilter(id: SmithFilter): void {
    if (this.filter() === id) return;
    this.filter.set(id);
  }

  /** 切換檢視時清除尚未提交的選擇。 */
  selectGear(uid: string): void {
    this.selectedChoice.set(null);
    this.rerollIndex.set(null);
    this.selectedUid.set(uid);
    BlacksmithDialogComponent.lastSelection.set(this.character().id, uid);
    this.lastMessage.set(null);
  }

  /** 解析精煉素材的小圖。 */
  itemIcon(itemId: number): string | null {
    const manifest = this.manifestService.manifest();
    return manifest ? resolveManifestItemIconUrl(manifest, itemId) : null;
  }

  /** 裝備清單的完整提示，與角色視窗裝備欄共用同一份建構器。 */
  gearTooltip(gear: GearInstance): QualityTooltipContent {
    return buildGearTooltip(gear, this.character().job, this.manifestService.manifest(),
      (key, args) => this.i18n.t(key, args), this.i18n.locale());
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

  hasJewels(gear: GearInstance): boolean {
    return (gear.jewels ?? []).some(Boolean);
  }

  /** 計入新制品質、既有卡片與寶石。 */
  gearScore(gear: GearInstance): number {
    return computeGearInstanceScore(gear, this.character().job);
  }

  /** 顯示目前裝備的品質與實際部位。精煉預覽另顯示下一階品質。 */
  protected gearMeta(gear: GearInstance): string {
    const [quality, tier, slot] = gearMetaText(gear, (key) => this.i18n.translate(key)).split(' · ');
    return [quality, slot, tier].filter(Boolean).join(' · ');
  }

  /** 取得新制品質的名稱，包含原作沒有的品質。 */
  forgeQualityText(quality: ForgeQuality): string {
    return this.i18n.t(`equipment.forge.quality.${FORGE_QUALITIES[quality].key}`);
  }

  /** 顯示玩家選擇後會取得的效果。 */
  forgeAffixText(rule: ReturnType<typeof forgeRuleAt>, choice: ForgeRoll): string {
    const affix = forgeAffixAt(rule, choice);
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
    return !!recipe && (stash.materials[recipe.input] ?? 0) >= recipe.count && stash.kafra >= recipe.cost;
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

  /** 同時檢查材料、卡普拉點數 和換詞剩餘次數。 */
  canPayReroll(quality: ForgeQuality, used = 0): boolean {
    return this.rerollsLeft(used) > 0 && (this.stash().materials[FORGE_REROLL_ORE] ?? 0) > 0 &&
      this.stash().kafra >= this.rerollCost(quality);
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
    this.rerollIndex.set(null);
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
