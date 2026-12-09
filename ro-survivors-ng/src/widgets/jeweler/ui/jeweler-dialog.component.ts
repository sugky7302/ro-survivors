/**
 * 珠寶商視窗（#jeweler / Joyero）。
 * 單機版完整開放 3 個分頁：鑲嵌（set）、製作（craft）、粉碎（break），頂部即時顯示 Gem dust 與卡普拉點數。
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
import type { AccountStash, EquipmentReference, GearInstance } from '@entities/account-stash';
import type { Character } from '@entities/character';
import { JobId } from '@entities/job';
import { getJobLineage } from '@entities/talent';
import { ACTIVE_SKILL_SPECS, getJobSkillPool } from '@entities/skill';
import {
  ForgeSocketKind,
  WIND_FEATHER_SKILLS,
  RUNES,
  activeRuneWord,
  equippedRuneWords,
  isRuneId,
  matchRuneWord,
  possibleRuneWords,
  type WindFeatherSkill,
  FORGE_SOCKET_REMOVAL_COST,
  forgeSocketContents,
  formatItemDisplayName,
  getEquipmentById,
  getRarityByIndex,
  type GearAffix,
  gearMetaText,
  gearTooltipContent,
} from '@entities/item';
import { getCardById, getExpandedCardById } from '@entities/card';
import {
  JEWEL_BASIC_SKILL_PREFIX,
  JEWEL_BREAK_DUST,
  JEWEL_COLORS,
  JEWEL_COLOR_META,
  JEWEL_CRAFT_DUST_COST,
  JEWEL_CRAFT_KAFRA_COST,
  JEWEL_CRAFT_QUALITY_ODDS,
  JEWEL_FIXED_STATS,
  JEWEL_FIXED_STAT_LABELS,
  JEWEL_SKILL_TABLE,
  JEWEL_UTILITY_LABELS,
  canSocketJewelInSlot,
  getJewelBreakDust,
  getJewelValue,
  makeBasicJewelWhat,
  parseJewelKey,
  JewelColor,
  JewelQuality,
  type FixedJewelStatKey,
  type JewelBaseJobId,
  type JewelUtilityKind,
  type ParsedJewel,
} from '@entities/jewel';
import { AssetManifestService, resolveManifestIconUrl, resolveManifestItemIconUrl } from '@shared/lib/assets';
import { localeKeySegment, TranslatePipe, TranslateService } from '@shared/lib/i18n';
import {
  OverlayService,
  RoButtonDirective,
  RoQualityTooltipDirective,
  RoTabsComponent,
  RoWindowComponent,
  type QualityTooltipContent,
  type RoTabItem,
} from '@shared/ui';
import {
  breakJewelsInStash,
  canInsertForgeSocket,
  canManageForgeSockets,
  forgeSocketRemovalCost,
  insertForgeSocket,
  removeForgeSockets,
  type ForgeSocketAddress,
  type ForgeSocketRemoval,
  craftTargetedJewelInStash,
  isJewelSocketableGear,
  jewelSocketCount,
  socketOrRemoveJewelOnGear,
} from '../model/jeweler.rules';

export type JewelerTab = 'set' | 'craft' | 'break';

export interface JewelerChangeEvent {
  readonly stash: AccountStash;
  /** 啟用符文之語時，同一事件保存角色選擇。 */
  readonly character?: Character;
}

/** 各寶石顏色的顯示翻譯 key。 */
const COLOR_NAME_KEYS: Readonly<Record<JewelColor, string>> = {
  [JewelColor.Emerald]: 'npc.jeweler.color.emerald',
  [JewelColor.Ruby]: 'npc.jeweler.color.ruby',
  [JewelColor.Citrine]: 'npc.jeweler.color.citrine',
  [JewelColor.Topaz]: 'npc.jeweler.color.topaz',
  [JewelColor.Aquamarine]: 'npc.jeweler.color.aquamarine',
};

/** 可在寶石製作面板選擇的基礎職業。 */
const BASE_JOBS: readonly JewelBaseJobId[] = [
  JobId.Swordsman,
  JobId.Mage,
  JobId.Archer,
  JobId.Acolyte,
  JobId.Thief,
  JobId.Merchant,
];

interface OwnedJewelRow {
  readonly key: string;
  readonly parsed: ParsedJewel;
  readonly count: number;
  readonly label: string;
  readonly valueText: string;
  readonly dustEach: number;
  readonly colorCss: string;
  readonly iconUrl: string | null;
}

/** 孔位識別與目前顯示的鑲嵌物。 */
interface ForgeHoleRow extends ForgeSocketAddress {
  readonly id: string;
  readonly value: string | number | null;
}

/** 保留按下確認時的孔位和值，避免選擇改變後拆錯孔。 */
interface PendingSocketRemoval {
  readonly uid: string;
  readonly selection: readonly ForgeSocketRemoval[];
  readonly cost: number;
}

