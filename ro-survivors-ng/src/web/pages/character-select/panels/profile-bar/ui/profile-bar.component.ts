import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@web/adapters/locale';
import { LOCAL_STORAGE_PORT } from '@web/adapters/storage';
import { RoButtonDirective, RoWindowComponent } from '@web/ui/controls';
import { portraitIds, readPortrait, savePortrait, type PortraitId } from '../model/portrait';
import { MonsterPortraitComponent } from './monster-portrait.component';

/** 顯示選角頁的帳號資訊與個人頭像。 */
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
        <span class="pb-edit" aria-hidden="true">✎</span>
      </button>
      <div class="pb-panel">
        <div class="pb-name">
          <b id="pb-name">{{ 'character.profile.guest' | translate }}</b>
          <small id="pb-kind">{{
            'character.profile.slots' | translate: { n: count(), max: maximum() }
          }}</small>
        </div>
        <div class="pb-ach">
          <span>{{ 'character.profile.achievements' | translate }}</span>
          <div
            class="bar exp"
            role="progressbar"
            [attr.aria-valuenow]="achievements()"
            [attr.aria-valuemax]="achievementMaximum()"
          >
            <div id="pb-ach-fill" [style.width.%]="achievementPct()"></div>
          </div>
          <span id="pb-ach-text">{{ achievements() }}/{{ achievementMaximum() }}</span>
        </div>
        <div class="pb-row">
          <span class="pb-kafra" id="pb-kafra">
            <b>{{ kafra() }}</b> {{ 'character.profile.kafra' | translate }}
          </span>
          <span class="spacer"></span>
          <a
            roButton
            size="small"
            id="pb-exit"
            routerLink="/"
            [attr.title]="'character.profile.titlePage' | translate"
            >{{ 'character.profile.exit' | translate }}</a
          >
        </div>
      </div>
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
      width: min(400px, 100%);
    }
    #pb-portrait {
      position: relative;
      z-index: 1;
      flex: none;
      width: 78px;
      height: 78px;
      padding: 0;
      border-radius: 50%;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      background: radial-gradient(circle at 50% 35%, var(--ro-surface), light-dark(#dfe7f8, var(--ro-panel-2)) 55%, light-dark(#b3c6ec, var(--ro-selected)));
      border: 2px solid var(--ro-blue-1);
      box-shadow:
        0 0 0 2px light-dark(#fff, var(--ro-highlight)),
        0 3px 8px rgb(0 0 0 / 0.4),
        inset 0 -6px 12px rgb(58 85 154 / 0.25);
    }
    #pb-portrait:hover {
      filter: brightness(1.05);
    }
    #pb-portrait app-monster-portrait {
      width: 68px;
      height: 68px;
      border-radius: 50%;
      overflow: hidden;
    }
    .pb-edit {
      position: absolute;
      left: 50%;
      bottom: -7px;
      transform: translateX(-50%);
      white-space: nowrap;
      padding: 0 8px;
      border-radius: 9px;
      font-size: var(--fs-sm);
      font-weight: 900;
      line-height: 16px;
      color: #fff;
      background: linear-gradient(#8fb0ee, #4d6fbf);
      border: 1px solid #2f4a8a;
      text-shadow: 1px 1px 0 #1d2d57;
      box-shadow:
        0 0 0 1px #fff,
        0 2px 4px rgb(0 0 0 / 0.35);
    }
    .pb-panel {
      flex: 1;
      min-width: 0;
      margin-left: -39px;
      padding: 0 8px 7px 47px;
      border-radius: 0 12px 12px 0;
      overflow: hidden;
      background: var(--hud-panel);
      border: 1px solid var(--ro-border);
      border-left: none;
      box-shadow: var(--hud-shadow);
    }
    .pb-name {
      margin: 0 -8px 0 -47px;
      padding: 2px 10px 2px 47px;
      background: var(--ro-title);
      border-bottom: 1px solid #2f4a8a;
      color: #fff;
      font-weight: 800;
      font-size: var(--fs-md);
      text-shadow: 1px 1px 0 #1d2d57;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .pb-name small {
      color: #e3ecff;
      font-size: var(--fs-sm);
      font-weight: 700;
      margin-left: 6px;
    }
    .pb-ach {
      display: flex;
      align-items: center;
      gap: 5px;
      margin-top: 5px;
      color: var(--ro-blue-2);
      font-size: var(--fs-xs);
      font-weight: 900;
      text-transform: uppercase;
    }
    .pb-ach .bar {
      position: relative;
      flex: 1;
      height: 8px;
      border-radius: 4px;
      background: #1d2742;
      overflow: hidden;
    }
    .pb-ach .bar > div {
      position: absolute;
      inset: 0 auto 0 0;
      background: linear-gradient(90deg, #2465d6, #3ea2f2 70%, light-dark(#8ee0ff, var(--ro-selected)));
    }
    .pb-ach span:last-child {
      min-width: 36px;
      text-align: right;
      color: var(--ro-text);
      font-variant-numeric: tabular-nums;
      text-transform: none;
    }
    .pb-row {
      display: flex;
      align-items: center;
      gap: 6px;
      margin-top: 5px;
    }
    .pb-kafra {
      font-size: var(--fs-sm);
      font-weight: 800;
      color: var(--ro-text);
      white-space: nowrap;
    }
    .pb-kafra b {
      color: var(--ro-blue-3);
      font-weight: 900;
    }
    .pb-row .spacer {
      flex: 1;
    }
    #pb-exit {
      margin: 0;
      padding: 3px 10px;
      white-space: nowrap;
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
  protected readonly achievementPct = computed(() => {
    const max = this.achievementMaximum();
    return max > 0 ? Math.min(100, Math.max(0, (this.achievements() / max) * 100)) : 0;
  });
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
