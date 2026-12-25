import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { TranslatePipe, TranslateService } from '@web/adapters/locale';
import { LOCAL_STORAGE_PORT } from '@web/adapters/storage';
import { RoButtonDirective, RoWindowComponent } from '@web/ui/controls';
import { portraitIds, readPortrait, savePortrait, type PortraitId } from '../model/portrait';
import { MonsterPortraitComponent } from './monster-portrait.component';

/** 顯示選角頁的帳號資訊與個人頭像。 */
@Component({
  selector: 'app-profile-bar',
  imports: [
    MonsterPortraitComponent,
    RoButtonDirective,
    RoWindowComponent,
    TranslatePipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <aside id="profile-bar" [attr.aria-label]="'character.profile.title' | translate">
      <button
        type="button"
        id="pb-portrait"
        class="portrait"
        [attr.title]="'character.profile.changePortrait' | translate"
        [attr.aria-label]="'character.profile.changePortrait' | translate"
        (click)="picker.showModal()"
      >
        <app-monster-portrait [monster]="portrait()" />
      </button>
      <strong id="pb-name">{{ 'character.profile.guest' | translate }}</strong>
      <span class="pb-detail">
        {{ 'character.profile.achievements' | translate }}
        <b id="pb-ach-text">{{ achievements() }}/{{ achievementMaximum() }}</b>
      </span>
      <span class="pb-detail" id="pb-kafra">
        {{ 'character.profile.kafra' | translate }} <b>{{ kafra().toLocaleString(locale()) }}</b>
      </span>
    </aside>
    <dialog #picker [attr.aria-label]="'character.profile.choosePortrait' | translate">
      <ro-window [windowTitle]="'character.profile.choosePortrait' | translate">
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
            {{ 'character.profile.close' | translate }}
          </button>
        </div>
      </ro-window>
    </dialog>
  `,
  styles: `
    #profile-bar {
      display: flex;
      align-items: center;
      gap: var(--profile-gap, 8px);
      width: fit-content;
      max-width: 100%;
      min-height: 44px;
      padding-inline-end: var(--profile-gap, 8px);
      border: 1px solid var(--ro-line);
      border-radius: 999px;
      background: var(--ro-surface);
      color: var(--ro-text);
      font-size: var(--profile-font, var(--fs-md));
      line-height: 1.2;
    }
    #pb-portrait {
      display: grid;
      flex: none;
      place-items: center;
      width: var(--profile-portrait, 44px);
      height: var(--profile-portrait, 44px);
      padding: 0;
      border: 2px solid var(--ro-blue-1);
      border-radius: 50%;
      background: radial-gradient(circle at 50% 35%, var(--ro-surface), var(--ro-selected));
      box-shadow: 0 0 0 2px var(--ro-surface);
      cursor: pointer;
    }
    #pb-portrait app-monster-portrait { width: 85%; }
    #pb-name { flex: none; white-space: nowrap; }
    .pb-detail {
      padding-inline-start: var(--profile-gap, 8px);
      border-inline-start: 1px solid var(--ro-line);
      overflow-wrap: anywhere;
    }
    .pb-detail b { color: var(--ro-blue-3); white-space: nowrap; }
    .pb-grid button, [roWindowFooter] button { min-height: 44px; }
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
  readonly achievements = input.required<number>();
  readonly achievementMaximum = input.required<number>();
  readonly kafra = input.required<number>();
  private readonly storage = inject(LOCAL_STORAGE_PORT);
  protected readonly locale = inject(TranslateService).locale;
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('picker');
  protected readonly portrait = signal(readPortrait(this.storage));
  protected readonly choices = portraitIds;
  protected readonly names: Record<PortraitId, string> = {
    poring: 'Poring',
    drops: 'Drops',
    poporing: 'Poporing',
  };

  /** 套用頭像，並在關閉選擇器時回到觸發按鈕。 */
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
