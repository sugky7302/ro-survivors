import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { PlayerPreferencesRepository } from '@web/adapters/player-settings';
import { formatCompactNumber } from '@web/shared/number-format';
import { TranslatePipe } from '@web/adapters/locale';
import { RoButtonDirective, RoQualityTooltipDirective } from '@web/ui/controls';
import type { BattleHudView, PlayerStatusHudView } from '../model/battle-hud.view';
import type { CooldownSample } from '../model/cooldown-progress';
import { hpBarTone, playerBarSegments } from '../model/hp-bar-color';
import type { BattleHudDrawer, BattleHudLayout } from '../model/battle-hud-layout';
import { BattleHudBottomBarComponent } from './battle-hud-bottom-bar.component';
import { BattleHudMinimapComponent } from './battle-hud-minimap.component';
import { BattleHudStatsButtonComponent } from './battle-hud-stats-button.component';

/** 原作 jx=6，超出時最後一列用於顯示其餘頭目數。 */
const MAX_BOSS_ROWS = 6;

/**
 * 戰鬥 HUD：生命、經驗、等級、時間、擊殺、Zeny、頭目血條、底部技能／道具列與小地圖。
 * 版型使用同一組戰況資料，窄版一次只掛載一個詳情抽屜。
 * 資料對齊 `main-B5fPZH1M.js` 的 HUD `update()` 與小地圖類別 `lR`。
 */