@Component({
  selector: 'ro-jeweler-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RoWindowComponent, RoTabsComponent, RoButtonDirective, RoQualityTooltipDirective, TranslatePipe],
  template: `
    <ro-window
      class="jw-window"
      [windowTitle]="'npc.names.jeweler' | translate"
      [closable]="false"
    >
      <div class="jw-top">
        <ro-tabs id="jw-tabs" [tabs]="tabItems()" [(activeId)]="activeTab" />
        @if (hasTier3Content()) {
          <div id="jw-wallet" class="jw-wallet">
            <span>{{ 'npc.jeweler.gemDust' | translate }}: <b>{{ stash().dust ?? 0 }}</b></span>
            <span>{{ 'npc.currency.kafra' | translate }}: <b>{{ stash().kafra }}</b></span>
          </div>
        }
      </div>

      <div id="jw-content">
      @switch (activeTab()) {
        @case ('set') {
          @if (socketableGear().length === 0) {
            <div class="empty-note jw-empty">
              {{
                'npc.jeweler.noGear'
                  | translate
              }}
            </div>
          } @else {
          <div class="jw-split">
            <aside class="jw-side">
              <div class="sub-head">{{ 'equipment.sockets.gear' | translate }} ({{ socketableGear().length }})</div>
              <div class="cand-list">
                @for (gear of socketableGear(); track gear.uid) {
                  <button
                    type="button"
                    class="cand-row"
                    [class.sel]="selectedGear()?.uid === gear.uid"
                    [roQualityTooltip]="gearTooltip(gear)"
                    (click)="selectGear(gear.uid)"
                  >
                    <span class="ico">
                      @if (itemIcon(gear.itemId); as url) {
                        <img [src]="url" alt="" />
                      }
                    </span>
                    <span class="cand-name" [class]="rarityCls(gear)">{{ gearName(gear) }}</span>
                    <span class="hole-badge">{{ gear.forge === undefined ? holesOf(gear).length : forgeHoles(gear).length }}</span>
                  </button>
                }
              </div>
            </aside>

            <section class="jw-detail">
              @if (selectedGear(); as gear) {
                <div class="gear-title" [class]="rarityCls(gear)">{{ gearName(gear) }}</div>
                <div class="muted gear-meta">{{ gearMeta(gear) }}</div>

                @if (gear.forge !== undefined) {
                  <p class="muted">{{ 'equipment.forge.balance' | translate: { zeny: stash().zeny ?? 0 } }}</p>
                  <div class="forge-holes" data-forge-holes>
                    @for (hole of forgeHoles(gear); track hole.id) {
                      <div class="forge-hole">
                        <button type="button" roButton size="small" [attr.data-forge-hole]="hole.id"
                          [attr.aria-pressed]="forgeHole()?.id === hole.id" (click)="forgeHoleId.set(hole.id)">
                          {{ ('equipment.sockets.' + hole.kind) | translate }} {{ hole.index + 1 }}
                          · {{ socketName(hole) }}
                        </button>
                        @if (hole.value !== null) {
                          <label>
                            <input type="checkbox" [checked]="isMarked(hole.id)" (change)="toggleRemove(hole.id)" />
                            {{ 'equipment.sockets.markRemoval' | translate: { zeny: removalPrice[hole.kind] } }}
                          </label>
                        }
                      </div>
                    }
                  </div>
                  @if (matchedWord(); as word) {
                    <div class="forge-word" data-rune-word>
                      <strong class="quality-name" [attr.data-quality]="word.quality">
                        {{ word.nameKey | translate }}
                      </strong>
                      <small>{{ (activeWord()?.uid === gear.uid ? 'equipment.rune.active' : 'equipment.rune.inactive') | translate }}</small>
                      <div>{{ word.effectKey | translate }}</div>
                      @if (word.assignsSkill && activeWord()?.uid === gear.uid) {
                        @if (character().runeWordChoice?.skill; as skill) {
                          <small>{{ ('equipment.rune.' + (windSkills().includes(skill) ? 'waitSkill' : 'invalidSkill')) | translate:
                            { skill: skillName(skill) } }}</small>
                        } @else {
                          <small>{{ 'equipment.rune.chooseSkill' | translate }}</small>
                        }
                      }
                    </div>
                  }
                  @if (recipePreviews().length) {
                    <details>
                      <summary>{{ 'equipment.rune.possible' | translate }}</summary>
                      @for (entry of recipePreviews(); track entry.word.id) {
                        <p>
                          <strong>{{ entry.word.nameKey | translate }}</strong>
                          <span> · {{ 'equipment.rune.missing' | translate: { runes: entry.missing.join(' → ') } }}</span>
                        </p>
                      }
                    </details>
                  }
                  @if (equippedWords().length || character().runeWordChoice) {
                    <form (submit)="saveActivation($event)">
                      <fieldset>
                        <legend>{{ 'equipment.rune.activation' | translate }}</legend>
                        <label for="forge-word-choice">{{ 'equipment.rune.chooseWord' | translate }}</label>
                        <select id="forge-word-choice" name="rune-word" #wordChoice
                          (change)="selectActivation(wordChoice.value)">
                          <option value="" [selected]="!activationUid()">{{ 'equipment.rune.off' | translate }}</option>
                          @for (entry of equippedWords(); track entry.uid) {
                            <option [value]="entry.uid" [selected]="activationUid() === entry.uid">{{ entry.word.nameKey | translate }}</option>
                          }
                        </select>
                        @if (activationWord()?.word?.assignsSkill) {
                          <label for="forge-word-skill">{{ 'equipment.rune.chooseSkill' | translate }}</label>
                          <select id="forge-word-skill" name="rune-skill" required #skillChoice
                            (change)="assignSkill(skillChoice.value)">
                            <option value="" [selected]="!assignment()">{{ 'equipment.rune.chooseSkill' | translate }}</option>
                            @for (id of windSkills(); track id) {
                              <option [value]="id" [selected]="assignment() === id">{{ skillName(id) }}</option>
                            }
                          </select>
                        }
                        <button type="submit" roButton size="small" data-rune-activate>{{ 'equipment.rune.saveChoice' | translate }}</button>
                      </fieldset>
                    </form>
                  }
                  @if (forgeHole(); as hole) {
                    @if (hole.value === null) {
                      <div class="sub-head">{{ 'equipment.sockets.insert' | translate }}</div>
                      <div class="jewel-list">
                        @for (entry of forgeChoices(); track entry.value) {
                          <button type="button" class="jewel-row" (click)="insert(gear, hole, entry.value)">
                            <span class="j-name">{{ entry.label }}
                              @if (entry.rune) { <small>{{ entry.rune | translate }}</small> }
                              @if (entry.preview) { <small>{{ entry.preview.nameKey | translate }}</small> }
                            </span>
                            <span class="j-qty">×{{ entry.count }}</span>
                          </button>
                        } @empty {
                          <div class="empty-note">{{ 'equipment.sockets.noCompatible' | translate }}</div>
                        }
                      </div>
                    }
                  }
                  <button type="button" roButton size="small" data-forge-remove
                    [disabled]="markedHoles().length === 0 || (stash().zeny ?? 0) < removalCost()"
                    (click)="confirmRemoval(confirmation, gear)">
                    {{ 'equipment.sockets.removeFor' | translate: { zeny: removalCost() } }}
                  </button>
                  <dialog #confirmation class="socket-confirmation" aria-labelledby="socket-confirm-title"
                    (close)="settleRemoval(confirmation)">
                    <h1 id="socket-confirm-title">{{ 'equipment.sockets.removeTitle' | translate }}</h1>
                    <p>{{ 'equipment.sockets.removeHint' | translate: { zeny: pendingRemoval()?.cost ?? 0 } }}</p>
                    <form method="dialog">
                      <button roButton value="cancel" autofocus>{{ 'global.close' | translate }}</button>
                      <button roButton value="confirm" variant="primary">{{ 'equipment.sockets.removeTitle' | translate }}</button>
                    </form>
                  </dialog>
                } @else {
                <div class="hole-row">
                  @for (key of holesOf(gear); track $index) {
                    <button
                      type="button"
                      class="hole-btn"
                      [class.sel]="selectedHole() === $index"
                      [class.filled]="key !== null"
                      (click)="selectedHole.set($index)"
                    >
                      @if (key) {
                        <span class="dot" [style.background]="colorCssOf(key)"></span>
                        <span class="quality-name" [attr.data-quality]="jewelQuality(key)">{{ formatJewelLabel(key) }}</span>
                      } @else {
                        <span class="muted">#{{ $index + 1 }}</span>
                      }
                    </button>
                  }
                </div>

                @if (currentHoleKey(); as curKey) {
                  <div class="remove-bar">
                    <button
                      type="button"
                      roButton
                      size="small"
                      variant="danger"
                      (click)="onRemoveFromHole(gear.uid, curKey)"
                    >
                      {{ 'npc.jeweler.unequip' | translate }}
                    </button>
                  </div>
                }

                <div class="sub-head">{{ 'npc.jeweler.socket' | translate }}</div>
                <div class="jewel-list">
                  @for (j of compatibleOwnedJewels(); track j.key) {
                    <button
                      type="button"
                      class="jewel-row"
                      (click)="onSocketToHole(gear.uid, j.key)"
                    >
                      <span class="dot" [style.background]="j.colorCss"></span>
                      <span class="j-name" [class]="'r' + j.parsed.quality">{{ j.label }}</span>
                      <span class="j-val">{{ j.valueText }}</span>
                      <span class="j-qty">×{{ j.count }}</span>
                    </button>
                  } @empty {
                    <div class="empty-note">{{ 'npc.jeweler.noJewels' | translate }}</div>
                  }
                </div>
                }
              }
            </section>
          </div>
          }
        }

        @case ('craft') {
          <div class="craft-layout">
            <div class="color-bar">
              @for (c of colors; track c) {
                <button
                  type="button"
                  class="color-btn"
                  [class.active]="craftColor() === c"
                  (click)="selectCraftColor(c)"
                >
                  <span class="dot" [style.background]="colorMeta[c].css"></span>
                  <span>{{ colorLabelKey(c) | translate }}</span>
                </button>
              }
            </div>

            <div class="craft-desc">{{ colorMeta[craftColor()].description }}</div>

            @if (craftColor() === 'r' || craftColor() === 'y') {
              <div class="job-bar">
                @for (jb of baseJobs; track jb) {
                  <button
                    type="button"
                    class="pill"
                    [class.active]="craftJob() === jb"
                    (click)="selectCraftJob(jb)"
                  >
                    {{ ('npc.jeweler.job.' + jb) | translate }}
                  </button>
                }
              </div>
            }

            <div class="target-grid">
              @for (opt of craftTargetOptions(); track opt.what) {
                <button
                  type="button"
                  class="pill"
                  [class.active]="craftWhat() === opt.what"
                  (click)="selectCraftWhat(opt.what)"
                >
                  {{ opt.label }}
                </button>
              }
            </div>

            @if (craftColor() === 'y' && craftUtilOptions().length > 0) {
              <div class="util-bar">
                @for (u of craftUtilOptions(); track u) {
                  <button
                    type="button"
                    class="pill"
                    [class.active]="craftUtil() === u"
                    (click)="craftUtil.set(u)"
                  >
                    {{ utilLabel(u) }}
                  </button>
                }
              </div>
            }

            <div class="odds-strip">
              @for (pct of craftOdds; track $index) {
                <span class="odd-chip" [class]="'r' + $index">Q{{ $index }}: {{ pct }}%</span>
              }
            </div>

            <div class="cost-box">
              <span>{{ 'npc.jeweler.gemDust' | translate }}: <b>{{ craftDustCost }}</b></span>
              <span>·</span>
              <span>{{ 'npc.currency.kafra' | translate }}: <b>{{ craftKafraCost }}</b></span>
            </div>

            @if (lastCraftedKey(); as crafted) {
              <div class="craft-reveal">
                <span class="dot" [style.background]="colorCssOf(crafted)"></span>
                <b class="quality-name" [attr.data-quality]="jewelQuality(crafted)">{{ formatJewelLabel(crafted) }}</b>
                <span>({{ formatJewelValue(crafted) }})</span>
              </div>
            }
          </div>
        }

        @case ('break') {
          <div class="break-layout">
            @if (hasHighRarityMarked()) {
              <div class="break-warn">
                {{ 'npc.jeweler.highRarityWarning' | translate }}
              </div>
            }

            <div class="jewel-list break-list">
              @for (j of allOwnedJewels(); track j.key) {
                <div class="jewel-row static">
                  <span class="dot" [style.background]="j.colorCss"></span>
                  <span class="j-name" [class]="'r' + j.parsed.quality">{{ j.label }}</span>
                  <span class="j-val">+{{ j.dustEach }} dust</span>
                  <div class="qty-step">
                    <button
                      type="button"
                      class="step-btn"
                      [disabled]="markedCount(j.key) <= 0"
                      (click)="adjustBreakCount(j.key, -1, j.count)"
                    >
                      −
                    </button>
                    <b>{{ markedCount(j.key) }} / {{ j.count }}</b>
                    <button
                      type="button"
                      class="step-btn"
                      [disabled]="markedCount(j.key) >= j.count"
                      (click)="adjustBreakCount(j.key, 1, j.count)"
                    >
                      +
                    </button>
                  </div>
                </div>
              } @empty {
                <div class="muted-empty">—</div>
              }
            </div>
          </div>
        }
      }
      </div>

      <div roWindowFooter class="btn-row pad">
        <button id="jw-close" type="button" roButton (click)="closed.emit()">
          {{ 'global.close' | translate }}
        </button>
        @if (activeTab() === 'break' && breakDustPreview() > 0) {
          <span class="dust-preview">+{{ breakDustPreview() }} {{ 'npc.jeweler.gemDust' | translate }}</span>
        }
        <span class="spacer"></span>
        @if (activeTab() === 'craft') {
          <button
            type="button"
            roButton
            variant="primary"
            [disabled]="!canCraft()"
            (click)="onCraftClick()"
          >
            {{ 'npc.jeweler.craft' | translate }}
          </button>
        } @else if (activeTab() === 'break') {
          <button
            type="button"
            roButton
            variant="danger"
            [disabled]="breakDustPreview() <= 0"
            (click)="onBreakClick()"
          >
            {{ 'npc.jeweler.break' | translate }}
          </button>
        }
      </div>
    </ro-window>
  `,
  styles: `
    .jw-window {
      width: min(820px, calc(100vw - 24px));
      max-height: calc(100dvh - 32px);
    }

    #jw-content {
      margin-top: 10px;
      min-height: 0;
    }

    .jw-empty {
      padding: 28px 12px;
      text-align: center;
      color: var(--ro-muted);
      font-size: var(--fs-md);
    }

    .jw-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      flex-wrap: wrap;
      margin-bottom: 10px;
    }

    .jw-wallet {
      display: flex;
      gap: 12px;
      font-size: var(--fs-xs);
      color: var(--ro-muted);
      padding: 4px 10px;
      border-radius: 999px;
      background: #fff;
      border: 1px solid var(--ro-line);
    }

    .jw-wallet b {
      color: var(--ro-blue-3);
      font-weight: 900;
    }

    .jw-split {
      display: grid;
      grid-template-columns: 240px 1fr;
      gap: 12px;
      min-height: 320px;
    }

    .jw-side {
      border-right: 1px solid var(--ro-line);
      padding-right: 10px;
      display: flex;
      flex-direction: column;
      gap: 6px;
    }

    .jw-detail,
    .craft-layout,
    .break-layout {
      display: flex;
      flex-direction: column;
      gap: 10px;
    }

    .sub-head {
      font-size: var(--fs-xs);
      font-weight: 900;
      color: var(--ro-blue-3);
    }

    .cand-list,
    .forge-word { margin-block: 8px; }
    .forge-word small, .j-name small { margin-inline-start: 6px; }
    fieldset select { margin-inline: 6px; font: inherit; }
    .forge-holes { display: grid; gap: 5px; margin-block: 8px; }
    .forge-hole { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
    .forge-hole button[aria-pressed="true"] { outline: 2px solid var(--ro-green); }
    .socket-confirmation { max-width: min(420px, 90vw); color: var(--ro-ink); background: var(--ro-panel); border: 1px solid var(--ro-line); }
    .socket-confirmation form { display: flex; gap: 8px; justify-content: end; }
    .socket-confirmation:modal, .socket-confirmation::backdrop { overscroll-behavior: contain; }
    .socket-confirmation::backdrop { overflow: hidden; }

    .jewel-list {
      display: flex;
      flex-direction: column;
      gap: 4px;
      max-height: 260px;
      overflow-y: auto;
    }

    .cand-row,
    .jewel-row {
      display: flex;
      align-items: center;
      gap: 7px;
      padding: 5px 8px;
      border-radius: 9px;
      border: 1px solid var(--ro-line);
      background: #fff;
      font: inherit;
      font-size: var(--fs-xs);
      text-align: left;
      cursor: pointer;
    }

    .jewel-row.static {
      cursor: default;
    }

    .cand-row.sel,
    .cand-row:hover,
    .jewel-row:not(.static):hover {
      border-color: var(--ro-blue-1);
      background: #eef3ff;
    }

    .ico {
      width: 24px;
      height: 24px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      flex: none;
    }

    .ico img {
      width: 20px;
      height: 20px;
      image-rendering: pixelated;
    }

    .cand-name,
    .j-name {
      flex: 1;
      font-weight: 800;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .hole-badge,
    .j-val,
    .j-qty {
      font-size: 11px;
      color: var(--ro-muted);
      font-weight: 800;
    }

    .gear-title {
      font-size: var(--fs-md);
      font-weight: 900;
    }

    .hole-row {
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
    }

    .hole-btn {
      min-width: 120px;
      padding: 8px 10px;
      border-radius: 10px;
      border: 1px dashed var(--ro-border);
      background: var(--ro-panel);
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font: inherit;
      font-size: var(--fs-xs);
      font-weight: 800;
      cursor: pointer;
    }

    .hole-btn.filled {
      border-style: solid;
      background: #fff;
    }

    .hole-btn.sel {
      border-color: var(--ro-blue-2);
      box-shadow: 0 0 0 2px rgba(58, 91, 180, 0.3);
    }

    .dot {
      width: 11px;
      height: 11px;
      border-radius: 50%;
      flex: none;
      display: inline-block;
    }

    .color-bar,
    .job-bar,
    .target-grid,
    .util-bar,
    .odds-strip {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }

    .color-btn,
    .pill {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      border: 1px solid var(--ro-line);
      background: #fff;
      color: var(--ro-text);
      font: inherit;
      font-size: var(--fs-xs);
      font-weight: 800;
      padding: 4px 10px;
      border-radius: 999px;
      cursor: pointer;
    }

    .color-btn.active,
    .pill.active {
      background: var(--ro-blue-2);
      border-color: var(--ro-blue-3);
      color: #fff;
    }

    .craft-desc {
      font-size: var(--fs-xs);
      color: var(--ro-muted);
    }

    .odd-chip {
      padding: 2px 8px;
      border-radius: 8px;
      background: var(--ro-panel);
      border: 1px solid var(--ro-line);
      font-size: 11px;
      font-weight: 900;
    }

    .cost-box {
      display: flex;
      gap: 8px;
      padding: 8px 12px;
      border-radius: 10px;
      background: var(--ro-panel);
      border: 1px solid var(--ro-line);
      font-size: var(--fs-xs);
    }

    .craft-reveal {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 10px 12px;
      border-radius: 10px;
      background: #eef9f1;
      border: 1px solid #96d1a4;
      color: #1f6b33;
      font-size: var(--fs-sm);
    }

    .break-warn {
      padding: 7px 10px;
      border-radius: 8px;
      background: #fff4df;
      border: 1px solid #e6c278;
      color: #824f00;
      font-size: var(--fs-xs);
      font-weight: 800;
    }

    .qty-step {
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }

    .step-btn {
      width: 24px;
      height: 24px;
      border-radius: 6px;
      border: 1px solid var(--ro-line);
      background: var(--ro-panel);
      font-weight: 900;
      cursor: pointer;
    }

    .dust-preview {
      font-size: var(--fs-xs);
      font-weight: 900;
      color: var(--ro-green);
      align-self: center;
    }

    .muted,
    .muted-empty {
      font-size: var(--fs-xs);
      color: var(--ro-muted);
    }

    :is(.r0, .r1, .r2, .r3, .r4, .r5) { color: var(--quality-light-ink); }

    @media (max-width: 680px) {
      .jw-split {
        grid-template-columns: 1fr;
      }

      .jw-side {
        border-right: 0;
        border-bottom: 1px solid var(--ro-line);
        padding-right: 0;
        padding-bottom: 8px;
      }
    }
  `,
})
export class JewelerDialogComponent {
  private readonly manifestService = inject(AssetManifestService);
  private readonly overlay = inject(OverlayService);
  private readonly i18n = inject(TranslateService);

