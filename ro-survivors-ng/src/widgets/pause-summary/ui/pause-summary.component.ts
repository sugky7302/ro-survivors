import { ChangeDetectionStrategy, Component, EventEmitter, Output, input } from '@angular/core';
import { TranslatePipe } from '@shared/lib/i18n';
import { RoButtonDirective } from '@shared/ui';
import { RoWindowComponent } from '@shared/ui';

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
  /** 已翻譯的顯示名稱。 */
  readonly name: string;
  readonly damage: number;
  readonly dps: number;
  /** 占總傷害比例 0..1。 */
  readonly ratio: number;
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
  readonly dps: readonly SummaryDpsView[];
  readonly totalDamage: number;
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

            <section class="go-box">
              <div class="go-box-title">
                <span>{{ 'Daño de la partida' | translate }}</span>
                <b>{{ fmt(s.totalDamage) }} · {{ fmt(totalDps()) }} DPS</b>
              </div>
              <div class="dps-list go-dps" data-testid="summary-dps">
                @if (s.dps.length === 0) {
                  <div class="dps-empty">{{ 'Aún no has hecho daño.' | translate }}</div>
                } @else {
                  @for (entry of s.dps; track entry.name; let i = $index) {
                    <div class="dps-row">
                      <div class="dps-fill" [style.width.%]="entryFill(entry)"></div>
                      <span class="dps-name">{{ i + 1 }}. {{ entry.name | translate }}</span>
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
        font-weight: 900; font-size: 13px; letter-spacing: 0.6px; text-transform: uppercase; color: var(--ro-blue-2, #3a5bb4); }
      .go-box-title b { font-size: 15px; letter-spacing: 0; text-transform: none; color: var(--ro-blue-3, #24427e); }
      .go-chips { display: grid; grid-template-columns: repeat(auto-fill, minmax(88px, 1fr)); gap: 4px; }
      .go-chip { display: flex; flex-direction: column; align-items: center; padding: 4px 6px; border-radius: 8px; background: var(--ro-panel-2, #eef2fa); }
      .go-chip span { font-size: 12px; color: var(--ro-muted, #6c7896); }
      .go-chip b { font-size: 15px; }
      .go-exp { line-height: 1.6; font-size: 15px; display: flex; flex-direction: column; }
      .go-exp b { font-weight: 900; }
      .levelup-msg { color: #2f5fbf; font-weight: 900; }
      .bar { position: relative; height: 10px; border-radius: 5px; background: rgba(0, 0, 0, 0.08); overflow: hidden; margin: 4px 0; }
      .bar > div { position: absolute; inset: 0; background: linear-gradient(90deg, #2465d6, #3ea2f2 70%, #8ee0ff); }
      .bar.job > div { background: linear-gradient(90deg, #2f9a68, #48c58a 70%, #a3edc4); }
      .go-loot { display: grid; grid-template-columns: repeat(auto-fit, minmax(0, 1fr)); gap: 8px; }
      .go-items { display: grid; grid-auto-flow: column; grid-template-rows: repeat(2, 30px); grid-auto-columns: 30px; gap: 4px; overflow-x: auto; }
      .go-items img { width: 30px; height: 30px; box-sizing: border-box; image-rendering: pixelated; border: 1px solid var(--ro-blue-1, #5b7fd4); border-radius: 7px; padding: 2px; }
      .go-items img.q1 { border-color: #3cc25c; }
      .go-items img.q2 { border-color: #4a82e6; }
      .go-items img.q3 { border-color: #a050e0; }
      .go-items img.q4 { border-color: #f08a20; }
      .go-items img.q5 { border-color: #e0394f; }
      .go-cards { display: flex; gap: 5px; overflow-x: auto; }
      .cardimg { width: 36px; height: 48px; padding: 0; border-color: #c95cc9; }
      .go-cards img { flex: none; height: 64px; width: auto; aspect-ratio: 3 / 4; border-radius: 6px; border: 1px solid #c95cc9; box-sizing: border-box; }
      .dps-list { padding: 0; display: flex; flex-direction: column; gap: 3px; }
      .dps-empty { color: var(--ro-muted, #6c7896); padding: 4px 2px; }
      .dps-row { position: relative; height: 24px; display: flex; align-items: center; justify-content: space-between; gap: 6px; padding: 0 6px; border-radius: 6px; background: var(--ro-panel-2, #eef2fa); overflow: hidden; font-size: 15px; }
      .dps-fill { position: absolute; inset: 0 auto 0 0; background: hsl(222, 62%, 78%); box-shadow: inset 0 1px #ffffff59; }
      .dps-name, .dps-val { position: relative; color: var(--ro-text, #24304f); white-space: nowrap; }
      .dps-name { overflow: hidden; text-overflow: ellipsis; font-weight: 800; }
      .dps-val { flex: none; display: flex; align-items: baseline; gap: 8px; font-weight: 700; }
      .dps-val small { font-size: 12px; font-weight: 700; opacity: 0.85; }
      .dps-val b { min-width: 42px; text-align: right; font-size: 15px; font-weight: 900; }
      .btn-row.pad { display: flex; justify-content: center; width: 100%; }
    `,
  ],
})
export class PauseSummaryComponent {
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

  /** 原作 btn-quit：一般關卡可暫存時 suspend，否則 abort；無盡之塔依樓層模式／已用暫存決定。 */
  protected quit(): void {
    if (this.endless() && (this.floorMode() || this.saveUsed())) {
      this.abort.emit();
    } else if (this.canSuspend()) {
      this.suspend.emit();
    } else {
      this.abort.emit();
    }
  }

  /** 原作 btn-quit 文字。 */
  protected quitLabel(): string {
    if (!this.endless()) return 'Salir al menú';
    if (this.floorMode()) return 'Salir (sigues en este piso)';
    return this.saveUsed() ? 'Terminar y salir' : 'Guardar y salir (solo una vez)';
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
}
