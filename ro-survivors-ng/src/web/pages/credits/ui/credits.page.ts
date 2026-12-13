import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { LegalNoticeComponent, PublicationTranslatePipe } from '@web/ui/legal-notice';
import { RoButtonDirective, RoWindowComponent } from '@web/ui/controls';

/** 顯示製作名單，沿用法律頁的出版語言選擇。 */
@Component({
  selector: 'app-credits-page',
  imports: [
    LegalNoticeComponent,
    RouterLink,
    RoButtonDirective,
    RoWindowComponent,
    PublicationTranslatePipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main>
      <ro-window [windowTitle]="'global.credits' | translate">
        <app-legal-notice [credits]="true" [requestedLanguage]="params()?.get('lang') ?? null" />
        <nav roWindowFooter class="btn-row pad">
          <a roButton routerLink="/">{{ 'global.backToTitle' | translate }}</a>
          <a roButton routerLink="/legal" queryParamsHandling="preserve">{{
            'title.legal.notice' | translate
          }}</a>
        </nav>
      </ro-window>
    </main>
  `,
  styles: `
    main {
      display: grid;
      justify-items: center;
      overflow: auto;
      height: 100dvh;
      padding: min(32px, 5vw) 12px;
      background: #030722;
    }
    ro-window {
      width: min(760px, 100%);
      align-self: start;
    }
  `,
})
/** 顯示選定出版語系的製作名單。 */
export class CreditsPage {
  protected readonly params = toSignal(inject(ActivatedRoute).queryParamMap);
}