  readonly character = input.required<Character>();
  readonly stash = input.required<AccountStash>();
  /** 檢查其他角色正在穿戴的裝備。 */
  readonly otherCharacters = input<readonly EquipmentReference[]>([]);

  readonly stashChanged = output<JewelerChangeEvent>();
  readonly closed = output<void>();

  private readonly defaultTab: JewelerTab = 'set';
  readonly activeTab = signal<string>(this.defaultTab);
  readonly selectedGearUid = signal<string | null>(null);
  readonly selectedHole = signal<number>(0);

  // Craft state
  readonly craftColor = signal<JewelColor>('g');
  readonly craftJob = signal<JewelBaseJobId>('swordsman');
  readonly craftWhat = signal<string>('str');
  readonly craftUtil = signal<JewelUtilityKind>('haste');
  readonly lastCraftedKey = signal<string | null>(null);

  // Break state
  readonly breakSelection = signal<Readonly<Record<string, number>>>({});

  readonly colors = JEWEL_COLORS;
  readonly colorMeta = JEWEL_COLOR_META;
  readonly baseJobs = BASE_JOBS;
  readonly craftOdds = JEWEL_CRAFT_QUALITY_ODDS;
  readonly craftDustCost = JEWEL_CRAFT_DUST_COST;
  readonly craftKafraCost = JEWEL_CRAFT_KAFRA_COST;
  readonly breakDustTable = JEWEL_BREAK_DUST;

