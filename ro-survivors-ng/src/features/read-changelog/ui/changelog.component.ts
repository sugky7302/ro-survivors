import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { TranslatePipe, TranslateService } from '@shared/lib/i18n';
import { LOCAL_STORAGE_PORT } from '@shared/lib/storage';
import { RoButtonDirective, RoTabsComponent, RoWindowComponent } from '@shared/ui';
import { hasUnreadNews, loadNews, markNewsRead, publicationLocale } from '../model/changelog';
import { archiveLabels } from '../model/data/edition-note';
import type { ReleaseNote } from '../model/changelog';

@Component({
  selector: 'app-changelog',
  imports: [RoButtonDirective, RoTabsComponent, RoWindowComponent, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button
      roButton
      size="small"
      type="button"
      class="sp-news-btn"
      [class.fresh]="unread()"
      (click)="open()"
    >
      {{ 'Novedades' | translate }}
      @if (unread()) {
        <span class="visually-hidden">{{ 'Novedades sin leer' | translate }}</span>
      }
    </button>
    <dialog #dialog [attr.aria-label]="'Novedades' | translate" (cancel)="close($event)">
      <ro-window [windowTitle]="'Novedades' | translate">
        <ro-tabs [ariaLabel]="'Novedades' | translate" [tabs]="tabs()" [(activeId)]="index" />
        <section class="news-body" #body aria-live="polite" [attr.lang]="documentLocale()">
          @if (entry(); as note) {
            @if (index() !== '0') {
              <p>{{ archiveLabel() }}</p>
            }
            <h2>{{ note.title }}</h2>
            <div [innerHTML]="note.html"></div>
          } @else {
            <p>{{ (loading() ? 'Cargando…' : 'Pronto habrá novedades.') | translate }}</p>
          }
        </section>
        <div roWindowFooter class="btn-row pad">
          <span class="spacer"></span
          ><button roButton variant="primary" type="button" (click)="close()">
            {{ 'Cerrar' | translate }}
          </button>
        </div>
      </ro-window>
    </dialog>
  `,
  styles: `
    .sp-news-btn {
      position: relative;
    }
    .fresh::after {
      content: '';
      position: absolute;
      inline-size: 9px;
      block-size: 9px;
      border-radius: 50%;
      background: var(--danger);
      inset: -2px -2px auto auto;
    }
    .visually-hidden {
      position: absolute;
      inline-size: 1px;
      block-size: 1px;
      clip-path: inset(50%);
      overflow: hidden;
    }
    dialog {
      zoom: var(--ui);
      padding: 0;
      border: 0;
      background: transparent;
      color: var(--ro-text);
      width: min(900px, calc((100vw - 24px) / var(--ui)));
    }
    dialog::backdrop {
      background: rgb(15 20 40 / 0.56);
    }
    ro-window {
      height: min(680px, calc(92dvh / var(--ui)));
    }
    ro-tabs {
      display: block;
      overflow-x: auto;
    }
    .news-body {
      padding: 6px 14px;
      max-height: min(510px, 70dvh);
      overflow: auto;
      user-select: text;
      line-height: 1.45;
    }
    h2 {
      color: var(--ro-blue-3);
    }
  `,
})
export class ChangelogComponent {
  private readonly storage = inject(LOCAL_STORAGE_PORT);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private readonly body = viewChild<ElementRef<HTMLElement>>('body');
  private readonly i18n = inject(TranslateService);
  private readonly opened = signal(false);
  private readonly releases = signal<readonly ReleaseNote[]>([]);

  protected readonly unread = signal(hasUnreadNews(this.storage));
  protected readonly loading = signal(false);
  protected readonly index = signal('0');
  protected readonly documentLocale = computed(() => publicationLocale(this.i18n.locale()));
  protected readonly archiveLabel = computed(() => archiveLabels[this.documentLocale()]);
  protected readonly tabs = computed(() =>
    this.releases().map(({ tab }, index) => ({ id: String(index), label: tab })),
  );
  protected readonly entry = computed(() => this.releases()[Number(this.index())]);

  constructor() {
    effect((onCleanup) => {
      if (!this.opened()) return;
      const locale = this.documentLocale();
      let cancelled = false;
      this.loading.set(true);
      this.releases.set([]);
      void loadNews(locale)
        .then((releases) => {
          if (cancelled) return;
          this.releases.set(releases);
          if (!releases[Number(this.index())]) this.index.set('0');
        })
        .catch(() => {
          if (!cancelled) this.releases.set([]);
        })
        .finally(() => {
          if (!cancelled) this.loading.set(false);
        });
      onCleanup(() => {
        cancelled = true;
      });
    });
    effect(() => {
      if (this.entry()) this.body()?.nativeElement.scrollTo?.({ top: 0 });
    });
  }

  protected open(): void {
    this.index.set('0');
    this.opened.set(true);
    markNewsRead(this.storage);
    this.unread.set(false);
    this.dialog().nativeElement.showModal();
  }

  protected close(event?: Event): void {
    event?.preventDefault();
    this.opened.set(false);
    this.dialog().nativeElement.close();
  }
}