@Component({
  selector: 'battle-hud',
  host: { '(document:click)': 'dismissItemsOutside($event)' },
  imports: [
    NgTemplateOutlet, TranslatePipe, RoButtonDirective, RoQualityTooltipDirective, BattleHudBottomBarComponent, BattleHudMinimapComponent,
    BattleHudStatsButtonComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './battle-hud.component.css',
  template: `
    <div id="hud" class="hud" data-testid="battle-hud"
      [class.hud-managed]="managed()" [class.hud-compact]="compact()" [class.hud-landscape]="layout() === 'landscape'"
      [class.hud-tall]="layout() === 'tall'">
      <ng-template #quest><ng-content select="[battleHudQuest]" /></ng-template>
      <ng-template #stats><ng-content select="[battleHudStats]" /></ng-template>
      <ng-template #dps><ng-content select="[battleHudDps]" /></ng-template>
      <ng-template #map>
        @if (view().minimap; as mm) {
          <battle-hud-minimap class="hud-map" [minimap]="mm" [drawerMode]="compact()"
            [zoomIndex]="mapZoom()" (zoomIndexChange)="mapZoom.set($event)"
            [dpsOpen]="view().dpsOpen ?? false" (toggleDps)="toggleDps.emit()" />
        }
      </ng-template>
      <div class="hud-top">
        <div class="hud-top-layout">
          <div id="basic-info" class="basic-info">
            <div class="basic-info-row">
              <div class="hud-portrait ro-player-portrait" aria-hidden="true">
                @if (view().portraitUrl; as portrait) {
                  <img id="hud-portrait" class="hud-portrait-img" [src]="portrait" alt="" />
                } @else {
                  <span class="hud-initial">{{ initial() }}</span>
                }
                <span class="hud-lv" data-testid="hud-level">Lv <b id="lv">{{ view().level }}</b></span>
              </div>
              <div class="hud-bars">
                <div id="hud-name" class="hud-name">
                  <span class="hud-identity">
                    <span data-testid="hud-name">{{ view().playerName }}</span> <small>{{ view().jobLabel | translate }}</small>
                  </span>
                  @if (compact()) {
                    <ng-container [ngTemplateOutlet]="elapsedClock" />
                    <ng-container [ngTemplateOutlet]="counters" />
                  }
                </div>
                <div class="bar hp" data-testid="hud-hp" [class.low]="hpPct() < 25"
                  role="meter" [attr.aria-label]="'hud.display.hp' | translate" aria-valuemin="0"
                  [attr.aria-valuemax]="view().maxHp" [attr.aria-valuenow]="view().hp" [attr.aria-valuetext]="playerHpText()">
                  <div
                    [style.width.%]="hpSegments().hp"
                    [style.--hp-h]="hpTone().h"
                    [style.--hp-s]="hpTone().s + '%'"
                    [style.--hp-l]="hpTone().l + '%'"
                  ></div>
                  @if (hpSegments().shield > 0) {
                    <div class="shield-fill" data-testid="hud-shield" [style.width.%]="hpSegments().shield" [style.inset-inline-start.%]="hpSegments().hp"></div>
                  }
                  <span class="hp-text" data-testid="hud-hp-text">{{ playerHpText() }}</span>
                </div>
                <div class="hud-exp">
                  <span>EXP</span>
                  <div class="bar exp" data-testid="hud-exp"><div [style.width.%]="expPct()"></div></div>
                  <span>{{ expText() }}</span>
                  @if (compact()) { <ng-container [ngTemplateOutlet]="chestCost" /> }
                </div>
              </div>
              @if (showPause()) {
                <button
                  roButton type="button"
                  class="tc-btn tc-pause"
                  data-nosound="touch-ui"
                  [attr.aria-label]="'battle.pause.title' | translate"
                  (click)="pause.emit()"
                >
                  <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <rect x="6.5" y="5" width="3.6" height="14" rx="1.2" fill="currentColor" stroke="none"/>
                    <rect x="13.9" y="5" width="3.6" height="14" rx="1.2" fill="currentColor" stroke="none"/>
                  </svg>
                </button>
              }
            </div>
            @if (!compact()) {
              <ng-container [ngTemplateOutlet]="quest" />
              <ng-container [ngTemplateOutlet]="statuses" />
              @if (managed()) { <ng-container [ngTemplateOutlet]="stats" /> }
            }
          </div>

          <div class="hud-center">
            @if (!compact() || clock().countdown || view().curses?.length || view().banking) {
              <div id="timer-box" class="timer-box" data-testid="hud-timer">
                @if (!compact()) { <ng-container [ngTemplateOutlet]="elapsedClock" /> }
                @if (clock().countdown; as countdown) {
                  <div class="timer timer-countdown" [class.mvp]="countdown.mvp" [class.loot]="countdown.urgent">
                    <span>{{ countdown.label | translate }}</span>
                    <time [attr.datetime]="'PT' + countdown.seconds + 'S'">{{ countdown.text }}</time>
                  </div>
                }
                <div class="hud-chips">
                  @if (!compact()) { <ng-container [ngTemplateOutlet]="counters" /> }
                  @for (id of view().curses ?? []; track id) {
                    <span class="chip curse-chip" data-testid="hud-curse">☠ {{ 'battle.altar.curse.' + id + '.title' | translate }}</span>
                  }
                </div>
                @if (!compact()) { <ng-container [ngTemplateOutlet]="weather" /> }
                @if (view().banking) {
                  <button type="button" id="bank-btn" class="ro-btn small bank-btn" data-testid="hud-bank"
                    [disabled]="view().bankCount === 0" (click)="bank.emit()">
                    {{ 'hud.display.levelUps' | translate }} <b>{{ view().bankCount }}</b> <kbd class="desktop-only">B</kbd>
                  </button>
                }
              </div>
            }
          @if (managed()) {
            <ng-content select="[battleHudTower]" />
            <ng-container [ngTemplateOutlet]="bossBars" />
            <ng-content select="[battleHudAnnouncements]" />
          }
          </div>

          @if (!compact()) {
            <div class="hud-map-panels">
              <div class="hud-map-controls"><ng-content select="[battleHudControls]" /></div>
              <div class="hud-map-column">
                <ng-container [ngTemplateOutlet]="map" />
                <div class="hud-dps"><ng-container [ngTemplateOutlet]="dps" /></div>
              </div>
            </div>
          }

          @if (compact()) {
            <div class="hud-compact-area">
              @if (view().minimap; as mm) {
                <span>{{ mm.areaName }} ({{ mm.coordX }}, {{ mm.coordY }})</span>
              }
              <ng-container [ngTemplateOutlet]="weather" />
              <ng-container [ngTemplateOutlet]="questSummary" />
            </div>
          }
        </div>
      </div>

      @if (!managed()) {
        <ng-container [ngTemplateOutlet]="stats" />
        <ng-container [ngTemplateOutlet]="bossBars" />
      }
      <ng-template #elapsedClock>
        @let time = clock();
        <time id="timer" class="timer" [attr.datetime]="'PT' + time.mainSeconds + 'S'"
          [attr.aria-label]="clockLabel()">{{ time.text }}</time>
      </ng-template>
      <ng-template #counters>
        <span class="chip" id="kills" data-testid="hud-kills">☠ {{ view().kills }}</span>
        <span class="chip" id="zeny" data-testid="hud-zeny">
          @if (view().zenyIcon; as zIcon) { <img id="zeny-icon" [src]="zIcon" alt="" /> }
          <span id="zeny-text">{{ numberText(view().zeny ?? 0) }} z</span>
          @if (!compact()) { <ng-container [ngTemplateOutlet]="chestCost" /> }
        </span>
      </ng-template>
      <ng-template #chestCost>
        @if (view().chestCost != null) {
          <small id="chest-cost" [class.ro-shortage]="view().zeny != null && view().zeny! < view().chestCost!">
            {{ 'hud.display.chestNZ' | translate: { n: view().chestCost! } }}
          </small>
        }
      </ng-template>
      <ng-template #weather>
        @if (view().weatherLabel; as label) { <span id="weather" data-testid="hud-weather">{{ label }}</span> }
      </ng-template>
      <ng-template #questSummary><ng-content select="[battleHudQuestSummary]" /></ng-template>
      <ng-template #statuses>
            @if (view().playerStatuses?.length) {
              <div class="hud-statuses" data-testid="hud-player-statuses" role="status" aria-live="polite">
                @for (row of statusRows(); track $index) {
                  @if (row.length) {
                    <div class="status-row">
                      @for (status of row; track statusKey(status)) {
                        <span class="status-badge" role="img" tabindex="0"
                          [attr.data-status]="status.id" [attr.aria-label]="status.labelKey | translate"
                          [class.status-debuff]="!status.isBuff" [class.status-pop]="status.animateOnStackChange"
                          [class.status-expiring]="status.countdown?.expiring"
                          [attr.data-stacks]="status.stacks ?? null"
                          [roQualityTooltip]="status.tooltip ?? null">
                          <img class="status-icon" [src]="status.iconUrl" alt="" />
                          @if (status.countdown; as countdown) {
                            <span class="status-sweep" aria-hidden="true" [style.--status-remaining]="countdown.ratio"></span>
                          }
                          @if (status.id === 'silence') {
                            <span class="silence-label" aria-hidden="true">{{ status.labelKey | translate }}</span>
                          }
                          @if (status.stacks; as stacks) {
                            <span class="status-stacks" aria-hidden="true">{{ stacks }}</span>
                          }
                        </span>
                      }
                    </div>
                  }
                }
              </div>
            }
          @if (view().gearEffects?.length) {
            <div class="hud-gear-effects" data-testid="hud-gear-effects" role="status" aria-live="polite">
              @for (badge of view().gearEffects; track badge.id) {
                <span class="gear-effect-badge" [attr.data-effect]="badge.id" [title]="badge.nameKey | translate">
                  <span class="gear-effect-name">{{ badge.nameKey | translate }}</span>
                  @if (badge.progress; as progress) {
                    <span class="gear-effect-progress">{{ progress.current }}/{{ progress.target }}</span>
                  } @else {
                    <span class="gear-effect-count">×{{ badge.triggered }}</span>
                  }
                </span>
              }
            </div>
          }
      </ng-template>

      @if (view().playerBar; as pb) {
        <div id="player-bar" class="player-bar" data-testid="hud-player-bar"
          [style.left.px]="pb.x" [style.top.px]="pb.y"
          [style.transform]="'translate(-50%, 0) scale(' + pb.scale + ')'">
          @let segments = playerWorldSegments();
          <div class="pb-fill" [class.low]="pb.hpRatio < 0.25" [style.width.%]="segments.hp"
            [style.--hp-h]="hpTone().h" [style.--hp-s]="hpTone().s + '%'" [style.--hp-l]="hpTone().l + '%'"></div>
          @if (segments.shield > 0) {
            <div class="pb-shield" data-testid="hud-player-shield" [style.width.%]="segments.shield"
              [style.inset-inline-start.%]="segments.hp"></div>
          }
        </div>
      }

      <ng-template #bossBars>
      @if (bossRows().length) {
        <div id="boss-bar" class="boss-bar" data-testid="hud-boss-bar">
          @for (boss of bossRows(); track boss.id) {
            @let bossName = boss.nameKey | translate;
            <div class="boss-row" [class.mini]="boss.tier === 'mini'" [attr.data-boss]="boss.id">
              <div class="boss-name">
                <span class="mvp-tag">{{ (boss.tier === 'mvp' ? 'hud.display.mvp' : 'hud.display.boss') | translate }}</span>
                <span>{{ bossName }}</span>
                @if (boss.elementKey) {
                  <span class="mvp-tag element-tag" [attr.data-element]="boss.element">{{ boss.elementKey | translate }}@if (boss.elementLevel) { {{ boss.elementLevel }}}</span>
                }
                @if (boss.frenzyRate) {
                  <span>{{ 'battle.bossAttack.spectralFrenzy' | translate }} ×{{ boss.frenzyRate }}</span>
                }
              </div>
              <div class="boss-segs">
                <div class="bar boss" role="meter" [attr.aria-label]="bossName" aria-valuemin="0"
                  aria-valuemax="100" [attr.aria-valuenow]="boss.percent > 100 ? 100 : boss.percent"
                  [attr.aria-valuetext]="hpText(boss)">
                  <div [style.width.%]="boss.percent"></div>
                  <span class="boss-hp">{{ hpText(boss) }}</span>
                </div>
              </div>
            </div>
          }
          @if (hiddenBossCount(); as count) {
            <div class="boss-row mini boss-more">{{ 'hud.display.nMoreBosses' | translate: { n: count } }}</div>
          }
        </div>
      }

      </ng-template>

      @if (!compact()) {
        <battle-hud-stats-button [open]="view().statsOpen === true"
          (toggle)="toggleStats.emit()" />
      } @else {
        @if (drawer(); as panel) {
          <aside class="hud-drawer" [class.items-drawer]="panel === 'items'"
            [class.damage-drawer]="panel === 'damage'" id="battle-hud-drawer" [attr.aria-label]="('hud.drawer.' + panel) | translate">
            @if (panel !== 'items') {
              <header class="ro-title">
                <span class="hud-drawer-title">{{ ('hud.drawer.' + panel) | translate }}</span>
                @if (panel === 'damage') {
                  @if (damageTotals()) {
                    <span class="hud-damage-total">
                      {{ damageTotalText() }}@if (damageDpsText(); as dps) { · {{ dps }} {{ 'battle.damage.dps' | translate }} }
                    </span>
                  }
                }
                <button class="ro-window-close" data-ro-tooltip-avoid type="button" [attr.aria-label]="'hud.drawer.close' | translate"
                  (click)="closeDrawer.emit()">×</button>
              </header>
            }
            <div class="hud-drawer-body">
              @switch (panel) {
                @case ('map') { <ng-container [ngTemplateOutlet]="map" /> }
                @case ('damage') { <ng-container [ngTemplateOutlet]="dps" /> }
                @case ('status') {
                  @if (view().playerStatuses?.length || view().gearEffects?.length) {
                    <ng-container [ngTemplateOutlet]="statuses" />
                  } @else { <p>{{ 'hud.drawer.noStatus' | translate }}</p> }
                }
                @case ('quest') { <ng-container [ngTemplateOutlet]="quest" /> }
                @case ('stats') { <ng-container [ngTemplateOutlet]="stats" /> }
                @case ('items') { <ng-container [ngTemplateOutlet]="bottomBar()?.items() ?? null" /> }
                @case ('chat') { <ng-content select="[battleHudChat]" /> }
              }
            </div>
          </aside>
        }
        <nav class="hud-dock" [attr.aria-label]="'hud.drawer.navigation' | translate">
          @for (panel of panels; track panel) {
            @if ((panel !== 'chat' || (!replay() && showChat())) && (panel !== 'quest' || showQuest())) {
              <button roButton type="button" [attr.data-battle-panel]="panel"
                [attr.aria-pressed]="drawer() === panel" [attr.aria-controls]="drawer() === panel ? 'battle-hud-drawer' : null"
                [variant]="drawer() === panel ? 'primary' : 'default'" (click)="toggleDrawer.emit(panel)">
                {{ ('hud.drawer.' + panel) | translate }}
              </button>
            }
          }
        </nav>
      }
      <battle-hud-bottom-bar
        [compact]="compact()"
        [itemsOpen]="drawer() === 'items'"
        (toggleItems)="toggleDrawer.emit('items')"
        [class.compact-bottom]="compact()"
        [skills]="view().skills"
        [maxSkills]="view().maxSkills ?? 4"
        [runItemSlotViews]="view().runItemSlotViews"
        [runItems]="view().runItems"
        [runItemMaxSlots]="view().runItemMaxSlots ?? 0"
        (runStats)="runStats.emit()"
      />
    </div>
  `,
})
export class BattleHudComponent {
  readonly view = input.required<BattleHudView>();
  /** 遠征頁指定版型；練習場可沿用原有配置。 */
  readonly layout = input<BattleHudLayout>();
  /** 由戰鬥頁控制的目前抽屜。 */
  readonly drawer = input<BattleHudDrawer | null>(null);
  /** 窄版傷害抽屜的標題列使用同一份取樣資料。 */
  readonly damageTotals = input<{ readonly totalDamage: number; readonly totalDps?: number }>();
  protected readonly damageTotalText = computed(() => this.damageNumber(this.damageTotals()?.totalDamage ?? 0));
  protected readonly damageDpsText = computed(() => {
    const dps = this.damageTotals()?.totalDps;
    return dps === undefined ? null : this.damageNumber(dps);
  });

  /** 顯示由戰鬥宿主處理的暫停操作。 */
  readonly showPause = input(false);
  /** 要求宿主暫停目前場次。 */
  readonly pause = output<void>();
  /** 宿主沒有聊天或任務資料時可省略入口。 */
  readonly showChat = input(true);
  readonly showQuest = input(true);
  /** 有局內時限時，主計時器顯示剩餘時間。 */
  readonly timeLimitMs = input<number>();
  /** 可選的主計時器標籤。 */
  readonly clockLabel = input<string>();

  /** 回放模式省略戰鬥聊天。 */
  readonly replay = input(false);
  /** 請求開關指定抽屜。 */
  readonly toggleDrawer = output<BattleHudDrawer>();
  /** 關閉抽屜並由頁面還原操作焦點。 */
  readonly closeDrawer = output<void>();

  /** 點擊道具抽屜外部時要求關閉，開關本身交由底部按鈕處理。 */
  protected dismissItemsOutside(event: MouseEvent): void {
    if (this.drawer() !== 'items') return;
    const target = event.target;
    if (target instanceof Element && !target.closest('#battle-hud-drawer, [data-battle-panel="items"]')) {
      this.closeDrawer.emit();
    }
  }

  protected readonly panels = ['map', 'damage', 'status', 'quest', 'stats', 'chat'] as const;
  protected readonly mapZoom = signal(0);
  protected readonly managed = computed(() => this.layout() !== undefined);
  protected readonly compact = computed(() => this.managed() && this.layout() !== 'desktop');

  /** 按下累積升級按鈕（原作 `pressBank`）。 */
  readonly bank = output<void>();
  /** 點擊小地圖左下 DPS 切換鈕（原作 `#dps-toggle`）。 */
  readonly toggleDps = output<void>();
  /** 點右下角的按鈕開關角色資訊視窗（快捷鍵 C 由戰鬥頁處理）。 */
  readonly toggleStats = output<void>();

  private readonly preferences = inject(PlayerPreferencesRepository);
  protected readonly bottomBar = viewChild(BattleHudBottomBarComponent);

  /** 讓傷害標題列和桌面表格使用相同的縮寫門檻。 */
  private damageNumber(value: number): string {
    return formatCompactNumber(value, this.preferences.preferences().numberDisplay, 1_000);
  }

  /** 將冷卻取樣傳給已掛載的技能欄。 */
  paintCooldowns(skills: readonly CooldownSample[]): void {
    this.bottomBar()?.paintCooldowns(skills);
  }
  /** 點擊局內道具列右側統計鈕（原作 `#run-stats-btn`）。 */
  readonly runStats = output<void>();

  protected readonly hiddenBossCount = computed(() => {
    const count = this.view().bosses?.length ?? 0;
    return count > MAX_BOSS_ROWS ? count - (MAX_BOSS_ROWS - 1) : 0;
  });

  /** 原作 bosses()/bossFills 依現有生命調整可見頭目的填條。 */
  protected readonly bossRows = computed(() => {
    const bosses = this.view().bosses ?? [];
    const visible = this.hiddenBossCount() ? bosses.slice(0, MAX_BOSS_ROWS - 1) : bosses;
    return visible.map((boss) => ({
      ...boss,
      percent: boss.maxHp > 0 ? Math.max(0, (boss.hp / boss.maxHp) * 100) : 0,
    }));
  });

  /** 同時呈現經過時間及目前期限。撿寶期限優先於 MVP 期限。 */
  protected readonly clock = computed(() => {
    const { elapsedMs, mvpEnrageAtMs, lootUntilMs } = this.view();
    const limit = this.timeLimitMs();
    const mainSeconds = limit == null ? Math.floor(elapsedMs / 1000) : Math.max(0, Math.ceil((limit - elapsedMs) / 1000));
    const deadline = lootUntilMs ?? mvpEnrageAtMs;
    const mvp = lootUntilMs == null;
    const remaining = deadline == null ? 0 : Math.max(0, Math.ceil((deadline - elapsedMs) / 1000));
    return {
      mainSeconds,
      text: this.formatClock(mainSeconds),
      countdown: deadline == null ? null : {
        seconds: remaining,
        text: this.formatClock(remaining),
        mvp,
        urgent: !mvp || remaining <= 30,
        label: mvp ? 'hud.countdown.mvp' : 'hud.countdown.loot',
      },
    };
  });

  /** 以固定的分鐘與秒數格式顯示本局計時。 */
  private formatClock(total: number): string {
    const minutes = String(Math.floor(total / 60)).padStart(2, '0');
    const seconds = String(total % 60).padStart(2, '0');
    return `${minutes}:${seconds}`;
  }

  /** 頭像未載入時顯示玩家名稱的首字。 */
  protected initial(): string {
    const name = this.view().playerName.trim();
    return name ? name[0].toUpperCase() : '?';
  }

  /** 換算玩家生命條的顯示比例。 */
  protected hpPct(): number {
    const v = this.view();
    return v.maxHp > 0 ? Math.max(0, Math.min(100, (v.hp / v.maxHp) * 100)) : 0;
  }

  /** 上方與場景內的玩家血條共用分段規則。 */
  protected readonly hpSegments = computed(() => {
    const v = this.view();
    return playerBarSegments(v.hp, v.maxHp, v.shield);
  });

  /** 場景內血條使用與上方相同比例的生命與護盾。 */
  protected readonly playerWorldSegments = computed(() => {
    const bar = this.view().playerBar;
    return playerBarSegments(bar?.hpRatio ?? 0, 1, bar?.shieldRatio);
  });

  /** 色調只由實際生命比例決定。 */
  protected readonly hpTone = computed(() => hpBarTone(this.hpPct() / 100));

  /** 玩家血量與護盾分開顯示。 */
  protected playerHpText(): string {
    const v = this.view();
    return this.hpText(v) + ((v.shield ?? 0) > 0 ? ' +' + this.numberText(Math.ceil(v.shield!)) : '');
  }

  /** 顯示已向上取整的剩餘生命。 */
  protected hpText({ hp, maxHp }: Pick<BattleHudView, 'hp' | 'maxHp'>): string {
    return `${this.numberText(Math.ceil(hp))} / ${this.numberText(maxHp)}`;
  }

  /** 顯示目前偏好指定的整數格式。 */
  protected numberText(value: number): string {
    return formatCompactNumber(value, this.preferences.preferences().numberDisplay);
  }

  /** 換算目前等級的經驗條比例。 */
  protected expPct(): number {
    const v = this.view();
    return v.expNext > 0 ? Math.max(0, Math.min(100, (v.exp / v.expNext) * 100)) : 0;
  }

  /** 原作 `exp-text = (exp/expNext*100).toFixed(1)%`。 */
  protected expText(): string {
    const v = this.view();
    return v.expNext > 0 ? `${((v.exp / v.expNext) * 100).toFixed(1)}%` : '0.0%';
  }

  /** 增益與異常分列，各列維持戰鬥模型提供的套用順序。 */
  protected readonly statusRows = computed(() => {
    const statuses = this.view().playerStatuses ?? [];
    return [statuses.filter((status) => status.isBuff), statuses.filter((status) => !status.isBuff)];
  });

  /** 會隨層數變動的狀態以「id:層數」識別，讓 Angular 重建元素並重播一次入場動畫。 */
  protected statusKey(status: PlayerStatusHudView): string {
    return status.animateOnStackChange === true ? `${status.id}:${status.stacks ?? 0}` : status.id;
  }
}
