import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { localeKeySegment, TranslatePipe, TranslateService } from '@web/adapters/locale';
import { resolvePublicationLocale } from './publication-translate.pipe';

const publicationSections = ['edition', 'storage', 'ownership', 'originalAuthor', 'affiliation'] as const;

/** 顯示原有出版語系的法律聲明與製作名單。 */
@Component({
  selector: 'app-legal-notice',
  imports: [TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <article [attr.lang]="language()">
      @if (!credits()) {
        <p>{{ content()[0] | translate }}</p>
        <p>{{ content()[1] | translate }}</p>
      }
      <p id="ragnarok">{{ content()[2] | translate }}</p>
      <p id="reven4nt">{{ content()[3] | translate }}</p>
      <p><strong>© Gravity Co., Ltd. &amp; Lee Myoung-Jin (studio DTDS)</strong></p>
      <p>{{ content()[4] | translate }}</p>
      @if (credits()) {
        <p>{{ 'global.music' | translate }} · SoundTeMP</p>
        <p>Angular · Three.js</p>
      }
    </article>
  `,
  styles: `
    article {
      line-height: 1.6;
      user-select: text;
    }
    article p {
      margin: 0 0 12px;
    }
  `,
})
export class LegalNoticeComponent {
  private readonly i18n = inject(TranslateService);
  readonly credits = input(false);
  readonly requestedLanguage = input<string | null>(null);
  protected readonly language = computed(() =>
    resolvePublicationLocale(this.requestedLanguage(), this.i18n.locale()),
  );
  protected readonly content = computed(() =>
    publicationSections.map((section) => `title.publication.${section}.${localeKeySegment(this.language())}`),
  );
}
