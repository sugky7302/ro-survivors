import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { LegalNoticeComponent, PublicationTranslatePipe } from '@features/legal-notice';
import { RoButtonDirective, RoWindowComponent } from '@shared/ui';

@Component({
  selector: 'app-legal-page',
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
      <ro-window [windowTitle]="'title.legal.notice' | translate">
        <app-legal-notice [requestedLanguage]="params()?.get('lang') ?? null" />
        <nav roWindowFooter class="btn-row pad">
          <a roButton routerLink="/">{{ 'global.backToTitle' | translate }}</a>
          <a roButton routerLink="/credits" queryParamsHandling="preserve">{{
            'global.credits' | translate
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
/** 顯示選定出版語系的法律聲明。 */
export class LegalPage {
  protected readonly params = toSignal(inject(ActivatedRoute).queryParamMap);
}
