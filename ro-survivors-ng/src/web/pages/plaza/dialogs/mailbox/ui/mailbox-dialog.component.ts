import { ChangeDetectionStrategy, Component, computed, effect, inject, output, signal } from '@angular/core';
import { TranslatePipe, TranslateService } from '@web/adapters/locale';
import { LOCAL_STORAGE_PORT } from '@web/adapters/storage';
import { RoWindowComponent } from '@web/ui/controls';
import { loadNews, publicationLocale, type ReleaseNote } from '@web/ui/read-changelog';
import { LETTER_IDS, markMailRead, readMailIds, WELCOME_LETTER_ID } from '../model/mail';

/** 畫面上的一封信。`html` 只來自隨版本發布的公告，由 Angular 清理後顯示。 */
interface Letter {
  readonly id: string;
  readonly title: string;
  readonly html: string | null;
}

/** 南門郵差的信箱。只讀公開公告信，不寄信、不收附件。 */
@Component({
  selector: 'ro-mailbox-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RoWindowComponent, TranslatePipe],
  template: `
    <ro-window [windowTitle]="'npc.mail.title' | translate" [closable]="true"
      [closeLabel]="'global.close' | translate" (closed)="closed.emit()">
      <div class="mail">
        <ul>
          @for (letter of letters(); track letter.id) {
            <li>
              <button type="button" [attr.data-letter]="letter.id" [attr.aria-pressed]="selected() === letter.id"
                (click)="open(letter.id)">
                {{ letter.title }}
                @if (!read().has(letter.id)) { <b>{{ 'npc.mail.unread' | translate }}</b> }
              </button>
            </li>
          }
        </ul>
        <article aria-live="polite">
          @if (current(); as letter) {
            <h3>{{ letter.title }}</h3>
            @if (letter.html !== null) {
              <div [innerHTML]="letter.html"></div>
            } @else {
              <p>{{ 'npc.mail.welcomeBody' | translate }}</p>
            }
          } @else {
            <p>{{ 'npc.mail.choose' | translate }}</p>
          }
          @if (failed()) { <p role="alert">{{ 'npc.mail.failed' | translate }}</p> }
        </article>
      </div>
    </ro-window>
  `,
  styles: `
    .mail { display: grid; grid-template-columns: minmax(10rem, 14rem) minmax(0, 1fr); gap: 0.75rem;
      width: min(44rem, 88vw); height: min(28rem, 70dvh); }
    ul, article { margin: 0; overflow-y: auto; min-height: 0; }
    ul { list-style: none; padding: 0; }
    ul button { width: 100%; text-align: start; font: inherit; color: inherit; padding: 0.5rem;
      background: var(--ro-panel); border: 1px solid var(--ro-line); cursor: pointer; }
    ul button[aria-pressed='true'] { background: var(--ro-panel-2); }
    ul b { display: block; color: #e8463a; font-size: var(--fs-sm); }
    article { user-select: text; }
    @media (max-width: 560px) {
      .mail { grid-template-columns: 1fr; grid-template-rows: 35% minmax(0, 1fr); }
    }
  `,
})
export class MailboxDialogComponent {
  private readonly storage = inject(LOCAL_STORAGE_PORT);
  private readonly i18n = inject(TranslateService);

  readonly closed = output<void>();

  protected readonly read = signal(readMailIds(this.storage));
  protected readonly selected = signal<string | null>(null);
  protected readonly failed = signal(false);
  private readonly releases = signal<readonly ReleaseNote[]>([]);

  protected readonly letters = computed<readonly Letter[]>(() => {
    const releases = new Map(this.releases().map(note => [note.id, note]));
    return LETTER_IDS.flatMap((id): Letter[] => {
      if (id === WELCOME_LETTER_ID) return [{ id, title: this.i18n.t('npc.mail.welcomeTitle'), html: null }];
      const note = releases.get(id);
      return note ? [{ id, title: note.title, html: note.html }] : [];
    });
  });

  protected readonly current = computed(() => this.letters().find(letter => letter.id === this.selected()));

  /** 依公告的發布語系載入信件內容。 */
  constructor() {
    const locale = computed(() => publicationLocale(this.i18n.locale()));
    effect(onCleanup => {
      let cancelled = false;
      this.failed.set(false);
      void loadNews(locale()).then(
        notes => { if (!cancelled) this.releases.set(notes); },
        () => { if (!cancelled) this.failed.set(true); },
      );
      onCleanup(() => { cancelled = true; });
    });
  }

  /** 開啟信件並記為已讀。 */
  protected open(id: string): void {
    this.selected.set(id);
    this.read.set(markMailRead(this.storage, this.read(), id));
  }
}
