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
          <button type="button" (click)="confirm.emit()">{{ 'Volver a Prontera' | translate }}</button>
        </div>
      </div>
    }
  `,
  styles: [
    `
      .overlay { position: fixed; inset: 0; display: grid; place-items: center; background: rgba(0, 0, 0, 0.5); z-index: 50; }
      .panel { display: flex; flex-direction: column; gap: 8px; padding: 16px; background: #fff; border-radius: 8px; min-width: 260px; }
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