  readonly hasTier3Content = computed(
    () =>
      this.socketableGear().some((gear) => jewelSocketCount(gear) > 0) ||
      this.allOwnedJewels().length > 0 ||
      (this.stash().dust ?? 0) > 0,
  );

  readonly tabItems = computed<readonly RoTabItem[]>(() => {
    const all: RoTabItem[] = [
      { id: 'set', label: this.i18n.translate('npc.jeweler.socket') },
      { id: 'craft', label: this.i18n.translate('npc.jeweler.craft') },
      { id: 'break', label: this.i18n.translate('npc.jeweler.break') },
    ];
    return this.hasTier3Content() ? all : [all[0]!];
  });

  /** 新制孔位選擇獨立於舊制寶石索引。 */
  readonly forgeHoleId = signal<string | null>(null);
  /** 本輪待拆卸的孔位。 */
  readonly removalIds = signal<readonly string[]>([]);
  /** 確認中使用的原始拆卸內容。 */
  readonly pendingRemoval = signal<PendingSocketRemoval | null>(null);
  /** 每一件鑲嵌物的拆卸費。 */
  readonly removalPrice = FORGE_SOCKET_REMOVAL_COST;

  /** 依各類孔位的原順序建立顯示列。 */
  forgeHoles(gear: GearInstance): readonly ForgeHoleRow[] {
    return Object.values(ForgeSocketKind).flatMap((kind) =>
      forgeSocketContents(gear, kind).map((value, index) => ({ id: `${kind}-${index}`, kind, index, value })));
  }

