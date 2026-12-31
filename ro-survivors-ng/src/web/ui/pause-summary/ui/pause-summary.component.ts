import { NgTemplateOutlet } from '@angular/common';
import type { RunItemHudView } from '@web/ui/battle-hud';
import { ChangeDetectionStrategy, Component, EventEmitter, inject, Output, input } from '@angular/core';
import { PlayerPreferencesRepository } from '@web/adapters/player-settings';
import { formatCompactNumber } from '@web/shared/number-format';
import { TranslatePipe, TranslateService, type TranslationArgs } from '@web/adapters/locale';
import { RoButtonDirective, RoItemIconDirective, RoQualityTooltipDirective, RoWindowComponent } from '@web/ui/controls';
import { displayBattleDps } from '@web/ui/dps-meter';
import { SummaryLootComponent, type SummaryLootItemView, type SummaryLootView } from './summary-loot.component';
import { pauseQuitAction, pauseQuitLabel } from '../model/pause-quit.rules';
import {
  computeSummaryDpsBarStyle, formatSummaryDpsLabel, type SummaryDpsBarStyle,
} from '../model/dps-summary.rules';

export const PausePhase = {
  Running: 'running',
  Paused: 'paused',
  Picker: 'picker',
  Victory: 'victory',
  Defeat: 'defeat',
} as const;

/** 限制暫停介面可呈現的戰鬥階段。 */
export type PausePhase = (typeof PausePhase)[keyof typeof PausePhase];

/** 房間遠征已完成結算的區域收入。只用於顯示，不參與本區獎勵計算。 */
interface SettledArea {
  readonly floor?: number;
  readonly stage: string;
  readonly victory: boolean;
  readonly exp: number;
  readonly gold: number;
  readonly kills: number;
  readonly gear: number;
  readonly cards: number;
  readonly shards: number;
}

/** 單一技能傷害列。 */
export interface SummaryDpsView {
  /** 原作技能名稱鍵（或已翻譯顯示名稱）。 */
  readonly name: string;
  readonly damage: number;
  readonly dps: number;
  /** 占總傷害比例 0..1。 */
  readonly ratio: number;
  /** 選用：命中／觸發類型鍵（對齊原作 `Dw` `part`，非 `Golpe`／基礎 `Cono` 時顯示 `· <類型>`）。 */
  readonly part?: string;
  /** 選用：是否為基礎武器攻擊（用於原作 `hR = "Cono"` 隱藏字尾判定）。 */
  readonly isBasic?: boolean;
}

/** 依實際扣除 HP 排序的結算資料。所有來源名稱皆已翻譯。 */
export interface SummaryIncomingDamageView {
  readonly rows: readonly {
    readonly id: string;
    readonly label: string;
    readonly damage: number;
    readonly ratio: number;
  }[];
  readonly total: number;
  readonly partial: boolean;
  readonly fatal?: Readonly<{ label: string; damage: number }>;
}

/** 結算時仍存活的首領進度，所有文字皆已翻譯。 */
export interface SummaryBossView {
  readonly name: string;
  /** 剩餘血量比例 0..1。 */
  readonly remainingRatio: number;
  readonly effectiveDps: number;
  /** 時限內通關所需的平均輸出；無時限關卡省略。 */
  readonly requiredDps?: number;
  /** 還需提高的輸出比例（所需 ÷ 有效 − 1）；輸出已足夠或尚未輸出時省略。 */
  readonly dpsGapRatio?: number;
}

