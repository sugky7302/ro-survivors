import { ChangeDetectionStrategy, Component, EventEmitter, inject, Output, input } from '@angular/core';
import { TranslatePipe, TranslateService } from '@shared/lib/i18n';
import { RoButtonDirective } from '@shared/ui';
import { RoWindowComponent } from '@shared/ui';
import { pauseQuitAction, pauseQuitLabel } from '../model/pause-quit.rules';
import {
  computeSummaryDpsBarStyle,
  formatSummaryDpsLabel,
  type SummaryDpsBarStyle,
} from '../model/dps-summary.rules';

export type PausePhase = 'running' | 'paused' | 'picker' | 'victory' | 'defeat';

/** 單一戰利品圖示（裝備／寶石／節慶球共用 go-items，卡片用 go-cards）。 */
export interface SummaryLootItemView {
  readonly icon: string;
  /** tooltip（已由頁面解析為顯示名稱）。 */
  readonly title: string;
  /** 品質階（1..5，對應原作 `q1..q5` 邊框；卡片為 0，不加品質框）。 */
  readonly quality: number;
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

/** 暫停選單與結算畫面（對齊原作 `#pause` 與 `#gameover`）。 */
export interface PauseSummaryView {
  readonly victory: boolean;
  readonly elapsedMs: number;
  readonly levelReached: number;
  readonly kills: number;
  readonly bossKills: number;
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
  readonly jobLevelsGained: number;
  readonly newJobLevel: number;
  readonly talentPointsGained: number;
  /** Job 經驗條比例 0..1。 */
  readonly jobExpRatio: number;
  readonly isJobMaxLevel: boolean;
  /** 已轉職（原作轉職後 job 條為空）。 */
  readonly isPromoted: boolean;
  /** go-items：裝備、寶石、節慶球。 */
  readonly lootItems: readonly SummaryLootItemView[];
  /** go-cards：卡片。 */
  readonly lootCards: readonly SummaryLootItemView[];
  /** 本局持有的局內道具（含擴充 E4 料理／消耗品）。 */
  readonly runItems?: readonly SummaryLootItemView[];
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

/** 暫停選單與結算畫面。 */
@Component({
  selector: 'pause-summary',
  imports: [TranslatePipe, RoWindowComponent, RoButtonDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (phase() === 'paused') {
      <div class="overlay">
        <ro-window class="small-window" [windowTitle]="'Pausa' | translate">
          <div class="pause-btns">
            <button roButton type="button" (click)="resume.emit()">{{ 'Continuar' | translate }}</button>
            <button roButton type="button" (click)="openOptions.emit()">{{ 'Opciones' | translate }}</button>
            <button roButton type="button" (click)="quit()">{{ quitLabel() | translate }}</button>
            @if (endless() && !floorMode()) {
              <button roButton type="button" (click)="abort.emit()">{{ 'Terminar la partida' | translate }}</button>
            }
          </div>
        </ro-window>
      </div>
    }
    @if (summary(); as s) {
      <div class="overlay">
        <ro-window class="summary-window" [windowTitle]="(s.victory ? '¡Has sobrevivido!' : 'Has muerto') | translate">
          <div class="go-stats">
            <section class="go-box">
              <div class="go-box-title"><span>{{ 'Partida' | translate }}</span></div>
              <div class="go-chips">
                <div class="go-chip"><span>Job</span><b>{{ s.jobName }}</b></div>
                <div class="go-chip"><span>{{ 'Tiempo' | translate }}</span><b>{{ clock(s.elapsedMs) }}</b></div>
                <div class="go-chip"><span>{{ 'Nv en partida' | translate }}</span><b>{{ s.levelReached }}</b></div>
                <div class="go-chip"><span>{{ 'Monstruos' | translate }}</span><b>{{ s.kills }}</b></div>
                <div class="go-chip"><span>{{ 'Jefes' | translate }}</span><b>{{ s.bossKills }}</b></div>
                @if (s.endless; as tower) {
                  @if (showTowerScore(s.endless)) {
                    <div class="go-chip"><span>{{ 'Puntuación' | translate }}</span><b>{{ tower.score }}</b></div>
                    <div class="go-chip"><span>{{ 'Mejor combo' | translate }}</span><b>{{ tower.bestCombo }}</b></div>
                  }
                  <div class="go-chip"><span>{{ 'Piso' | translate }}</span><b>{{ tower.startFloor + tower.clearedFloors - (tower.clearedFloors > 0 ? 1 : 0) }}</b></div>
                  <div class="go-chip"><span>{{ 'Pisos superados' | translate }}</span><b>{{ tower.clearedFloors }}</b></div>
                  <div class="go-chip"><span>{{ 'Puntos de la torre' | translate }}</span><b>+{{ tower.pointsEarned }}</b></div>
                  <div class="go-chip"><span>{{ 'Puntos libres' | translate }}</span><b>{{ tower.freePoints }}</b></div>
                  @if (tower.floorsNext !== null) {
                    <button roButton type="button" (click)="continueFloor.emit(tower.startFloor + tower.clearedFloors)">{{ 'Seguir en el piso {n}' | translate: { n: tower.startFloor + tower.clearedFloors } }}</button>
                  }
                }
              </div>
            </section>

            @if (s.hasExp) {
              <section class="go-box">
                <div class="go-box-title"><span>{{ 'Experiencia' | translate }}</span></div>
                <div class="go-exp">
                  <span>{{ 'EXP base' | translate }}: <b>+{{ s.baseExpGained }}</b> · Base Lv <b>{{ s.newBaseLevel }}</b></span>
                  @if (s.baseLevelsGained > 0) {
                    <span class="levelup-msg">{{ '¡Subes a Base Lv {lv}!' | translate: { lv: s.newBaseLevel } }} {{ '+{n} puntos de estado' | translate: { n: s.statPointsGained } }}</span>
                  }
                  <div class="bar exp" [class.full]="s.isBaseMaxLevel"><div [style.width.%]="expPct(s.baseExpRatio)"></div></div>
                  <span>{{ 'EXP de job' | translate }}: <b>+{{ s.jobExpGained }}</b> · Job Lv <b>{{ s.newJobLevel }}</b></span>
                  @if (s.jobLevelsGained > 0) {
                    <span class="levelup-msg">{{ '¡Subes a Job Lv {lv}!' | translate: { lv: s.newJobLevel } }} {{ (s.talentPointsGained > 1 ? '+{n} puntos de talento' : '+{n} punto de talento') | translate: { n: s.talentPointsGained } }}</span>
                  }
                  @if (s.isPromoted) {
                    <div class="bar exp job"></div>
                  } @else {
                    <div class="bar exp job" [class.full]="s.isJobMaxLevel"><div [style.width.%]="expPct(s.jobExpRatio)"></div></div>
                  }
                </div>
              </section>
            }

            @if (s.lootItems.length || s.lootCards.length) {
              <div class="go-loot" data-testid="summary-loot">
                @if (s.lootItems.length) {
                  <section class="go-box">
                    <div class="go-box-title"><span>{{ 'Botín obtenido' | translate }}</span></div>
                    <div class="go-items">
                      @for (item of s.lootItems; track $index) {
                        <img [src]="item.icon" [title]="item.title" [class]="'q' + item.quality" alt="" />
                      }
                    </div>
                  </section>
                }
                @if (s.lootCards.length) {
                  <section class="go-box">
                    <div class="go-box-title"><span>{{ 'Cartas obtenidas' | translate }}</span></div>
                    <div class="go-cards">
                      @for (card of s.lootCards; track $index) {
                        <img class="cardimg" [src]="card.icon" [title]="card.title" alt="" />
                      }
                    </div>
                  </section>
                }
              </div>
            }

            @if (s.runItems?.length) {
              <section class="go-box" data-testid="summary-run-items">
                <div class="go-box-title"><span>{{ 'Objetos de partida' | translate }}</span></div>
                <div class="go-items">
                  @for (item of s.runItems; track $index) {
                    <img [src]="item.icon" [title]="item.title" [class]="'q' + item.quality" alt="" />
                  }
                </div>
              </section>
            }

            <section class="go-box">
              <div class="go-box-title">
                <span>{{ 'Daño de la partida' | translate }}</span>
                <b>{{ fmt(s.totalDamage) }} · {{ fmt(totalDps()) }} DPS</b>
              </div>
              <div class="dps-list go-dps" data-testid="summary-dps">
                @if (s.dps.length === 0) {
                  <div class="dps-empty">{{ 'Aún no has hecho daño.' | translate }}</div>
                } @else {
                  @for (entry of s.dps; track $index; let i = $index) {
                    @let bar = entryBar(entry);
                    <div class="dps-row" [class.dark]="bar.dark" [class.full]="bar.full">
                      <div class="dps-fill" [style.width.%]="entryFill(entry)" [style.background]="bar.background"></div>
                      <span class="dps-name">{{ i + 1 }}. {{ entryLabel(entry) }}</span>
                      <span class="dps-val"><small>{{ fmt(entry.damage) }} · {{ fmt(entry.dps) }} DPS</small><b>{{ pct(entry.ratio) }}</b></span>
                    </div>
                  }
                }
              </div>
            </section>
          </div>
          <div roWindowFooter class="btn-row pad">
            <button roButton variant="primary" type="button" (click)="confirm.emit()">{{ 'Volver al personaje' | translate }}</button>
          </div>
        </ro-window>
      </div>
    }
  `,
  styles: [
    `
      .overlay { position: fixed; inset: 0; display: grid; place-items: center; background: rgba(0, 0, 0, 0.5); z-index: 50; }
      @media (min-width: 1280px) and (min-height: 760px) { .overlay { --ui: 1.15; } }
      @media (min-width: 1600px) and (min-height: 880px) { .overlay { --ui: 1.35; } }
      @media (min-width: 2200px) and (min-height: 1200px) { .overlay { --ui: 1.55; } }
      @media (min-width: 2800px) and (min-height: 1500px) { .overlay { --ui: 1.85; } }
      .overlay > * { zoom: var(--ui, 1); }
      .small-window { width: 290px; }
      .pause-btns { display: flex; flex-direction: column; gap: 4px; padding: 14px 18px; }
      .summary-window { width: min(520px, calc((100vw - 32px) / var(--ui, 1))); max-height: calc((100dvh - 24px) / var(--ui, 1)); }
      .go-stats { margin: 2px 0 12px; display: flex; flex-direction: column; gap: 8px; text-align: left; }
      .go-box { padding: 8px 10px; border-radius: 12px; background: #fff; border: 1px solid var(--ro-line, #c5d3ee); box-shadow: 0 1px 2px #24304f14; }
      .go-box-title { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; margin-bottom: 6px;
        font-weight: 900; font-size: var(--fs-sm); letter-spacing: 0.6px; text-transform: uppercase; color: var(--ro-blue-2, #3a5bb4); }
      .go-box-title b { font-size: var(--fs-md); letter-spacing: 0; text-transform: none; color: var(--ro-blue-3, #24427e); }
      .go-chips { display: grid; grid-template-columns: repeat(auto-fill, minmax(88px, 1fr)); gap: 4px; }
      .go-chip { display: flex; flex-direction: column; align-items: center; padding: 4px 6px; border-radius: 8px; background: var(--ro-panel-2, #eef2fa); }
      .go-chip span { font-size: var(--fs-xs); color: var(--ro-muted, #6c7896); }
      .go-chip b { font-size: var(--fs-md); }
      .go-exp { line-height: 1.6; font-size: var(--fs-md); display: flex; flex-direction: column; }
      .go-exp b { font-weight: 800; }
      .levelup-msg { color: #2f5fbf; font-weight: 800; }
      .bar { position: relative; height: 10px; border-radius: 6px; background: linear-gradient(#3a3f4c, #555b6a); border: 1px solid #2a2e38; box-shadow: inset 0 1px 2px #00000080; overflow: hidden; margin: 4px 0; }
      .bar > div { position: relative; height: 100%; width: 0; border-radius: inherit; background: linear-gradient(90deg, #2465d6, #3ea2f2 70%, #8ee0ff); }
      .bar > div::after { content: ''; position: absolute; left: 0; right: 0; top: 0; height: 48%; background: linear-gradient(#ffffff80, #ffffff14); border-radius: inherit; }
      .bar.job > div { background: linear-gradient(90deg, #2f9a68, #48c58a 70%, #a3edc4); }
      .go-loot { display: grid; grid-template-columns: repeat(auto-fit, minmax(0, 1fr)); gap: 8px; }
      .go-loot .go-box { min-width: 0; padding-bottom: 4px; }
      .go-items, .go-cards { overflow-x: auto; overflow-y: hidden; padding-bottom: 4px; }
      .go-items { display: grid; grid-auto-flow: column; grid-template-rows: repeat(2, 30px); grid-auto-columns: 30px; gap: 4px; }
      .go-items img { width: 30px; height: 30px; box-sizing: border-box; image-rendering: pixelated; border: 1px solid var(--ro-blue-1, #5b7fd4); border-radius: 7px; padding: 2px; background: linear-gradient(#f3f7ff, #d3e0f8); }
      .go-items img.q1 { border-color: #3cc25c; background: linear-gradient(#f2fcf4, #d2f1da); }
      .go-items img.q2 { border-color: #4a82e6; }
      .go-items img.q3 { border-color: #a050e0; background: linear-gradient(#f9f2ff, #e6d5f8); }
      .go-items img.q4 { border-color: #f08a20; background: linear-gradient(#fff7ec, #fde0bd); }
      .go-items img.q5 { border-color: #e0394f; background: linear-gradient(#fff2f4, #fbd2d8); }
      .go-cards { display: flex; gap: 5px; }
      .cardimg { width: 36px; height: 48px; padding: 0; border-color: #c95cc9; }
      .go-cards img { flex: none; height: 64px; width: auto; aspect-ratio: 3 / 4; border-radius: 6px; border: 1px solid #c95cc9; box-sizing: border-box; }
      .dps-list { padding: 0; display: flex; flex-direction: column; gap: 3px; }
      .dps-empty { color: var(--ro-muted, #6c7896); padding: 4px 2px; }
      .dps-row { position: relative; height: 24px; display: flex; align-items: center; justify-content: space-between; gap: 6px; padding: 0 6px; border-radius: 6px; background: var(--ro-panel-2, #eaeff9); overflow: hidden; font-size: var(--fs-md); }
      .dps-fill { position: absolute; inset: 0 auto 0 0; background: hsl(222, 62%, 78%); box-shadow: inset 0 1px #ffffff59; }
      .dps-name, .dps-val { position: relative; color: var(--ro-text, #24304f); text-shadow: 0 1px 0 rgba(255, 255, 255, 0.6); white-space: nowrap; }
      .dps-row.dark .dps-name, .dps-row.full .dps-val { color: #fff; text-shadow: 0 1px 1px rgba(20, 35, 80, 0.7); }
      .dps-name { overflow: hidden; text-overflow: ellipsis; font-weight: 800; }
      .dps-val { flex: none; display: flex; align-items: baseline; gap: 8px; font-weight: 700; }
      .dps-val small { font-size: var(--fs-xs); font-weight: 700; opacity: 0.85; }
      .dps-val b { min-width: 42px; text-align: right; font-size: var(--fs-md); font-weight: 900; }
      .btn-row.pad { display: flex; justify-content: center; width: 100%; padding: 10px 12px 12px; margin-top: 0; border-top: 1px solid var(--ro-line); background: #eaeff999; }
      @media (max-width: 720px) {
        .go-loot { grid-template-columns: minmax(0, 1fr); }
        .btn-row.pad { padding: 8px; }
      }
    `,
  ],
})
export class PauseSummaryComponent {
  private readonly i18n = inject(TranslateService);

  readonly phase = input.required<PausePhase>();
  readonly canSuspend = input(false);
  readonly endless = input(false);
  readonly floorMode = input(false);
  readonly saveUsed = input(false);
  readonly summary = input<PauseSummaryView | null>(null);

  @Output() resume = new EventEmitter<void>();
  @Output() openOptions = new EventEmitter<void>();
  @Output() abort = new EventEmitter<void>();
  @Output() confirm = new EventEmitter<void>();
  @Output() suspend = new EventEmitter<void>();
  @Output() continueFloor = new EventEmitter<number>();

  /** 原作 btn-quit：一般關卡可暫存時 suspend，否則 abort；無盡之塔依樓層模式／已用暫存決定。 */
  protected quit(): void {
    const action = pauseQuitAction(this.endless(), this.floorMode(), this.saveUsed(), this.canSuspend());
    if (action === 'suspend') this.suspend.emit();
    else this.abort.emit();
  }

  /** 原作 btn-quit 文字。 */
  protected quitLabel(): string {
    return pauseQuitLabel(this.endless(), this.floorMode(), this.saveUsed());
  }

  /** 原作結算 dW：樓層模式隱藏 Puntuación/Mejor combo。 */
  protected showTowerScore(tower: { readonly floorsNext: number | null }): boolean {
    return tower.floorsNext === null;
  }

  protected clock(ms: number): string {    const total = Math.floor(ms / 1000);
    return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
  }

  protected expPct(ratio: number): number {
    return Math.max(0, Math.min(100, ratio * 100));
  }

  protected fmt(n: number): string {
    if (n >= 1e6) return `${(n / 1e6).toFixed(1)}M`;
    if (n >= 1e4) return `${Math.round(n / 1e3)}k`;
    if (n >= 1e3) return `${(n / 1e3).toFixed(1)}k`;
    return String(Math.round(n));
  }

  protected pct(ratio: number): string {
    const p = ratio * 100;
    return p < 10 ? `${p.toFixed(1)}%` : `${Math.round(p)}%`;
  }

  protected totalDps(): number {
    const s = this.summary();
    if (!s) return 0;
    return s.elapsedMs > 0 ? s.totalDamage / (s.elapsedMs / 1000) : 0;
  }

  protected entryFill(entry: SummaryDpsView): number {
    const s = this.summary();
    const top = s?.dps[0]?.damage ?? 0;
    return top > 0 ? Math.max(0, Math.min(100, (entry.damage / top) * 100)) : 0;
  }

  protected entryBar(entry: SummaryDpsView): SummaryDpsBarStyle {
    return computeSummaryDpsBarStyle(entry.ratio, this.entryFill(entry));
  }

  protected entryLabel(entry: SummaryDpsView): string {
    return formatSummaryDpsLabel(entry, (key) => this.i18n.translate(key));
  }
}