  /** 切換裝備後預設選擇第一孔。 */
  readonly forgeHole = computed(() => {
    const gear = this.selectedGear();
    if (!gear || gear.forge === undefined) return undefined;
    const holes = this.forgeHoles(gear);
    return holes.find(({ id }) => id === this.forgeHoleId()) ?? holes[0];
  });

  /** 依穿戴欄位排序顯示可啟用的配方。 */
  readonly equippedWords = computed(() => equippedRuneWords(this.character().equipped, this.stash().inventory));
  /** 顯示已實際啟用的配方，與暫存的選單不同。 */
  readonly activeWord = computed(() => activeRuneWord(
    this.character().equipped, this.stash().inventory, this.character().runeWordChoice));
  /** 顯示所選裝備已完成的配方。 */
  readonly matchedWord = computed(() => {
    const gear = this.selectedGear();
    return gear && matchRuneWord(gear);
  });
  /** 列出仍能依孔序完成的配方及缺少的符文。 */
  readonly recipePreviews = computed(() => {
    const gear = this.selectedGear();
    return gear ? possibleRuneWords(gear).filter((word) => word.id !== this.matchedWord()?.id).map((word) => ({
      word, missing: word.runes.filter((id, index) => gear.runes?.[index] !== id)
        .map((id) => this.i18n.t(RUNES[id].nameKey)),
    })) : [];
  });
  /** 選擇先保存在視窗，直到玩家送出。 */
  readonly requestedUid = signal<string | undefined>(undefined);
  /** 疾風翎所選技能需再次通過配戴和職業檢查。 */
  readonly requestedSkill = signal<WindFeatherSkill | undefined>(undefined);
  /** 保留同一個啟用選項的既有技能。 */
  readonly activationUid = computed(() => this.requestedUid() ?? this.activeWord()?.uid ?? '');
  /** 找出目前編輯中的配方。 */
  readonly activationWord = computed(() => this.equippedWords().find(({ uid }) => uid === this.activationUid()));
  /** 找出目前編輯中的技能。 */
  readonly assignment = computed(() => this.requestedSkill() ??
    (this.activationUid() === this.character().runeWordChoice?.uid ? this.character().runeWordChoice?.skill : undefined));
  /** 疾風翎只列出當前職業與武器可用的技能。 */
  readonly windSkills = computed(() => {
    const c = this.character();
    const weapon = this.stash().inventory.find(({ uid }) => uid === c.equipped['weapon']);
    const weaponType = weapon && getEquipmentById(weapon.itemId)?.wtype;
    return WIND_FEATHER_SKILLS.filter((id) => {
      const spec = ACTIVE_SKILL_SPECS[id];
      return spec && weaponType && getJobLineage(c.promotion ?? c.job).some((job) => getJobSkillPool(job).includes(id)) &&
        (!spec.weapons || spec.weapons.includes(weaponType));
    });
  });

