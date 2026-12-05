import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, EventEmitter, Output, input } from '@angular/core';
import { TranslatePipe } from '@shared/lib/i18n';

export type PausePhase = 'running' | 'paused' | 'picker' | 'victory' | 'defeat';

export interface PauseSummaryView {
  readonly victory: boolean;
  readonly elapsedMs: number;
  readonly levelReached: number;
  readonly kills: number;
  readonly bossKills: number;
  readonly baseExpGained: number;
  readonly jobExpGained: number;
  readonly zenyEarned: number;
  readonly kafraEarned: number;
  readonly lootGearCount: number;
  readonly lootCardCount: number;
  /** 全部戰利品（裝備、卡片、寶石、節慶球、寵物蛋）。 */
  readonly lootItems?: readonly SummaryLootItemView[];
  /** 各技能 DPS 摘要。 */
  readonly dps?: readonly SummaryDpsView[];
  readonly totalDamage?: number;
}

/** 單一戰利品（名稱已由頁面解析）。 */
export interface SummaryLootItemView {
  readonly kind: 'gear' | 'card' | 'jewel' | 'ball' | 'egg';
  readonly icon: string;
  readonly name: string;
}

export interface SummaryDpsView {
  readonly skillKey: string;
  readonly damage: number;
  readonly ratio: number;
}

/** 暫停選單與結算畫面。 */
@Component({
  selector: 'pause-summary',
  imports: [TranslatePipe, DecimalPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (phase() === 'paused') {
      <div class="overlay">
        <div class="panel">
          <h2>{{ 'Pausa' | translate }}</h2>
          <button type="button" (click)="resume.emit()">{{ 'Continuar' | translate }}</button>
          <button type="button" (click)="openOptions.emit()">{{ 'Opciones' | translate }}</button>
          @if (canSuspend()) {
            <button type="button" (click)="suspend.emit()">{{ 'Guardar y salir' | translate }}</button>
          }
          <button type="button" (click)="abort.emit()">{{ 'Terminar y salir' | translate }}</button>
        </div>
      </div>
    }
    @if (summary(); as s) {
      <div class="overlay">
        <div class="panel">
          <h2>{{ s.victory ? ('¡Has sobrevivido!' | translate) : ('Has muerto' | translate) }}</h2>
          <p>{{ 'Tiempo' | translate }}: {{ (s.elapsedMs / 1000) | number: '1.0-0' }}s</p>
          <p>{{ 'Nv en partida' | translate }}: {{ s.levelReached }}</p>
          <p>{{ 'Jefes' | translate }}: {{ s.bossKills }}</p>
          <p>{{ 'Experiencia' | translate }}: +{{ s.baseExpGained }} / +{{ s.jobExpGained }}</p>
          <p>{{ 'Botín obtenido' | translate }}: {{ s.lootGearCount }} {{ 'Equipo' | translate }}, {{ s.lootCardCount }} {{ 'Cartas' | translate }}</p>
          <p>{{ 'Puntos Kafra' | translate }}: +{{ s.kafraEarned }}</p>
          @if (s.lootItems?.length) {
            <div class="summary-loot" data-testid="summary-loot">
              <h3>{{ 'Botín obtenido' | translate }}</h3>
              <div class="loot-items">
                @for (item of s.lootItems; track $index) {
                  <span class="loot-item" [attr.data-kind]="item.kind" [title]="item.name">
                    <img [src]="item.icon" alt="" /><b>{{ item.name }}</b>
                  </span>
                }
              </div>
            </div>
          }
          @if (s.dps?.length) {
            <div class="summary-dps" data-testid="summary-dps">
              <h3>{{ 'Daño de la partida' | translate }}</h3>
              @for (entry of s.dps; track entry.skillKey) {
                <div class="dps-row">
                  <span>{{ entry.skillKey | translate }}</span>
                  <i [style.width.%]="entry.ratio * 100"></i>
                  <b>{{ entry.damage }}</b>
                </div>
              }
              @if (s.totalDamage !== undefined) {
                <div class="dps-total">{{ 'Daño total' | translate }}: {{ s.totalDamage }}</div>
              }
            </div>
          }
          <button type="button" (click)="confirm.emit()">{{ 'Volver a Prontera' | translate }}</button>
        </div>
      </div>
    }
  `,
  styles: [
    `
      .overlay { position: fixed; inset: 0; display: grid; place-items: center; background: rgba(0, 0, 0, 0.5); z-index: 50; }
      .panel { display: flex; flex-direction: column; gap: 8px; padding: 16px; background: #fff; border-radius: 8px; min-width: 260px; max-height: 90vh; overflow: auto; }
      .summary-loot h3, .summary-dps h3 { margin: 4px 0; font-size: 13px; }
      .loot-items { display: flex; flex-wrap: wrap; gap: 6px; }
      .loot-item { display: inline-flex; align-items: center; gap: 4px; padding: 2px 6px; border: 1px solid #d4dbea; border-radius: 6px; }
      .loot-item img { width: 20px; height: 20px; image-rendering: pixelated; }
      .loot-item b { font-size: 11px; font-weight: 700; }
      .summary-dps .dps-row { display: flex; align-items: center; gap: 6px; font-size: 12px; }
      .summary-dps .dps-row i { height: 6px; background: #4c8aff; border-radius: 3px; }
      .summary-dps .dps-total { font-weight: 700; font-size: 12px; }
    `,
  ],
})
export class PauseSummaryComponent {
  readonly phase = input.required<PausePhase>();
  readonly canSuspend = input(false);
  readonly summary = input<PauseSummaryView | null>(null);

  @Output() resume = new EventEmitter<void>();
  @Output() openOptions = new EventEmitter<void>();
  @Output() abort = new EventEmitter<void>();
  @Output() confirm = new EventEmitter<void>();

  @Output() suspend = new EventEmitter<void>();
}
