import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
  viewChild,
} from '@angular/core';
import { TranslatePipe } from '@shared/lib/i18n';
import { RoQualityTooltipDirective } from '@shared/ui';
import type { BattleHudView } from '../model/battle-hud.view';
import type { CooldownSample } from '../model/cooldown-progress';
import { hpBarTone } from '../model/hp-bar-color';
import { BattleHudBottomBarComponent } from './battle-hud-bottom-bar.component';
import { BattleHudMinimapComponent } from './battle-hud-minimap.component';

/** 原作 jx=6，超出時最後一列用於顯示其餘頭目數。 */
const MAX_BOSS_ROWS = 6;

/**
 * 戰鬥 HUD：生命、經驗、等級、時間、擊殺、Zeny、頭目血條、底部技能／道具列與小地圖。
 * 外觀對齊原作 `main-hOcO6pzu.css` 的 #hud / #basic-info / #timer / #skillbar / #minimap，
 * 資料對齊 `main-B5fPZH1M.js` 的 HUD `update()` 與小地圖類別 `lR`。
 */
@Component({
  selector: 'battle-hud',
  imports: [TranslatePipe, RoQualityTooltipDirective, BattleHudBottomBarComponent, BattleHudMinimapComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './battle-hud.component.css',
  template: `
    <div id="hud" class="hud" data-testid="battle-hud">
      <div id="basic-info" class="basic-info">
        <div class="basic-info-row">
        <div class="hud-portrait" aria-hidden="true">
          @if (view().portraitUrl; as portrait) {
            <img id="hud-portrait" class="hud-portrait-img" [src]="portrait" alt="" />
          } @else {
            <span class="hud-initial">{{ initial() }}</span>
          }
          <span class="hud-lv" data-testid="hud-level">Lv <b id="lv">{{ view().level }}</b></span>
        </div>
        <div class="hud-bars">
          <div id="hud-name" class="hud-name"><span data-testid="hud-name">{{ view().playerName }}</span> <small>{{ view().jobLabel | translate }}</small></div>
          <div class="bar hp" data-testid="hud-hp" [class.low]="hpPct() < 25">
            <div
              [style.width.%]="hpPct()"
              [style.--hp-h]="hpTone().h"
              [style.--hp-s]="hpTone().s + '%'"
              [style.--hp-l]="hpTone().l + '%'"
            ></div>
            <span class="hp-text" data-testid="hud-hp-text">{{ hpText() }}</span>
          </div>
          <div class="hud-exp">
            <span>EXP</span>
            <div class="bar exp" data-testid="hud-exp"><div [style.width.%]="expPct()"></div></div>
            <span>{{ expText() }}</span>
          </div>
        </div>
        </div>
        <!-- 使用者 2026-12-08：角色資訊視窗的入口放在血量／經驗面板正下方，旁邊標示快捷鍵 C。 -->
        <button
          type="button"
          id="hud-stats-btn"
          class="hud-stats-btn"
          data-testid="hud-stats-button"
          [attr.aria-expanded]="view().statsOpen === true"
          (click)="toggleStats.emit()"
        >
          {{ 'battle.stats.button' | translate }} <kbd>C</kbd>
        </button>
      </div>

      <ng-content select="[battleHudStats]" />

      @if (view().playerStatuses?.length) {
        <div class="hud-statuses" data-testid="hud-player-statuses" role="status" aria-live="polite">
          @for (status of view().playerStatuses; track status.id) {
            <span class="status-badge" [attr.data-status]="status.id" [class]="'status-badge status-' + status.id"
              [class.status-buff]="status.isBuff" tabindex="0" [attr.aria-label]="status.labelKey | translate"
              [roQualityTooltip]="status.tooltip ?? null">
              <span class="status-icon" aria-hidden="true">{{ status.isBuff ? '+' : statusIcon(status.id) }}</span>
              <span class="status-name">{{ status.labelKey | translate }}</span>
              <span class="status-time">{{ status.stacks === undefined ? formatStatusSec(status.remainingSec) : ('hud.runTooltip.stackCounter' | translate: { count: status.stacks }) }}</span>
            </span>
          }
        </div>
      }

      <div id="timer-box" class="timer-box" data-testid="hud-timer">
        @let time = clock();
        <div id="timer" class="timer" [class.mvp]="time.mvp" [class.loot]="time.urgent"
          [title]="time.label | translate">{{ time.text }}</div>
        <div class="hud-chips">
          <span class="chip" id="kills" data-testid="hud-kills">☠ {{ view().kills }}</span>
          <span class="chip" id="zeny" data-testid="hud-zeny">
            @if (view().zenyIcon; as zIcon) {
              <img id="zeny-icon" [src]="zIcon" alt="" />
            }
            <span id="zeny-text">{{ view().zeny ?? 0 }} z</span>
            @if (view().chestCost != null) {
              <small id="chest-cost">{{ 'cofre {n} z' | translate: { n: view().chestCost! } }}</small>
            }
          </span>
        </div>
        @if (view().weatherLabel; as weather) {
          <div id="weather" data-testid="hud-weather">{{ weather }}</div>
        }
        @if (view().banking) {
          <button type="button" id="bank-btn" class="ro-btn small bank-btn" data-testid="hud-bank" [disabled]="view().bankCount === 0" (click)="bank.emit()">
            {{ 'Subidas' | translate }} <b>{{ view().bankCount }}</b> <kbd class="desktop-only">B</kbd>
          </button>
        }
      </div>

      @if (view().playerBar; as pb) {
        <div id="player-bar" class="player-bar" data-testid="hud-player-bar"
          [style.left.px]="pb.x" [style.top.px]="pb.y"
          [style.transform]="'translate(-50%, 0) scale(' + pb.scale + ')'">
          <div class="pb-fill" [class.low]="pb.hpRatio < 0.25" [style.width.%]="pb.hpRatio * 100"></div>
        </div>
      }

      @if (bossRows().length) {
        <div id="boss-bar" class="boss-bar" data-testid="hud-boss-bar">
          @for (boss of bossRows(); track boss.id) {
            @let bossName = boss.nameKey | translate;
            <div class="boss-row" [class.mini]="boss.tier === 'mini'" [attr.data-boss]="boss.id">
              <div class="boss-name">
                <span class="mvp-tag">{{ (boss.tier === 'mvp' ? 'MVP' : 'Jefe') | translate }}</span>
                <span>{{ bossName }}</span>
              </div>
              <div class="boss-segs">
                <div class="bar boss" role="meter" [attr.aria-label]="bossName" aria-valuemin="0"
                  aria-valuemax="100" [attr.aria-valuenow]="boss.percent > 100 ? 100 : boss.percent">
                  <div [style.width.%]="boss.percent"></div>
                </div>
              </div>
            </div>
          }
          @if (hiddenBossCount(); as count) {
            <div class="boss-row mini boss-more">{{ '+{n} jefes más' | translate: { n: count } }}</div>
          }
        </div>
      }

      <battle-hud-bottom-bar
        [skills]="view().skills"
        [maxSkills]="view().maxSkills ?? 4"
        [runItemSlotViews]="view().runItemSlotViews"
        [runItems]="view().runItems"
        [runItemMaxSlots]="view().runItemMaxSlots ?? 0"
        (pickDeity)="pickDeity.emit()"
        (runStats)="runStats.emit()"
      />

      <div class="hud-map-panels">
        <ng-content select="[battleHudControls]" />
        <ng-content select="[battleHudDps]" />
        @if (view().minimap; as mm) {
          <battle-hud-minimap
            [minimap]="mm"
            [dpsOpen]="view().dpsOpen ?? false"
            (toggleDps)="toggleDps.emit()"
          />
        }
      </div>
    </div>
  `,
})
export class BattleHudComponent {
  readonly view = input.required<BattleHudView>();
  /** 按下累積升級按鈕（原作 `pressBank`）。 */
  readonly bank = output<void>();
  readonly pickDeity = output<void>();
  /** 點擊小地圖左下 DPS 切換鈕（原作 `#dps-toggle`）。 */
  readonly toggleDps = output<void>();
  /** 點左上角的小按鈕開關角色資訊視窗（快捷鍵 C 由戰鬥頁處理）。 */
  readonly toggleStats = output<void>();

  private readonly bottomBar = viewChild(BattleHudBottomBarComponent);

  /** Repaints the skill cooldown sweeps every frame (see BattleHudBottomBarComponent.paintCooldowns). */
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

  /** 原作 timer 優先顯示撿寶期限，其次顯示 MVP 期限。 */
  protected readonly clock = computed(() => {
    const { elapsedMs, mvpEnrageAtMs, lootUntilMs } = this.view();
    const deadline = lootUntilMs ?? mvpEnrageAtMs;
    const total = deadline == null
      ? Math.floor(elapsedMs / 1000)
      : Math.max(0, Math.ceil((deadline - elapsedMs) / 1000));
    const mvp = lootUntilMs == null && mvpEnrageAtMs != null;
    const urgent = lootUntilMs != null || (mvp && total <= 30);
    const label = lootUntilMs != null ? 'Tiempo para recoger el botín' : mvp ? 'Tiempo para vencer al MVP' : '';
    const minutes = String(Math.floor(total / 60)).padStart(2, '0');
    const seconds = String(total % 60).padStart(2, '0');
    return { text: `${minutes}:${seconds}`, mvp, urgent, label };
  });

  protected initial(): string {
    const name = this.view().playerName.trim();
    return name ? name[0].toUpperCase() : '?';
  }

  protected hpPct(): number {
    const v = this.view();
    return v.maxHp > 0 ? Math.max(0, Math.min(100, (v.hp / v.maxHp) * 100)) : 0;
  }

  /**
   * 原作 `--hp-l = round(22 + 0.4*k)`（k = hp%），色相／飽和度依血量內插：
   * 50% 以上為原作藍（212），50→25% 轉橘、25→0% 轉紅（使用者 2026-12-08）。
   */
  protected readonly hpTone = computed(() => hpBarTone(this.hpPct() / 100));

  /** 原作 `hp-text = \`\${ceil(hp)} / \${max}\``。 */
  protected hpText(): string {
    const v = this.view();
    return `${Math.ceil(v.hp)} / ${v.maxHp}`;
  }

  protected expPct(): number {
    const v = this.view();
    return v.expNext > 0 ? Math.max(0, Math.min(100, (v.exp / v.expNext) * 100)) : 0;
  }

  /** 原作 `exp-text = (exp/expNext*100).toFixed(1)%`。 */
  protected expText(): string {
    const v = this.view();
    return v.expNext > 0 ? `${((v.exp / v.expNext) * 100).toFixed(1)}%` : '0.0%';
  }

  protected statusIcon(id: string): string {
    switch (id) {
      case 'stun': return '⚡';
      case 'freeze': return '❄';
      case 'petrify': return '◆';
      case 'sleep': return '☾';
      case 'poison': return '☠';
      case 'curse': return '✦';
      case 'silence': return '⊘';
      case 'blind': return '◉';
      case 'bleed': return '💧';
      default: return '●';
    }
  }

  protected formatStatusSec(sec: number): string {
    return `${Math.max(0.1, sec).toFixed(1)}s`;
  }
}