  /** 用語系的技能名稱顯示已指派項目。 */
  skillName(id: WindFeatherSkill): string {
    return this.i18n.t(`skill.${localeKeySegment(id)}.name`);
  }

  /** 切換配方時清除其他配方的暫存技能。 */
  selectActivation(uid: string): void {
    this.requestedUid.set(uid);
    this.requestedSkill.set(undefined);
  }

  /** 暫存目前職業可用的技能。 */
  assignSkill(value: string): void {
    this.requestedSkill.set(this.windSkills().find((id) => id === value));
  }

  /** 儲存唯一啟用項。選擇關閉時明確保存 null。 */
  saveActivation(event: Event): void {
    event.preventDefault();
    const entry = this.activationWord();
    const skill = this.assignment();
    if ((this.activationUid() && !entry) ||
        (entry?.word.assignsSkill && (!skill || !this.windSkills().includes(skill)))) return;
    const runeWordChoice = { uid: entry?.uid ?? null, ...(entry?.word.assignsSkill && { skill }) };
    this.stashChanged.emit({ stash: this.stash(), character: { ...this.character(), runeWordChoice } });
    this.requestedUid.set(undefined);
    this.requestedSkill.set(undefined);
  }

  /** 只列出可鑲入目前空孔的已持有物件。 */
  readonly forgeChoices = computed(() => {
    const gear = this.selectedGear();
    const hole = this.forgeHole();
    if (!gear || !hole || hole.value !== null) return [];
    const character = this.character();
    const stock = hole.kind === ForgeSocketKind.Card ? this.stash().cards
      : hole.kind === ForgeSocketKind.Jewel ? this.stash().jewels ?? {} : this.stash().runes ?? {};
    return Object.entries(stock).flatMap(([key, count]) => {
      const value = hole.kind === ForgeSocketKind.Card ? Number(key) : key;
      if (count <= 0 || !canInsertForgeSocket(gear, hole, value, character.promotion ?? character.job)) return [];
      const rune = hole.kind === ForgeSocketKind.Rune && isRuneId(value) ? value : undefined;
      const preview = rune ? matchRuneWord({
        ...gear, runes: gear.runes?.map((id, index) => index === hole.index ? rune : id),
      }) : undefined;
      return [{ value, count, label: this.socketName({ ...hole, value }), rune: rune ? RUNES[rune].effectKey : undefined, preview }];
    });
  });

  /** 把所選孔位的目前鑲嵌物傳給報價與確認。 */
  readonly markedHoles = computed<readonly ForgeSocketRemoval[]>(() => {
    const gear = this.selectedGear();
    if (!gear || gear.forge === undefined) return [];
    return this.forgeHoles(gear).flatMap(({ id, kind, index, value }) =>
      value !== null && this.isMarked(id) ? [{ kind, index, value }] : []);
  });

  /** 顯示這一批拆卸的總費用。 */
  readonly removalCost = computed(() => forgeSocketRemovalCost(this.markedHoles()));

  /** 翻譯鑲入的卡片、寶石或空孔。未知符文仍能從舊存檔拆卸。 */
  socketName({ kind, value }: ForgeHoleRow): string {
    if (value === null) return this.i18n.t('equipment.sockets.empty');
    if (kind === ForgeSocketKind.Rune) {
      return this.i18n.t(isRuneId(value) ? RUNES[value].nameKey : 'equipment.rune.unknown');
    }
    if (kind === ForgeSocketKind.Jewel && typeof value === 'string') return this.formatJewelLabel(value);
    if (kind === ForgeSocketKind.Card && typeof value === 'number') {
      const card = getCardById(value) ?? getExpandedCardById(value);
      if (card) return this.i18n.translate(card.englishName ?? card.name);
    }
    return String(value);
  }

  /** 檢查該孔是否在目前拆卸選擇中。 */
  isMarked(id: string): boolean {
    return this.removalIds().includes(id);
  }

  /** 勾選或取消單一孔位。 */
  toggleRemove(id: string): void {
    this.removalIds.update((ids) => ids.includes(id) ? ids.filter((key) => key !== id) : [...ids, id]);
  }

  /** 提交有效的鑲嵌變更。 */
  insert(gear: GearInstance, hole: ForgeSocketAddress, value: string | number): void {
    const stash = insertForgeSocket(this.stash(), gear, hole, value, this.character(), this.otherCharacters());
    if (stash) this.stashChanged.emit({ stash });
  }

  /** 在原生對話框中確認總費用。 */
  confirmRemoval(dialog: HTMLDialogElement, gear: GearInstance): void {
    const selection = this.markedHoles();
    if (selection.length === 0 || dialog.open) return;
    this.pendingRemoval.set({ uid: gear.uid, selection, cost: this.removalCost() });
    dialog.showModal();
  }