/** 戰鬥結算介面使用的經驗、戰利品與統計資料。 */
export interface PauseSummaryView {
  readonly victory: boolean;
  /** 結束原因，決定標題與是否顯示首領戰況。 */
  readonly outcome: 'victory' | 'death' | 'timeout' | 'retreat';
  /** 失敗時仍存活的首領進度。 */
  readonly boss?: SummaryBossView;
  readonly oldBaseLevel: number;
  readonly oldJobLevel: number;
  readonly incomingDamage?: SummaryIncomingDamageView;
  readonly elapsedMs: number;
  readonly levelReached: number;
  readonly kills: number;
  readonly bossKills: number;
  /** 本局結算時剩餘的場內 Zeny。 */
  readonly zenyEarned: number;
  /** 已將場內金幣換成並匯入帳號的點數。重播或作弊局省略。 */
  readonly convertedKafra?: number;
  /** 已翻譯的職業名稱。 */
  readonly jobName: string;
  /** 是否顯示經驗區（原作 `t` 存在時才顯示）。 */
  readonly hasExp: boolean;
  readonly baseExpGained: number;
  readonly baseLevelsGained: number;
  readonly newBaseLevel: number;
  readonly statPointsGained: number;
  /** Base 經驗條比例 0..1（滿級為 1）。 */
  readonly baseExpRatio: number;
  readonly isBaseMaxLevel: boolean;
  readonly jobExpGained: number;
  /** 和本局 Job 經驗一併顯示的歸零原因。 */
  readonly jobExpNotice?: { readonly key: string; readonly args?: TranslationArgs };
  readonly jobLevelsGained: number;
  readonly newJobLevel: number;
  readonly talentPointsGained: number;
  /** Job 經驗條比例 0..1。 */
  readonly jobExpRatio: number;
  readonly isJobMaxLevel: boolean;
  /** 已轉職（原作轉職後 job 條為空）。 */
  /** go-items：裝備、寶石、節慶球。 */
  readonly cheatCommands?: readonly string[];
  readonly lootItems: readonly SummaryLootItemView[];
  /** go-cards：卡片。 */
  readonly lootCards: readonly SummaryLootItemView[];
  /** 本次追蹤的冒險目標進度，已翻譯成一行一行的文字。沒有追蹤目標時省略。 */
  readonly goalLines?: readonly string[];
  readonly dps: readonly SummaryDpsView[];
  readonly totalDamage: number;
  /** 無盡之塔結算資料（原作 dW）。樓層模式（floorsNext 非 null）時隱藏 Puntuación/Mejor combo。 */
  readonly endless?: {
    readonly floorsNext: number | null;
    readonly score: number;
    readonly bestCombo: number;
    readonly startFloor: number;
    readonly clearedFloors: number;
    readonly pointsEarned: number;
    /** 原作 dW 的「Puntos libres」（M = earned - spent）。 */
    readonly freePoints: number;
  };
}

