import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@shared/lib/i18n';
import { LOCAL_STORAGE_PORT } from '@shared/lib/storage';
import { RoButtonDirective, RoWindowComponent } from '@shared/ui';
import { portraitIds, readPortrait, savePortrait, type PortraitId } from '../model/portrait';
import { MonsterPortraitComponent } from './monster-portrait.component';

@Component({
  selector: 'app-profile-bar',
  imports: [
    MonsterPortraitComponent,
    RouterLink,
    RoButtonDirective,
    RoWindowComponent,
    TranslatePipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <aside id="profile-bar" [attr.aria-label]="'Perfil' | translate">
      <button
        roButton
        type="button"
        class="portrait"
        [attr.aria-label]="'Cambiar retrato' | translate"
        (click)="picker.showModal()"
      >
        <app-monster-portrait [monster]="portrait()" /><span class="edit" aria-hidden="true"
          >✎</span
        >
      </button>
      <div class="pb-panel">
        <b>{{ 'Personajes {n}/{max}' | translate: { n: count(), max: maximum() } }}</b>
        <div class="pb-ach">
          <label for="profiles-achievements">{{ 'Logros' | translate }}</label>
          <progress
            id="profiles-achievements"
            [value]="achievements()"
            [max]="achievementMaximum()"
          ></progress>
          <span>{{ achievements() }}/{{ achievementMaximum() }}</span>
        </div>
        <div class="btn-row">
          <span>{{ 'Puntos Kafra' | translate }} {{ kafra() }}</span
          ><span class="spacer"></span>
          <a
            roButton
            size="small"
            routerLink="/"
            [attr.title]="'Volver a la portada' | translate"
            >{{ 'Salir' | translate }}</a
          >
        </div>
      </div>
    </aside>
    <dialog #picker [attr.aria-label]="'Elige tu retrato' | translate">
      <ro-window [windowTitle]="'Elige tu retrato' | translate">
        <div class="pb-grid">
          @for (choice of choices; track choice) {
            <button
              roButton
              type="button"
              [active]="choice === portrait()"
              [attr.aria-pressed]="choice === portrait()"
              (click)="choose(choice)"
            >
              <app-monster-portrait [monster]="choice" />{{ names[choice] | translate }}
            </button>
          }
        </div>
        <div roWindowFooter class="btn-row pad">
          <span class="spacer"></span
          ><button roButton variant="primary" type="button" (click)="picker.close()">
            {{ 'Cerrar' | translate }}
          </button>
        </div>
      </ro-window>
    </dialog>
  `,
  styles: `
    #profile-bar {
      display: flex;
      align-items: stretch;
      gap: 5px;
      width: min(400px, 100%);
    }
    .portrait {
      position: relative;
      padding: 0 5px;
    }
    .portrait app-monster-portrait {
      width: 58px;
    }
    .edit {
      position: absolute;
      right: 3px;
      bottom: 0;
    }
    .pb-panel {
      flex: 1;
      padding: 5px 8px;
      background: var(--hud-panel);
      border: 1px solid var(--ro-border);
      border-radius: var(--radius-window);
      box-shadow: var(--hud-shadow);
    }
    .pb-ach {
      display: flex;
      align-items: center;
      gap: 6px;
      margin-block: 3px;
    }
    progress {
      inline-size: 0;
      flex: 1;
      accent-color: var(--exp);
    }
    .pb-grid {
      display: flex;
      justify-content: center;
      flex-wrap: wrap;
      gap: 6px;
    }
    dialog {
      border: 0;
      padding: 0;
      background: transparent;
      color: var(--ro-text);
      width: min(360px, calc(100vw - 24px));
    }
    dialog::backdrop {
      background: rgb(15 20 40 / 0.56);
    }
  `,
})
export class ProfileBarComponent {
  readonly count = input.required<number>();
  readonly maximum = input.required<number>();
  readonly achievements = input.required<number>();
  readonly achievementMaximum = input.required<number>();
  readonly kafra = input.required<number>();
  private readonly storage = inject(LOCAL_STORAGE_PORT);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('picker');
  protected readonly portrait = signal(readPortrait(this.storage));
  protected readonly choices = portraitIds;
  protected readonly names: Record<PortraitId, string> = {
    poring: 'Poring',
    drops: 'Drops',
    poporing: 'Poporing',
  };

  protected choose(value: PortraitId): void {
    try {
      savePortrait(this.storage, value);
    } catch {
      // 目前工作階段仍能更換頭像。
    }
    this.portrait.set(value);
    this.dialog().nativeElement.close();
  }
}