  /** 確認後以最新庫存重新驗證並結算整批。 */
  settleRemoval(dialog: HTMLDialogElement): void {
    const confirmed = dialog.returnValue === 'confirm';
    dialog.returnValue = '';
    const request = this.pendingRemoval();
    this.pendingRemoval.set(null);
    if (!confirmed || !request) return;
    const gear = this.stash().inventory.find(({ uid }) => uid === request.uid);
    if (!gear) return;
    const stash = removeForgeSockets(this.stash(), gear, request.selection, this.character().id, this.otherCharacters());
    if (!stash) return;
    this.removalIds.set([]);
    this.stashChanged.emit({ stash });
  }

  readonly socketableGear = computed<readonly GearInstance[]>(() =>
    this.stash().inventory.filter((gear) => gear.forge === undefined ? isJewelSocketableGear(gear)
      : canManageForgeSockets(gear, this.character().id, this.otherCharacters()) && this.forgeHoles(gear).length > 0),
  );

  readonly selectedGear = computed<GearInstance | null>(() => {
    const list = this.socketableGear();
    const uid = this.selectedGearUid();
    if (uid) {
      const found = list.find((g) => g.uid === uid);
      if (found) return found;
    }
    return list[0] ?? null;
  });

  readonly currentHoleKey = computed<string | null>(() => {
    const gear = this.selectedGear();
    if (!gear) return null;
    return this.holesOf(gear)[this.selectedHole()] ?? null;
  });

  readonly allOwnedJewels = computed<readonly OwnedJewelRow[]>(() => {
    const manifest = this.manifestService.manifest();
    const jewels = this.stash().jewels ?? {};
    const rows: OwnedJewelRow[] = [];
    for (const [key, count] of Object.entries(jewels)) {
      if (count <= 0) continue;
      const parsed = parseJewelKey(key);
      if (!parsed) continue;
      const meta = JEWEL_COLOR_META[parsed.color];
      rows.push({
        key,
        parsed,
        count,
        label: this.formatJewelLabel(key),
        valueText: this.formatJewelValue(key),
        dustEach: getJewelBreakDust(key),
        colorCss: meta.css,
        iconUrl: manifest ? resolveManifestIconUrl(manifest, meta.icon) : null,
      });
    }
    return rows.sort((a, b) => b.parsed.quality - a.parsed.quality || a.key.localeCompare(b.key));
  });

  readonly compatibleOwnedJewels = computed<readonly OwnedJewelRow[]>(() => {
    const gear = this.selectedGear();
    if (!gear) return [];
    const def = getEquipmentById(gear.itemId);
    if (!def) return [];
    return this.allOwnedJewels().filter((row) => canSocketJewelInSlot(row.parsed.color, def.slot));
  });

  readonly craftTargetOptions = computed<readonly { readonly what: string; readonly label: string }[]>(() => {
    const color = this.craftColor();
    if (color === JewelColor.Emerald || color === JewelColor.Topaz || color === JewelColor.Aquamarine) {
      return JEWEL_FIXED_STATS[color].map((stat) => ({
        what: stat,
        label: JEWEL_FIXED_STAT_LABELS[stat],
      }));
    }
    const job = this.craftJob();
    const skillMap = JEWEL_SKILL_TABLE[job];
    const opts: { what: string; label: string }[] = [];
    for (const [skill, spec] of Object.entries(skillMap)) {
      if (color === JewelColor.Ruby && !spec.dmg) continue;
      const what = skill === 'basic' ? makeBasicJewelWhat(job) : skill;
      opts.push({ what, label: skill === 'basic' ? 'Basic Attack' : skill });
    }
    return opts;
  });

  readonly craftUtilOptions = computed<readonly JewelUtilityKind[]>(() => {
    if (this.craftColor() !== JewelColor.Citrine) return [];
    const job = this.craftJob();
    const what = this.craftWhat();
    const skill = what.startsWith('basic-') ? 'basic' : what;
    return JEWEL_SKILL_TABLE[job][skill]?.utils ?? ['haste'];
  });

  readonly canCraft = computed(() => {
    const st = this.stash();
    return (
      (st.dust ?? 0) >= JEWEL_CRAFT_DUST_COST &&
      st.kafra >= JEWEL_CRAFT_KAFRA_COST &&
      this.craftWhat().length > 0
    );
  });

  readonly breakDustPreview = computed(() => {
    let sum = 0;
    for (const [key, qty] of Object.entries(this.breakSelection())) {
      if (qty > 0) sum += getJewelBreakDust(key) * qty;
    }
    return sum;
  });

  readonly hasHighRarityMarked = computed(() =>
    Object.entries(this.breakSelection()).some(([key, qty]) => {
      if (qty <= 0) return false;
      const parsed = parseJewelKey(key);
      return !!parsed && parsed.quality >= JewelQuality.Epic;
    }),
  );

  constructor() {
    void this.i18n.preloadDomains(['equipment', 'skill']);
    effect(() => {
      if (!this.hasTier3Content() && this.activeTab() !== this.defaultTab) {
        this.activeTab.set(this.defaultTab);
      }
    });
    effect(() => {
      const opts = this.craftTargetOptions();
      if (opts.length > 0 && !opts.some((o) => o.what === this.craftWhat())) {
        this.craftWhat.set(opts[0]!.what);
      }
    });
    effect(() => {
      const utils = this.craftUtilOptions();
      if (utils.length > 0 && !utils.includes(this.craftUtil())) {
        this.craftUtil.set(utils[0]!);
      }
    });
  }

  selectGear(uid: string): void {
    this.forgeHoleId.set(null);
    this.removalIds.set([]);
    this.selectedGearUid.set(uid);
    this.selectedHole.set(0);
  }

  selectCraftColor(color: JewelColor): void {
    this.craftColor.set(color);
    this.lastCraftedKey.set(null);
  }

  selectCraftJob(job: JewelBaseJobId): void {
    this.craftJob.set(job);
  }

  selectCraftWhat(what: string): void {
    this.craftWhat.set(what);
  }

  /** 取得目前顏色的寶石名稱翻譯 key。 */
  colorLabelKey(c: JewelColor): string {
    return COLOR_NAME_KEYS[c];
  }

