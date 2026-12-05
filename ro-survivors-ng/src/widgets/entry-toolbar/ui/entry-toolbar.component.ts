import { ChangeDetectionStrategy, Component, inject, output, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ChangelogComponent } from '@features/read-changelog';
import { isLocale, localeOptions, TranslatePipe, TranslateService } from '@shared/lib/i18n';
import { RoButtonDirective } from '@shared/ui';

@Component({
  selector: 'app-entry-toolbar',
  imports: [ChangelogComponent, RouterLink, TranslatePipe, RoButtonDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <nav class="sp-top" [attr.aria-label]="'Opciones' | translate">
      <button roButton size="small" type="button" (click)="wiki.emit()">
        {{ 'Wiki' | translate }}
      </button>
      <a roButton size="small" routerLink="/talents">{{ 'Talentos' | translate }}</a>
      <app-changelog />
      <select
        #select
        [attr.aria-label]="'Idioma' | translate"
        (change)="changeLocale(select.value)"
      >
        @for (option of locales; track option.id) {
          <option [value]="option.id" [selected]="option.id === locale()">
            {{ option.name | translate }}
          </option>
        }
      </select>
      @if (error()) {
        <small role="status">{{ 'No se pudo cambiar el idioma.' | translate }}</small>
      }
    </nav>
  `,
  styles: `
    .sp-top {
      display: flex;
      align-items: center;
      gap: 6px;
      flex-wrap: wrap;
    }
    select {
      background: var(--ro-panel);
      border: 1px solid var(--ro-border);
      border-radius: var(--radius-btn-sm);
      padding: 3px 6px;
      color: var(--ro-blue-3);
    }
    small {
      color: var(--ro-panel);
    }
  `,
})
export class EntryToolbarComponent {
  readonly wiki = output<void>();
  private readonly i18n = inject(TranslateService);
  protected readonly locale = this.i18n.locale;
  protected readonly locales = localeOptions;
  protected readonly error = signal(false);

  protected async changeLocale(locale: string): Promise<void> {
    if (!isLocale(locale)) return;
    try {
      await this.i18n.setLocale(locale);
      this.error.set(false);
    } catch {
      this.error.set(true);
    }
  }
}