/** 顯示戰鬥暫停操作與結算。戰敗時呈現本局受傷統計。 */
@Component({
  selector: 'pause-summary',
  imports: [NgTemplateOutlet, RoItemIconDirective, RoQualityTooltipDirective, TranslatePipe, RoWindowComponent, RoButtonDirective, SummaryLootComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ng-template #runBag>
      @if (runItems()?.length) {
        <section class="go-box run-bag">
          <h3 class="go-box-title">{{ 'hud.drawer.items' | translate }}</h3>
          <div>
            @for (item of runItems(); track item.itemId ?? item.id) {
              <img [roItemIcon]="item.icon" [roRunItemId]="item.itemId" width="32" height="32"
                [alt]="item.id | translate" tabindex="0" [roQualityTooltip]="item.tooltip ?? { title: item.id | translate }" />
            }
          </div>
        </section>
      }
    </ng-template>
    @if (phase() === 'paused') {
      <div class="overlay">
        <ro-window class="small-window" [windowTitle]="'battle.pause.title' | translate">
          <div class="pause-btns">
            <button roButton type="button" (click)="resume.emit()">{{ 'battle.pause.resume' | translate }}</button>
            <button roButton type="button" (click)="openOptions.emit()">{{ 'battle.summary.options' | translate }}</button>
            <button roButton type="button" (click)="quit()">{{ quitLabel() | translate }}</button>
            @if (endless() && !floorMode()) {
              <button roButton type="button" (click)="abort.emit()">{{ 'battle.summary.endTheRun' | translate }}</button>
            }
          </div>
          <ng-container [ngTemplateOutlet]="runBag" />
          @if (pausedLoot(); as loot) {
            @if (loot.items.length || loot.cards.length) {
              <ro-summary-loot class="paused-loot" [items]="loot.items" [cards]="loot.cards" />
            }
          }
        </ro-window>
      </div>
    }
    @if (summary(); as s) {
      @let history = roomHistory();
      @let lastArea = history?.at(-1);
      @let continuing = s.victory && (lastArea?.stage === 'prontera' || (lastArea?.floor ?? 5) < 5);
      @let heading = continuing ? 'battle.rooms.areaClear' : s.victory ? 'battle.rooms.complete' : 'battle.rooms.fallen';
      <div class="overlay">
        <ro-window class="summary-window" [windowTitle]="(history ? heading : titleKey(s.outcome)) | translate">
          <div class="go-stats">
           <div class="go-left">
            @if (s.boss; as boss) {
              <section class="go-box" data-testid="summary-boss">
                <div class="go-box-title"><span>{{ 'battle.summary.bossTitle' | translate }}</span></div>
                <p class="boss-line">{{ 'battle.summary.bossRemaining' | translate: { name: boss.name, pct: pct(boss.remainingRatio) } }}</p>
                <div class="bar boss"><div [style.width.%]="expPct(boss.remainingRatio)"></div></div>
                <div class="boss-dps">
                  <span>{{ 'battle.summary.bossEffectiveDps' | translate }} <b>{{ fmtDamage(boss.effectiveDps) }}</b></span>
                  @if (boss.requiredDps !== undefined) {
                    <span>{{ 'battle.summary.bossRequiredDps' | translate }} <b>{{ fmtDamage(boss.requiredDps) }}</b></span>
                  }
                </div>
                @if (boss.dpsGapRatio !== undefined) {
                  <p class="boss-gap">{{ 'battle.summary.bossDpsGap' | translate: { pct: pct(boss.dpsGapRatio) } }}</p>
                } @else if (boss.requiredDps !== undefined && boss.effectiveDps >= boss.requiredDps) {
                  <p class="boss-gap">{{ 'battle.summary.bossDpsOnTrack' | translate }}</p>
                }
              </section>
            }
            <section class="go-box">
              <div class="go-box-title"><span>{{ 'battle.summary.run' | translate }}</span></div>
              <div class="go-chips">
                <div class="go-chip"><span>{{ 'battle.summary.job' | translate }}</span><b>{{ s.jobName }}</b></div>
                <div class="go-chip"><span>{{ 'battle.summary.time' | translate }}</span><b>{{ clock(s.elapsedMs) }}</b></div>
                <div class="go-chip"><span>{{ 'battle.summary.runLevel' | translate }}</span><b>{{ s.levelReached }}</b></div>
                <div class="go-chip"><span>{{ 'battle.summary.monsters' | translate }}</span><b>{{ fmt(s.kills) }}</b></div>
                <div class="go-chip"><span>{{ 'battle.summary.bosses' | translate }}</span><b>{{ fmt(s.bossKills) }}</b></div>
                <div class="go-chip" [class.go-conversion]="s.convertedKafra !== undefined">
                  @if (s.convertedKafra !== undefined) {
                    <b>{{ 'battle.summary.zenyConverted' | translate: { zeny: fmt(s.zenyEarned), kafra: fmt(s.convertedKafra) } }}</b>
                  } @else {
                    <span>{{ 'battle.summary.zeny' | translate }}</span><b>{{ fmt(s.zenyEarned) }}</b>
                  }
                </div>
                @if (s.endless; as tower) {
                  @if (showTowerScore(s.endless)) {
                    <div class="go-chip"><span>{{ 'battle.ui.score' | translate }}</span><b>{{ fmt(tower.score) }}</b></div>
                    <div class="go-chip"><span>{{ 'battle.summary.bestCombo' | translate }}</span><b>{{ fmt(tower.bestCombo) }}</b></div>
                  }
                  <div class="go-chip"><span>{{ 'battle.replay.floor' | translate }}</span><b>{{ tower.startFloor + tower.clearedFloors - (tower.clearedFloors > 0 ? 1 : 0) }}</b></div>
                  <div class="go-chip"><span>{{ 'battle.summary.floorsCleared' | translate }}</span><b>{{ tower.clearedFloors }}</b></div>
                  <div class="go-chip"><span>{{ 'battle.summary.towerPoints' | translate }}</span><b>+{{ tower.pointsEarned }}</b></div>
                  <div class="go-chip"><span>{{ 'battle.summary.freePoints' | translate }}</span><b>{{ tower.freePoints }}</b></div>
                  @if (tower.floorsNext !== null && !s.cheatCommands?.length) {
                    <button roButton type="button" (click)="continueFloor.emit(tower.startFloor + tower.clearedFloors)">{{ 'battle.summary.continueOnFloorN' | translate: { n: tower.startFloor + tower.clearedFloors } }}</button>
                  }
                }
              </div>
            </section>

            @if (s.cheatCommands?.length) {
              <p class="go-box" role="status">{{ 'chat.summary.cheated' | translate }}<br />
                @for (name of s.cheatCommands; track name) { <code>/{{ name }} </code> }
              </p>
            }
            @if (s.hasExp && !s.cheatCommands?.length) {
              <section class="go-box">
                <div class="go-box-title"><span>{{ 'battle.summary.harvestTitle' | translate }}</span></div>
                <div class="go-exp">
                  <span>{{ 'battle.summary.baseExp' | translate }}: <b>+{{ s.baseExpGained }}</b> · Base Lv <b>{{ s.newBaseLevel }}</b></span>
                  @if (s.baseLevelsGained > 0) {
                    <span class="levelup-msg">{{ 'battle.summary.youReachedBaseLvLv' | translate: { lv: s.newBaseLevel } }} {{ 'battle.summary.nStatPoints' | translate: { n: s.statPointsGained } }}</span>
                  }
                  <div class="bar exp" [class.full]="s.isBaseMaxLevel"><div [style.width.%]="expPct(s.baseExpRatio)"></div></div>
                  @if (!history) {
                    <span>{{ 'battle.summary.jobExp' | translate }}: <b>+{{ s.jobExpGained }}</b> · Job Lv <b>{{ s.newJobLevel }}</b></span>
                    @if (s.jobExpNotice; as notice) {
                      <span data-testid="summary-job-exp-notice">{{ notice.key | translate: notice.args }}</span>
                    }
                    @if (s.jobLevelsGained > 0) {
                      <span class="levelup-msg">{{ 'battle.summary.youReachedJobLvLv' | translate: { lv: s.newJobLevel } }} {{ (s.talentPointsGained > 1 ? 'battle.summary.nTalentPoints' : 'battle.summary.nTalentPoint') | translate: { n: s.talentPointsGained } }}</span>
                    }
                    <div class="bar exp job" [class.full]="s.isJobMaxLevel"><div [style.width.%]="expPct(s.jobExpRatio)"></div></div>
                  }
                </div>
              </section>
            }

            @if (!s.victory && s.incomingDamage; as damage) {
              <section class="go-box" aria-labelledby="incoming-damage-title">
                <h3 id="incoming-damage-title" class="go-box-title">
                  <span>{{ 'battle.incomingDamage.title' | translate }}</span>
                  <b>{{ fmtDamage(damage.total) }} HP</b>
                </h3>
                @if (damage.fatal; as fatal) {
                  <p class="incoming-fatal">
                    <strong>{{ 'battle.incomingDamage.fatal' | translate }}</strong>
                    <span>{{ fatal.label }}</span>
                    <b>{{ fmtDamage(fatal.damage) }} HP</b>
                  </p>
                }
                @if (damage.partial) {
                  <p class="incoming-note">{{ 'battle.incomingDamage.partial' | translate }}</p>
                }
                <ol class="incoming-rows">
                  @for (row of damage.rows; track row.id) {
                    <li>
                      <div class="incoming-row">
                        <span>{{ row.label }}</span>
                        <b><span>{{ fmtDamage(row.damage) }} HP</span> · {{ pct(row.ratio) }}</b>
                      </div>
                    </li>
                  }
                </ol>
              </section>
            }

            <section class="go-box">
              <div class="go-box-title">
                <span>{{ 'battle.damage.title' | translate }}</span>
                <b>{{ fmtDamage(s.totalDamage) }} · {{ fmtDamage(totalDps()) }} {{ 'battle.damage.dps' | translate }}</b>
              </div>
              <div class="dps-list go-dps" data-testid="summary-dps">
                @if (s.dps.length === 0) {
                  <div class="dps-empty">{{ 'battle.damage.empty' | translate }}</div>
                } @else {
                  <div class="dps-head">
                    <span>{{ 'battle.damage.source' | translate }}</span>
                    <span>{{ 'battle.damage.totalDamage' | translate }}</span>
                    <span>{{ 'battle.damage.ofDamage' | translate }}</span>
                    <span>{{ 'battle.damage.dps' | translate }}</span>
                  </div>
                  @for (entry of s.dps; track $index; let i = $index) {
                    @let bar = entryBar(entry);
                    <div class="dps-row" [class.full]="bar.full">
                      <div class="dps-fill" [style.width.%]="entryFill(entry)" [style.background]="bar.background"></div>
                      <span class="dps-name">{{ i + 1 }}. {{ entryLabel(entry) }}</span>
                      <span class="dps-val">{{ fmtDamage(entry.damage) }}</span>
                      <span class="dps-share">{{ pct(entry.ratio) }}</span>
                      <span class="dps-rate">{{ fmtDamage(entry.dps) }}</span>
                    </div>
                  }
                }
              </div>
            </section>
           </div>
           <div class="go-right">
            @if (history) {
              <section class="go-box room-history" data-room-history>
                <h3 class="go-box-title">{{ 'battle.rooms.history' | translate }}</h3>
                @for (row of history; track $index) {
                  <div class="ledger" [class.kept]="!row.victory">
                    <strong>{{ (row.stage === 'prontera' ? 'battle.rooms.field' : 'battle.rooms.cave') | translate }} @if (row.stage === 'payon_cave' && row.floor) { · {{ row.floor }}F }</strong>
                    <b>{{ (row.victory ? 'battle.rooms.saved' : 'battle.rooms.kept') | translate }}</b>
                    <span>EXP +{{ fmt(row.exp) }}</span>
                    <span>+{{ fmt(row.gold) }} z</span>
                    <span>{{ 'battle.rooms.kills' | translate: { n: row.kills } }}</span>
                    <span>{{ 'battle.rooms.loot' | translate: { g: row.gear, c: row.cards } }}</span>
                    @if (row.shards) { <span>{{ 'battle.rooms.shards' | translate: { n: row.shards } }}</span> }
                  </div>
                }
                @if (!s.victory) { <p class="loss">{{ 'battle.rooms.loss' | translate }}</p> }
              </section>
            }
            <ng-container [ngTemplateOutlet]="runBag" />
            @if (s.lootItems.length || s.lootCards.length) {
              <ro-summary-loot class="go-right-loot" [class.fit-loot]="!!history" mode="grid" [items]="s.lootItems" [cards]="s.lootCards" />
            }

            @if (s.goalLines?.length) {
              <section class="go-box adventure-goal" aria-labelledby="adventure-goal-title">
                <h3 id="adventure-goal-title" class="go-box-title">{{ 'stage.goal.summaryTitle' | translate }}</h3>
                @for (line of s.goalLines; track $index) { <p class="goal-line">{{ line }}</p> }
              </section>
            }
           </div>
          </div>
          <div roWindowFooter class="btn-row pad">
            @if (canRerun() && !s.cheatCommands?.length) {
              <button roButton variant="primary" type="button" data-testid="summary-again" (click)="again.emit()">{{ 'battle.summary.again' | translate }}</button>
              <button roButton type="button" data-testid="summary-adjust" (click)="adjust.emit()">{{ 'battle.summary.adjust' | translate }}</button>
            }
            @if (practiceBoss(); as boss) {
              <button roButton type="button" data-testid="summary-practice" (click)="practice.emit()">{{ 'battle.summary.practiceBoss' | translate: { boss } }}</button>
            }
            @if (history) {
              <button roButton variant="primary" type="button" data-room-return (click)="confirm.emit()">
                {{ (continuing ? 'battle.rooms.toCave' : 'battle.returnToTown') | translate }}
                @if (continuing) { {{ lastArea?.stage === 'prontera' ? 1 : (lastArea?.floor ?? 0) + 1 }}F }
              </button>
            } @else {
              <button roButton [attr.variant]="canRerun() ? null : 'primary'" type="button" (click)="confirm.emit()">{{ 'battle.summary.backToCharacter' | translate }}</button>
            }
          </div>
        </ro-window>
      </div>
    }
  `,
  styles: [
    `
      .overlay { position: fixed; inset: 0; display: grid; place-items: center; background: rgba(0, 0, 0, 0.5); z-index: 50; }
      /* 兩個戰鬥視窗已由共用覆蓋層套用根元素的介面比例。提示沿用該縮放。 */
      .overlay > ro-window { --ro-tooltip-zoom: 1; }
      .small-window { width: 290px; }
      .small-window .run-bag { margin: 0 12px 12px; }
      .run-bag > div { display: flex; flex-wrap: wrap; gap: 4px; }
      .run-bag img { object-fit: contain; cursor: help; }
      .pause-btns { display: flex; flex-direction: column; gap: 4px; padding: 14px 18px; }
      @media (max-width: 760px), (max-height: 520px) {
        .pause-btns button, .btn-row button { min-block-size: 44px; }
      }
      :host(.tall-layout) .overlay > ro-window {
        zoom: var(--battle-ui-scale, 1);
        max-inline-size: calc(100vw / var(--battle-ui-scale, 1) - 24px);
        max-block-size: calc(var(--battle-fit-height) - 20px);
      }
      :host(.tall-layout) :is(.pause-btns, .btn-row) button { min-block-size: 44px; }
      :host(.tall-layout) ::ng-deep .overlay > ro-window > .ro-body { overflow-y: auto; }
      /* 結算視窗占 90% 視窗，雙欄：左欄大綱／經驗／傷害，右欄固定寬度放戰利品與卡片。 */
      .summary-window { width: calc(90vw / var(--ui, 1)); height: calc(90dvh / var(--ui, 1)); max-height: calc(90dvh / var(--ui, 1)); }
      :host ::ng-deep .summary-window > .ro-body { flex: 1; overflow: hidden; }
      .go-stats { display: grid; grid-template-columns: minmax(0, 1fr) var(--summary-right-width); gap: 12px; height: 100%; min-height: 0; text-align: left; --summary-right-width: 600px; }
      .go-left, .go-right { display: flex; flex-direction: column; gap: 8px; min-height: 0; }
      .go-left { overflow-y: auto; }
      .go-right-loot { flex: 1; min-height: 0; }
      .room-history { font-size: var(--fs-sm); font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
      .room-history h3 { margin-top: 0; }
      .ledger { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 12px; }
      .ledger + .ledger { border-top: 1px solid var(--ro-line); padding-top: 7px; margin-top: 7px; }
      .ledger strong { color: var(--ro-blue-3); }
      .ledger b { color: light-dark(#17623d, #89e0be); }
      .ledger.kept b, .loss { color: var(--ro-red); }
      .loss { margin: 8px 0 0; }
      :host([data-room-screen]) .go-stats { --summary-right-width: min(52%, 600px); }
      :host([data-room-screen]) .go-right { overflow-y: auto; }
      :host([data-room-screen]) .go-right > * { flex-shrink: 0; }
      /* 整欄共用捲軸，避免個別卡圖因戰利品等比分配剩餘高度而被裁掉。 */
      :host([data-room-screen]) .go-right .go-right-loot { flex: none; max-height: none; }
      :host([data-room-screen]) .btn-row button { min-height: 44px; }
      :host([data-room-screen].tall-layout) .overlay > .summary-window {
        --room-zoom: min(1.25, var(--battle-ui-scale, 1));
        zoom: var(--room-zoom);
        width: calc((100vw - 24px) / var(--room-zoom));
        max-inline-size: calc((100vw - 24px) / var(--room-zoom));
        max-block-size: calc((100dvh - 24px) / var(--room-zoom));
      }
      @media (max-width: 960px) {
        :host([data-room-screen]) .go-right { overflow: visible; }
      }
      @media (max-width: 600px) {
        :host([data-room-screen]) .go-right { order: -1; }
      }
      :host(.tall-layout) .summary-window {
        width: calc(100vw / var(--battle-ui-scale, 1) - 24px);
        height: auto;
      }
      :host(.tall-layout) .go-stats { display: flex; flex-direction: column; height: auto; }
      :host(.tall-layout) .go-left { overflow: visible; }
      :host(.tall-layout) .go-right-loot { flex: none; max-height: 360px; }
      @media (max-width: 960px) {
        .summary-window { height: auto; }
        :host ::ng-deep .summary-window > .ro-body { overflow-y: auto; }
        .go-stats { display: flex; flex-direction: column; height: auto; }
        .go-left { overflow: visible; }
        .go-right-loot { flex: none; max-height: 360px; }
      }
      .go-box { padding: 8px 10px; border-radius: 12px; background: var(--ro-surface); border: 1px solid var(--ro-line, light-dark(#c5d3ee, var(--ro-border))); box-shadow: 0 1px 2px #24304f14; }
      .go-box-title { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; margin-bottom: 6px;
        font-weight: 900; font-size: var(--fs-sm); letter-spacing: 0.6px; text-transform: uppercase; color: var(--ro-blue-2, #3a5bb4); }
      .go-box-title b { font-size: var(--fs-md); letter-spacing: 0; text-transform: none; color: var(--ro-blue-3, #24427e); }
      .go-chips { display: grid; grid-template-columns: repeat(auto-fill, minmax(88px, 1fr)); gap: 4px; }
      .go-chip { display: flex; flex-direction: column; align-items: center; padding: 4px 6px; border-radius: 8px; background: var(--ro-panel-2, #eef2fa); }
      .go-chip span { font-size: var(--fs-xs); color: var(--ro-muted, #6c7896); }
      .go-chip b { font-size: var(--fs-md); }
      .go-conversion { grid-column: 1 / -1; }
      .go-exp { line-height: 1.6; font-size: var(--fs-md); display: flex; flex-direction: column; }
      .go-exp b { font-weight: 800; }
      .levelup-msg { color: light-dark(#2f5fbf, var(--ro-blue-3)); font-weight: 800; }
      .bar { position: relative; height: 10px; border-radius: 6px; background: linear-gradient(#3a3f4c, #555b6a); border: 1px solid #2a2e38; box-shadow: inset 0 1px 2px #00000080; overflow: hidden; margin: 4px 0; }
      .bar > div { position: relative; height: 100%; width: 0; border-radius: inherit; background: linear-gradient(90deg, #2465d6, #3ea2f2 70%, light-dark(#8ee0ff, var(--ro-selected))); }
      .bar > div::after { content: ''; position: absolute; left: 0; right: 0; top: 0; height: 48%; background: linear-gradient(light-dark(#ffffff80, color-mix(in srgb, var(--ro-surface) 50.2%, transparent)), light-dark(#ffffff14, color-mix(in srgb, var(--ro-surface) 7.84%, transparent))); border-radius: inherit; }
      .bar.job > div { background: linear-gradient(90deg, #2f9a68, #48c58a 70%, light-dark(#a3edc4, var(--ro-positive-panel))); }
      .boss-line, .boss-gap { margin: 0 0 4px; font-size: var(--fs-md); font-weight: 800; }
      .boss-gap { color: var(--ro-red); }
      .boss-dps { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 4px 12px; font-size: var(--fs-sm); color: var(--ro-muted); }
      .boss-dps b { color: var(--ro-text, #24304f); }
      .bar.boss > div { background: linear-gradient(90deg, #c23b3b, #e86a5a); }
      .paused-loot { margin: 0 10px 10px; }
      .goal-line { margin: 2px 0 6px; font-size: var(--fs-sm); }
      .small-window:has(.paused-loot) { width: min(520px, calc((100vw - 32px) / var(--ui, 1))); }
      .incoming-fatal, .incoming-row { display: flex; flex-wrap: wrap; gap: 4px 8px; align-items: baseline; }
      .incoming-fatal { margin: 0 0 8px; padding: 5px 8px; border: 1px solid var(--ro-line); border-radius: 8px;
        background: var(--ro-panel-2); font-size: var(--fs-md); overflow-wrap: anywhere; }
      .incoming-fatal strong { color: var(--ro-red); }
      .incoming-row { padding: 3px 0; overflow-wrap: anywhere; }
      .incoming-row b, .incoming-fatal b { margin-inline-start: auto; white-space: nowrap; }
      .incoming-note { margin: 0 0 6px; color: var(--ro-muted); font-size: var(--fs-sm); }
      .incoming-rows { margin: 0; padding-inline-start: 20px; font-size: var(--fs-sm); }
      .dps-list { padding: 0; display: flex; flex-direction: column; gap: 3px; }
      .dps-empty { color: var(--ro-muted, #6c7896); padding: 4px 2px; }
      :is(.dps-head, .dps-row) { display: grid; grid-template-columns: minmax(0, 1.5fr) repeat(3, minmax(0, 1fr)); align-items: center; gap: 4px; padding: 3px 6px; }
      .dps-head { font-weight: 700; color: var(--ro-blue-3); font-size: var(--fs-xs); }
      .dps-row { position: relative; border-radius: 6px; background: var(--ro-panel-2); overflow: hidden; font-size: var(--fs-sm); }
      .dps-fill { position: absolute; inset: auto auto 0 0; block-size: 3px; box-shadow: inset 0 1px #ffffff59; }
      .dps-row span { position: relative; color: var(--ro-text); overflow-wrap: anywhere; }
      :is(.dps-head, .dps-row) span:not(:first-of-type) { text-align: end; }
      .dps-row.full .dps-fill { inset-block-start: 0; block-size: auto; }
      .dps-row.full span { color: #fff; text-shadow: var(--outline); }
      .dps-name, .dps-val { font-weight: 800; }
      .dps-row { font-variant-numeric: tabular-nums; }
      .btn-row.pad { display: flex; flex-wrap: wrap; gap: 6px; justify-content: center; width: 100%; padding: 10px 12px 12px; margin-top: 0; border-top: 1px solid var(--ro-line); background: light-dark(#eaeff999, color-mix(in srgb, var(--ro-panel-2) 60%, transparent)); }
      @media (max-width: 720px) {
        .btn-row.pad { padding: 8px; }
      }
    `,
  ],
})
export class PauseSummaryComponent {
  private readonly i18n = inject(TranslateService);

  /** 為技能、道具與既有續玩資料查詢目前語系的顯示文字。 */
  private label(source: string, args?: TranslationArgs): string {
    return this.i18n.translate(source, args);
  }

  readonly phase = input.required<PausePhase>();
  readonly canSuspend = input(false);
  readonly endless = input(false);
  readonly floorMode = input(false);
  readonly saveUsed = input(false);
  /** 有首領練習快照時為首領名稱，否則為 null。 */
  readonly practiceBoss = input<string | null>(null);
  private readonly preferences = inject(PlayerPreferencesRepository);
  readonly summary = input<PauseSummaryView | null>(null);
  /** 只有房間制遠征傳入分區收入。首區勝利時確認鍵作為跨區入口。 */
  readonly roomHistory = input<readonly SettledArea[]>();
  /** 本局持有物獨立於結算戰利品，只顯示已填入的道具格。 */
  readonly runItems = input<readonly RunItemHudView[]>();
  /** 暫停時顯示已取得的本局戰利品。 */
  readonly pausedLoot = input<SummaryLootView | null>(null);

  @Output() resume = new EventEmitter<void>();
  @Output() openOptions = new EventEmitter<void>();
  @Output() abort = new EventEmitter<void>();
  @Output() confirm = new EventEmitter<void>();
  @Output() practice = new EventEmitter<void>();
  @Output() suspend = new EventEmitter<void>();
  @Output() continueFloor = new EventEmitter<number>();
  /** 以同一組設定立刻再出發。 */
  @Output() again = new EventEmitter<void>();
  /** 回到角色配置頁調整技能與裝備。 */
  @Output() adjust = new EventEmitter<void>();

  /** 本局能否再次出發；無盡之塔、劇情與重播不提供。 */
  readonly canRerun = input(false);

  /** 依結束原因選擇結算標題的語系鍵。 */
  protected titleKey(outcome: PauseSummaryView['outcome']): string {
    switch (outcome) {
      case 'victory': return 'battle.summary.youSurvived';
      case 'timeout': return 'battle.summary.timedOut';
      case 'retreat': return 'battle.summary.retreated';
      case 'death': return 'battle.summary.youDied';
    }
  }

  /** 原作 btn-quit：一般關卡可暫存時 suspend，否則 abort；無盡之塔依樓層模式／已用暫存決定。 */
  protected quit(): void {
    const action = pauseQuitAction(this.endless(), this.floorMode(), this.saveUsed(), this.canSuspend());
    if (action === 'suspend') this.suspend.emit();
    else this.abort.emit();
  }

  /** 依是否能建立續玩快照顯示退出文案。 */
  protected quitLabel(): string {
    return pauseQuitLabel(this.endless(), this.floorMode(), this.saveUsed(), this.canSuspend());
  }

  /** 原作結算 dW：樓層模式隱藏 Puntuación/Mejor combo。 */
  protected showTowerScore(tower: { readonly floorsNext: number | null }): boolean {
    return tower.floorsNext === null;
  }

  /** 將單局時長換算成結算用分秒。 */
  protected clock(ms: number): string {    const total = Math.floor(ms / 1000);
    return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
  }

  /** 換算結算經驗條的填滿比例。 */
  protected expPct(ratio: number): number {
    return Math.max(0, Math.min(100, ratio * 100));
  }

  /** 顯示目前偏好指定的整數格式。 */
  protected fmt(value: number, compactFrom?: number): string {
    return formatCompactNumber(value, this.preferences.preferences().numberDisplay, compactFrom);
  }

  /** 本局傷害與 DPS 從一千開始縮寫。 */
  protected fmtDamage(value: number): string {
    return this.fmt(value, 1_000);
  }

  /** 將傷害占比轉為百分比文字。 */
  protected pct(ratio: number): string {
    const p = ratio * 100;
    return p < 10 ? `${p.toFixed(1)}%` : `${Math.round(p)}%`;
  }

  /** 使用結算計時顯示的完整秒數，與戰鬥 HUD 的總 DPS 一致。 */
  protected totalDps(): number {
    const s = this.summary();
    if (!s) return 0;
    return displayBattleDps(s.totalDamage, s.elapsedMs / 1000);
  }

  /** 計算相對於排名的傷害條長度。 */
  protected entryFill(entry: SummaryDpsView): number {
    const s = this.summary();
    const top = s?.dps[0]?.damage ?? 0;
    return top > 0 ? Math.max(0, Math.min(100, (entry.damage / top) * 100)) : 0;
  }

  /** 取得排名列的傷害條顯示方式。 */
  protected entryBar(entry: SummaryDpsView): SummaryDpsBarStyle {
    return computeSummaryDpsBarStyle(entry.ratio, this.entryFill(entry));
  }

  /** 依目前語系顯示傷害來源。 */
  protected entryLabel(entry: SummaryDpsView): string {
    return formatSummaryDpsLabel(entry, (key) => this.label(key));
  }
}