  utilLabel(u: JewelUtilityKind): string {
    return JEWEL_UTILITY_LABELS[u];
  }

  itemIcon(itemId: number): string | null {
    const manifest = this.manifestService.manifest();
    return manifest ? resolveManifestItemIconUrl(manifest, itemId) : null;
  }

  /** 有孔裝備的完整提示，與角色視窗裝備欄共用同一份建構器。 */
  gearTooltip(gear: GearInstance): QualityTooltipContent {
    return gearTooltipContent({
      gear,
      title: this.gearName(gear),
      sockets: gear.cards.map((cardId) => (cardId === null ? null : this.cardName(cardId))),
    }, (key, args) => this.i18n.t(key, args));
  }

  /** 顯示鑲嵌目標的品質、Tier 與部位。 */
  protected gearMeta(gear: GearInstance): string {
    return gearMetaText(gear, (key) => this.i18n.translate(key));
  }

  /** 已鑲嵌卡片的顯示名稱；找不到時退回卡片編號。 */
  private cardName(cardId: number): string {
    const card = getCardById(cardId) ?? getExpandedCardById(cardId);
    return card ? this.i18n.t(card.englishName ?? card.name) : `#${cardId}`;
  }

  gearName(gear: GearInstance): string {
    return formatItemDisplayName({
      itemId: gear.itemId,
      refine: gear.refine,
      affixes: gear.affixes as readonly GearAffix[] | undefined,
    }, (key) => this.i18n.translate(key), this.i18n.locale());
  }

  rarityCls(gear: GearInstance): string {
    return getRarityByIndex(gear.quality ?? 0).cls;
  }

  holesOf(gear: GearInstance): readonly (string | null)[] {
    const count = jewelSocketCount(gear);
    return Array.from({ length: count }, (_, idx) => (gear.jewels?.[idx] as string | null) ?? null);
  }

  /** 取得寶石品質階供名稱著色。無效的鑲嵌鍵回傳空值。 */
  protected jewelQuality(key: string): number | null {
    return parseJewelKey(key)?.quality ?? null;
  }

  colorCssOf(key: string): string {
    const parsed = parseJewelKey(key);
    return parsed ? JEWEL_COLOR_META[parsed.color].css : '#888';
  }

  formatJewelLabel(key: string): string {
    const parsed = parseJewelKey(key);
    if (!parsed) return key;
    const stone = this.i18n.translate(COLOR_NAME_KEYS[parsed.color]);
    const whatLabel =
      parsed.color === JewelColor.Ruby || parsed.color === JewelColor.Citrine
        ? this.i18n.t(parsed.what.startsWith(JEWEL_BASIC_SKILL_PREFIX)
            ? 'equipment.affix.basic' : `skill.${localeKeySegment(parsed.what)}.name`)
        : (JEWEL_FIXED_STAT_LABELS[parsed.what as FixedJewelStatKey] ?? parsed.what);
    return parsed.util ? `${stone} · ${whatLabel} (${JEWEL_UTILITY_LABELS[parsed.util]})` : `${stone} · ${whatLabel}`;
  }

  formatJewelValue(key: string): string {
    const parsed = parseJewelKey(key);
    if (!parsed) return '';
    const v = getJewelValue(parsed, 1);
    if (parsed.color === JewelColor.Emerald || parsed.what === 'hp' || parsed.what === 'regen') {
      return `+${v}`;
    }
    return `+${Math.round(v * 1000) / 10}%`;
  }

  onSocketToHole(gearUid: string, jewelKey: string): void {
    const existing = this.currentHoleKey();
    const run = () => {
      const res = socketOrRemoveJewelOnGear(this.stash(), gearUid, this.selectedHole(), jewelKey);
      if (res.ok) this.stashChanged.emit({ stash: res.stash });
    };
    if (existing) {
      void this.overlay
        .openDialog({
          title: this.i18n.translate('npc.jeweler.socket'),
          message: this.i18n.translate(
            'npc.jeweler.replacementWarning',
            { what: this.formatJewelLabel(existing) },
          ),
          actions: [
            { id: 'ok', label: this.i18n.translate('npc.jeweler.socket'), danger: true },
            { id: 'cancel', label: this.i18n.translate('global.close') },
          ],
        })
        .then((id) => {
          if (id === 'ok') run();
        });
    } else {
      run();
    }
  }

  onRemoveFromHole(gearUid: string, existingKey: string): void {
    void this.overlay
      .openDialog({
        title: this.i18n.translate('npc.jeweler.unequip'),
        message: this.i18n.translate(
          'npc.jeweler.replacementWarning',
          { what: this.formatJewelLabel(existingKey) },
        ),
        actions: [
          { id: 'ok', label: this.i18n.translate('npc.jeweler.unequip'), danger: true },
          { id: 'cancel', label: this.i18n.translate('global.close') },
        ],
      })
      .then((id) => {
        if (id !== 'ok') return;
        const res = socketOrRemoveJewelOnGear(this.stash(), gearUid, this.selectedHole(), null);
        if (res.ok) this.stashChanged.emit({ stash: res.stash });
      });
  }

  onCraftClick(): void {
    const res = craftTargetedJewelInStash(
      this.stash(),
      this.craftColor(),
      this.craftWhat(),
      this.craftColor() === JewelColor.Citrine ? this.craftUtil() : undefined,
    );
    if (!res.ok || !res.jewelKey) return;
    this.lastCraftedKey.set(res.jewelKey);
    this.stashChanged.emit({ stash: res.stash });
  }

  markedCount(key: string): number {
    return this.breakSelection()[key] ?? 0;
  }

  adjustBreakCount(key: string, delta: number, max: number): void {
    const next = Math.max(0, Math.min(max, this.markedCount(key) + delta));
    this.breakSelection.update((prev) => {
      const copy = { ...prev };
      if (next > 0) copy[key] = next;
      else delete copy[key];
      return copy;
    });
  }

  onBreakClick(): void {
    const res = breakJewelsInStash(this.stash(), this.breakSelection());
    if (!res.ok) return;
    this.breakSelection.set({});
    this.stashChanged.emit({ stash: res.stash });
  }
}
